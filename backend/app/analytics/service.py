"""Evidence-backed authority analytics service with explicit synthetic disclosure."""

from __future__ import annotations

from collections import Counter

from app.domain.enums import DataProvenance
from app.repositories.interfaces import RepositoryBundle
from app.station.validator import compute_coverage_metrics
from app.verification.service import VerificationService


class AnalyticsService:
    """Computes aggregated accessibility and incident analytics from persisted records."""

    def __init__(self, repos: RepositoryBundle) -> None:
        self.repos = repos
        self.verification = VerificationService(repos)

    def get_summary(self, station_id: str | None = None) -> dict:
        stations = (
            [self.repos.stations.get_station(station_id)]
            if station_id
            else self.repos.stations.list_stations()
        )
        stations = [s for s in stations if s is not None]

        all_incidents = self.repos.incidents.list_incidents(station_id=station_id)
        real_incidents = [i for i in all_incidents if not i.is_simulated]
        simulated_incidents = [i for i in all_incidents if i.is_simulated]

        by_issue_type = Counter(i.issue_type.value for i in all_incidents)
        by_status = Counter(i.status.value for i in all_incidents)
        by_asset = Counter(i.asset_id for i in all_incidents)

        review_durations_min: list[float] = []
        resolution_durations_min: list[float] = []
        for inc in all_incidents:
            if inc.reviewed_at is not None:
                review_durations_min.append(
                    max(0.0, (inc.reviewed_at - inc.created_at).total_seconds() / 60.0)
                )
            if inc.resolved_at is not None:
                resolution_durations_min.append(
                    max(0.0, (inc.resolved_at - inc.created_at).total_seconds() / 60.0)
                )

        avg_review_minutes = (
            round(sum(review_durations_min) / len(review_durations_min), 2)
            if review_durations_min
            else None
        )
        avg_resolution_minutes = (
            round(sum(resolution_durations_min) / len(resolution_durations_min), 2)
            if resolution_durations_min
            else None
        )

        # Asset names & station coverage aggregation
        asset_name_map: dict[str, str] = {}
        verification_totals = {
            "total_assets": 0,
            "verified": 0,
            "stale": 0,
            "unverified": 0,
            "reported_down": 0,
            "confirmed_unavailable": 0,
        }
        survey_totals = {
            "nodes_mapped": 0,
            "pathways_mapped": 0,
            "measured_pathways": 0,
            "physically_surveyed_assets": 0,
            "synthetic_assets": 0,
        }
        contains_synthetic = False

        for st in stations:
            if st.is_synthetic_demo or st.provenance == DataProvenance.SYNTHETIC_DEMO:
                contains_synthetic = True
            assets = self.verification.list_station_assets(st.id)
            for a in assets:
                asset_name_map[a.id] = a.name
            vsum = self.verification.summarize_station_verification(st.id)
            for k in verification_totals:
                verification_totals[k] += vsum[k]

            nodes = self.repos.stations.list_nodes(st.id)
            edges = self.repos.stations.list_edges(st.id)
            cov = compute_coverage_metrics(nodes, edges, assets)
            for k in survey_totals:
                survey_totals[k] += cov[k]

        if simulated_incidents:
            contains_synthetic = True

        frequently_failing = [
            {
                "asset_id": aid,
                "asset_name": asset_name_map.get(aid, aid),
                "incident_count": count,
            }
            for aid, count in by_asset.most_common(10)
        ]

        return {
            "station_filter": station_id,
            "contains_synthetic_demo_data": contains_synthetic,
            "data_disclosure": (
                "SIMULATED DATA: Metrics below include synthetic demonstration station records "
                "and/or simulated incident events. Do not interpret as live operational statistics."
                if contains_synthetic
                else "REAL RECORDED DATA"
            ),
            "incidents": {
                "total": len(all_incidents),
                "real_recorded_count": len(real_incidents),
                "simulated_count": len(simulated_incidents),
                "by_issue_type": dict(by_issue_type),
                "by_status": dict(by_status),
                "frequently_failing_assets": frequently_failing,
                "avg_time_to_review_minutes": avg_review_minutes,
                "avg_time_to_resolution_minutes": avg_resolution_minutes,
                "metric_note": (
                    "Review and resolution averages are computed solely from recorded timestamps; "
                    "null indicates no reviewed/resolved incidents yet."
                ),
            },
            "verification_coverage": verification_totals,
            "survey_coverage": survey_totals,
        }

