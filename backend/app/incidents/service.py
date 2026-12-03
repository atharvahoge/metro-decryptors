"""Citizen incident reporting, corroboration, conflict flagging, and admin review workflow."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta
from difflib import SequenceMatcher

from app.config import Settings
from app.domain.enums import (
    IncidentIssueType,
    IncidentStatus,
    OperationalStatus,
    UserRole,
    VerificationStatus,
)
from app.domain.exceptions import AuthorizationError, NotFoundError, ValidationError
from app.domain.models import (
    AuditLog,
    IncidentCorroboration,
    IncidentReport,
    StatusTransition,
    User,
)
from app.events.bus import event_bus
from app.repositories.interfaces import RepositoryBundle
from app.verification.service import refresh_asset_dimensions

ACTIVE_PENDING_STATUSES = {
    IncidentStatus.SUBMITTED,
    IncidentStatus.DUPLICATE_FLAGGED,
    IncidentStatus.CORROBORATED,
    IncidentStatus.IN_REVIEW,
}

OUTAGE_ISSUE_TYPES = {
    IncidentIssueType.LIFT_NOT_FUNCTIONING,
    IncidentIssueType.RAMP_BLOCKED,
    IncidentIssueType.PATHWAY_OBSTRUCTION,
    IncidentIssueType.BROKEN_SURFACE,
    IncidentIssueType.ACCESS_GATE_OBSTRUCTION,
}


class IncidentService:
    """Manages end-to-end incident lifecycle without allowing unverified auto-rerouting."""

    def __init__(self, repos: RepositoryBundle, settings: Settings) -> None:
        self.repos = repos
        self.settings = settings

    def submit_report(
        self,
        *,
        station_id: str,
        asset_id: str,
        issue_type: IncidentIssueType,
        description: str,
        reporter_id: str,
        reporter_role: UserRole = UserRole.PUBLIC,
        observed_at: datetime | None = None,
        evidence_file_id: str | None = None,
        is_simulated: bool = False,
    ) -> IncidentReport:
        now = self.repos.now_utc()
        obs_at = observed_at or now
        station = self.repos.stations.get_station(station_id)
        if station is None:
            raise NotFoundError(f"Station '{station_id}' not found.")
        asset = self.repos.assets.get_asset(asset_id)
        if asset is None or asset.station_id != station_id:
            raise NotFoundError(f"Asset '{asset_id}' not found in station '{station_id}'.")
        if len(description.strip()) < 5:
            raise ValidationError("Incident description must be at least 5 characters.")

        effective_sim = is_simulated or station.is_synthetic_demo
        window = timedelta(minutes=self.settings.incident_duplicate_window_minutes)

        def _tx() -> IncidentReport:
            existing_reports = self.repos.incidents.list_incidents(
                station_id=station_id, asset_id=asset_id
            )

            # Check conflict with opposing active reports (e.g., outage vs operational)
            conflict_target: IncidentReport | None = None
            for prev in existing_reports:
                if prev.status not in ACTIVE_PENDING_STATUSES and prev.status != IncidentStatus.APPROVED:
                    continue
                is_opposing = (
                    (issue_type == IncidentIssueType.LIFT_OPERATIONAL and prev.issue_type in OUTAGE_ISSUE_TYPES)
                    or (issue_type in OUTAGE_ISSUE_TYPES and prev.issue_type == IncidentIssueType.LIFT_OPERATIONAL)
                )
                if is_opposing:
                    conflict_target = prev
                    break

            # Check duplicates within configurable time window against primary incidents
            duplicate_primary: IncidentReport | None = None
            for prev in existing_reports:
                if (
                    prev.duplicate_of_id is None
                    and prev.status in ACTIVE_PENDING_STATUSES
                    and prev.issue_type == issue_type
                ):
                    if abs((now - prev.created_at).total_seconds()) <= window.total_seconds():
                        similarity = SequenceMatcher(
                            None, prev.description.lower(), description.lower()
                        ).ratio()
                        if similarity >= 0.25 or prev.issue_type == issue_type:
                            duplicate_primary = prev
                            break

            report_id = f"inc-{uuid.uuid4().hex[:12]}"
            status = IncidentStatus.SUBMITTED
            duplicate_of_id: str | None = None
            conflict_id = conflict_target.id if conflict_target else None

            if duplicate_primary is not None:
                status = IncidentStatus.DUPLICATE_FLAGGED
                duplicate_of_id = duplicate_primary.id

                # Independent reporter check: same reporter cannot self-corroborate
                if reporter_id not in duplicate_primary.independent_reporter_ids:
                    updated_reporters = [*duplicate_primary.independent_reporter_ids, reporter_id]
                    new_count = len(updated_reporters)
                    new_primary_status = duplicate_primary.status
                    if (
                        new_count >= self.settings.incident_corroboration_threshold
                        or reporter_role in (UserRole.ADMIN, UserRole.VERIFIER, UserRole.SURVEYOR)
                        or evidence_file_id is not None
                    ):
                        new_primary_status = IncidentStatus.CORROBORATED

                    self.repos.incidents.upsert_incident(
                        duplicate_primary.model_copy(
                            update={
                                "independent_reporter_ids": updated_reporters,
                                "corroboration_count": new_count,
                                "status": new_primary_status,
                            }
                        )
                    )
                    self.repos.incidents.add_corroboration(
                        IncidentCorroboration(
                            id=f"cor-{uuid.uuid4().hex[:12]}",
                            incident_id=duplicate_primary.id,
                            reporter_id=reporter_id,
                            evidence_file_id=evidence_file_id,
                            notes=description.strip(),
                            created_at=now,
                        )
                    )
            else:
                # Staff/verifier observation or photo evidence can mark corroborated directly,
                # but NEVER approves or changes CONFIRMED_UNAVAILABLE automatically!
                if reporter_role in (UserRole.VERIFIER, UserRole.SURVEYOR, UserRole.ADMIN):
                    status = IncidentStatus.CORROBORATED

            report = IncidentReport(
                id=report_id,
                station_id=station_id,
                asset_id=asset_id,
                issue_type=issue_type,
                description=description.strip(),
                reporter_id=reporter_id,
                reporter_role=reporter_role,
                is_simulated=effective_sim,
                observed_at=obs_at,
                created_at=now,
                updated_at=now,
                status=status,
                duplicate_of_id=duplicate_of_id,
                corroboration_count=1,
                independent_reporter_ids=[reporter_id],
                conflict_with_report_id=conflict_id,
                evidence_file_id=evidence_file_id,
            )
            saved = self.repos.incidents.upsert_incident(report)

            if conflict_target is not None and conflict_target.conflict_with_report_id is None:
                self.repos.incidents.upsert_incident(
                    conflict_target.model_copy(update={"conflict_with_report_id": saved.id})
                )

            # Important safeguard: unverified citizen report updates operational_status to
            # REPORTED_DOWN only if currently OPERATIONAL (warning badge only).
            # It NEVER changes verification_status, NEVER sets CONFIRMED_UNAVAILABLE,
            # NEVER increments graph_version, and NEVER triggers rerouting!
            current_asset = refresh_asset_dimensions(asset, now)
            if (
                issue_type in OUTAGE_ISSUE_TYPES
                and current_asset.operational_status == OperationalStatus.OPERATIONAL
            ):
                updated_asset = refresh_asset_dimensions(
                    current_asset.model_copy(
                        update={"operational_status": OperationalStatus.REPORTED_DOWN}
                    ),
                    now,
                )
                self.repos.assets.upsert_asset(updated_asset)
                self.repos.assets.add_transition(
                    StatusTransition(
                        id=f"trn-{uuid.uuid4().hex[:12]}",
                        asset_id=asset_id,
                        station_id=station_id,
                        from_verification=current_asset.verification_status,
                        to_verification=updated_asset.verification_status,
                        from_operational=current_asset.operational_status,
                        to_operational=updated_asset.operational_status,
                        from_freshness=current_asset.freshness_status,
                        to_freshness=updated_asset.freshness_status,
                        reason=f"Pending unverified citizen report {saved.id}",
                        actor_id=reporter_id,
                        incident_id=saved.id,
                        is_simulated=effective_sim,
                        created_at=now,
                    )
                )

            self.repos.audit.add_audit_log(
                AuditLog(
                    id=f"aud-{uuid.uuid4().hex[:12]}",
                    actor_id=reporter_id,
                    actor_role=reporter_role,
                    action="INCIDENT_SUBMITTED",
                    entity_type="IncidentReport",
                    entity_id=saved.id,
                    station_id=station_id,
                    details={
                        "asset_id": asset_id,
                        "issue_type": issue_type.value,
                        "status": saved.status.value,
                        "is_simulated": effective_sim,
                    },
                    created_at=now,
                )
            )
            return saved

        return self.repos.run_in_transaction(_tx)

    def list_public_incidents(self, station_id: str) -> list[IncidentReport]:
        return self.repos.incidents.list_incidents(station_id=station_id)

    def list_admin_queue(self, station_id: str | None = None) -> list[IncidentReport]:
        return self.repos.incidents.list_incidents(station_id=station_id)

    def get_incident(self, incident_id: str) -> IncidentReport:
        inc = self.repos.incidents.get_incident(incident_id)
        if inc is None:
            raise NotFoundError(f"Incident '{incident_id}' not found.")
        return inc

    def review_incident(
        self,
        *,
        incident_id: str,
        decision: str,
        actor: User,
        notes: str = "",
        expires_in_hours: int | None = None,
    ) -> dict:
        if actor.role not in (UserRole.ADMIN, UserRole.VERIFIER):
            raise AuthorizationError("Only ADMIN or VERIFIER can review incidents.")
        if decision not in ("approve", "reject"):
            raise ValidationError("Decision must be 'approve' or 'reject'.")

        now = self.repos.now_utc()

        def _tx() -> dict:
            incident = self.repos.incidents.get_incident(incident_id)
            if incident is None:
                raise NotFoundError(f"Incident '{incident_id}' not found.")

            asset = self.repos.assets.get_asset(incident.asset_id)
            if asset is None:
                raise NotFoundError(f"Asset '{incident.asset_id}' not found.")

            before_asset = refresh_asset_dimensions(asset, now)
            new_graph_version: int | None = None
            affected_sessions: list[str] = []

            if decision == "approve":
                expires_at = (
                    now + timedelta(hours=expires_in_hours) if expires_in_hours else None
                )
                updated_inc = self.repos.incidents.upsert_incident(
                    incident.model_copy(
                        update={
                            "status": IncidentStatus.APPROVED,
                            "reviewed_by": actor.id,
                            "reviewed_at": now,
                            "review_notes": notes,
                            "expires_at": expires_at,
                        }
                    )
                )

                target_op = (
                    OperationalStatus.OPERATIONAL
                    if incident.issue_type == IncidentIssueType.LIFT_OPERATIONAL
                    else OperationalStatus.CONFIRMED_UNAVAILABLE
                )
                updated_asset = refresh_asset_dimensions(
                    before_asset.model_copy(
                        update={
                            "operational_status": target_op,
                            "last_observed_at": now,
                            "verified_by": actor.id,
                            "verified_at": now,
                            "is_simulated_status": incident.is_simulated,
                        }
                    ),
                    now,
                )
                self.repos.assets.upsert_asset(updated_asset)
                self.repos.assets.add_transition(
                    StatusTransition(
                        id=f"trn-{uuid.uuid4().hex[:12]}",
                        asset_id=updated_asset.id,
                        station_id=incident.station_id,
                        from_verification=before_asset.verification_status,
                        to_verification=updated_asset.verification_status,
                        from_operational=before_asset.operational_status,
                        to_operational=updated_asset.operational_status,
                        from_freshness=before_asset.freshness_status,
                        to_freshness=updated_asset.freshness_status,
                        reason=f"Admin approved incident {incident.id}: {notes or incident.issue_type.value}",
                        actor_id=actor.id,
                        incident_id=incident.id,
                        is_simulated=incident.is_simulated,
                        created_at=now,
                    )
                )
                new_graph_version = self.repos.stations.increment_graph_version(
                    incident.station_id
                )
                affected_sessions = self.repos.journeys.mark_sessions_for_revalidation(
                    incident.station_id, new_graph_version
                )
                self.repos.audit.add_audit_log(
                    AuditLog(
                        id=f"aud-{uuid.uuid4().hex[:12]}",
                        actor_id=actor.id,
                        actor_role=actor.role,
                        action="INCIDENT_APPROVED",
                        entity_type="IncidentReport",
                        entity_id=incident.id,
                        station_id=incident.station_id,
                        details={
                            "asset_id": asset.id,
                            "operational_status": target_op.value,
                            "new_graph_version": new_graph_version,
                            "affected_sessions": affected_sessions,
                            "is_simulated": incident.is_simulated,
                        },
                        created_at=now,
                    )
                )
            else:
                updated_inc = self.repos.incidents.upsert_incident(
                    incident.model_copy(
                        update={
                            "status": IncidentStatus.REJECTED,
                            "reviewed_by": actor.id,
                            "reviewed_at": now,
                            "review_notes": notes,
                        }
                    )
                )
                # If asset was merely REPORTED_DOWN and no other pending outage reports remain,
                # return operational_status cleanly to OPERATIONAL.
                remaining_pending = [
                    r
                    for r in self.repos.incidents.list_incidents(
                        station_id=incident.station_id, asset_id=incident.asset_id
                    )
                    if r.id != incident.id
                    and r.status in ACTIVE_PENDING_STATUSES
                    and r.issue_type in OUTAGE_ISSUE_TYPES
                ]
                updated_asset = before_asset
                if (
                    before_asset.operational_status == OperationalStatus.REPORTED_DOWN
                    and not remaining_pending
                ):
                    updated_asset = refresh_asset_dimensions(
                        before_asset.model_copy(
                            update={"operational_status": OperationalStatus.OPERATIONAL}
                        ),
                        now,
                    )
                    self.repos.assets.upsert_asset(updated_asset)
                    self.repos.assets.add_transition(
                        StatusTransition(
                            id=f"trn-{uuid.uuid4().hex[:12]}",
                            asset_id=updated_asset.id,
                            station_id=incident.station_id,
                            from_verification=before_asset.verification_status,
                            to_verification=updated_asset.verification_status,
                            from_operational=before_asset.operational_status,
                            to_operational=updated_asset.operational_status,
                            from_freshness=before_asset.freshness_status,
                            to_freshness=updated_asset.freshness_status,
                            reason=f"Pending report {incident.id} rejected by {actor.id}",
                            actor_id=actor.id,
                            incident_id=incident.id,
                            is_simulated=incident.is_simulated,
                            created_at=now,
                        )
                    )

                self.repos.audit.add_audit_log(
                    AuditLog(
                        id=f"aud-{uuid.uuid4().hex[:12]}",
                        actor_id=actor.id,
                        actor_role=actor.role,
                        action="INCIDENT_REJECTED",
                        entity_type="IncidentReport",
                        entity_id=incident.id,
                        station_id=incident.station_id,
                        details={"asset_id": asset.id, "notes": notes},
                        created_at=now,
                    )
                )

            return {
                "incident": updated_inc,
                "asset": updated_asset,
                "new_graph_version": new_graph_version,
                "affected_session_ids": affected_sessions,
            }

        result = self.repos.run_in_transaction(_tx)
        if result["new_graph_version"] is not None:
            event_bus.publish(
                result["incident"].station_id,
                event_type="graph_updated",
                graph_version=result["new_graph_version"],
                affected_session_ids=result["affected_session_ids"],
                reason=f"Approved status update on {result['asset'].name}",
                is_simulated=result["incident"].is_simulated,
            )
        return result

    def resolve_or_expire_incident(
        self,
        *,
        incident_id: str,
        actor: User,
        expired: bool = False,
        notes: str = "",
    ) -> dict:
        if actor.role not in (UserRole.ADMIN, UserRole.VERIFIER):
            raise AuthorizationError("Only ADMIN or VERIFIER can resolve incidents.")
        now = self.repos.now_utc()

        def _tx() -> dict:
            incident = self.repos.incidents.get_incident(incident_id)
            if incident is None:
                raise NotFoundError(f"Incident '{incident_id}' not found.")
            asset = self.repos.assets.get_asset(incident.asset_id)
            if asset is None:
                raise NotFoundError(f"Asset '{incident.asset_id}' not found.")

            target_status = IncidentStatus.EXPIRED if expired else IncidentStatus.RESOLVED
            updated_inc = self.repos.incidents.upsert_incident(
                incident.model_copy(
                    update={
                        "status": target_status,
                        "resolved_by": actor.id,
                        "resolved_at": now,
                        "review_notes": notes or incident.review_notes,
                    }
                )
            )

            before_asset = refresh_asset_dimensions(asset, now)
            # Safe restoration guard: do NOT overwrite if another newer approved outage exists!
            other_active_approved = [
                r
                for r in self.repos.incidents.list_incidents(
                    station_id=incident.station_id, asset_id=incident.asset_id
                )
                if r.id != incident.id
                and r.status == IncidentStatus.APPROVED
                and r.issue_type in OUTAGE_ISSUE_TYPES
                and (r.expires_at is None or r.expires_at > now)
            ]

            new_graph_version: int | None = None
            affected_sessions: list[str] = []
            updated_asset = before_asset

            if (
                not other_active_approved
                and before_asset.operational_status == OperationalStatus.CONFIRMED_UNAVAILABLE
            ):
                # Never blindly restore an unverified/unknown asset (or an automatic expiry
                # without human repair verification) to OPERATIONAL.
                prior_transitions = self.repos.assets.list_transitions(updated_inc.asset_id)
                pre_outage_unknown = any(
                    t.incident_id == incident.id
                    and t.from_operational == OperationalStatus.UNKNOWN
                    for t in prior_transitions
                )
                if (
                    expired
                    or before_asset.verification_status != VerificationStatus.VERIFIED
                    or pre_outage_unknown
                ):
                    restored_op = OperationalStatus.UNKNOWN
                    new_observed = before_asset.last_observed_at
                else:
                    restored_op = OperationalStatus.OPERATIONAL
                    new_observed = now

                updated_asset = refresh_asset_dimensions(
                    before_asset.model_copy(
                        update={
                            "operational_status": restored_op,
                            "last_observed_at": new_observed,
                        }
                    ),
                    now,
                )
                self.repos.assets.upsert_asset(updated_asset)
                self.repos.assets.add_transition(
                    StatusTransition(
                        id=f"trn-{uuid.uuid4().hex[:12]}",
                        asset_id=updated_asset.id,
                        station_id=incident.station_id,
                        from_verification=before_asset.verification_status,
                        to_verification=updated_asset.verification_status,
                        from_operational=before_asset.operational_status,
                        to_operational=updated_asset.operational_status,
                        from_freshness=before_asset.freshness_status,
                        to_freshness=updated_asset.freshness_status,
                        reason=f"Incident {incident.id} marked {target_status.value}",
                        actor_id=actor.id,
                        incident_id=incident.id,
                        is_simulated=incident.is_simulated,
                        created_at=now,
                    )
                )
                new_graph_version = self.repos.stations.increment_graph_version(
                    incident.station_id
                )
                affected_sessions = self.repos.journeys.mark_sessions_for_revalidation(
                    incident.station_id, new_graph_version
                )

            self.repos.audit.add_audit_log(
                AuditLog(
                    id=f"aud-{uuid.uuid4().hex[:12]}",
                    actor_id=actor.id,
                    actor_role=actor.role,
                    action=f"INCIDENT_{target_status.value}",
                    entity_type="IncidentReport",
                    entity_id=incident.id,
                    station_id=incident.station_id,
                    details={
                        "asset_id": asset.id,
                        "restored_status": updated_asset.operational_status.value,
                        "new_graph_version": new_graph_version,
                    },
                    created_at=now,
                )
            )
            return {
                "incident": updated_inc,
                "asset": updated_asset,
                "new_graph_version": new_graph_version,
                "affected_session_ids": affected_sessions,
            }

        result = self.repos.run_in_transaction(_tx)
        if result["new_graph_version"] is not None:
            event_bus.publish(
                result["incident"].station_id,
                event_type="graph_updated",
                graph_version=result["new_graph_version"],
                affected_session_ids=result["affected_session_ids"],
                reason=f"Updated status on {result['asset'].name}",
                is_simulated=result["incident"].is_simulated,
            )
        return result

    def expire_overdue_incidents(
        self, *, station_id: str | None = None, actor: User
    ) -> list[dict]:
        """Expire all approved incidents whose expires_at timestamp has passed."""
        if actor.role not in (UserRole.ADMIN, UserRole.VERIFIER):
            raise AuthorizationError("Only ADMIN or VERIFIER can expire overdue incidents.")
        now = self.repos.now_utc()
        approved = self.repos.incidents.list_incidents(
            station_id=station_id, status=IncidentStatus.APPROVED.value
        )
        results: list[dict] = []
        for inc in approved:
            if inc.expires_at is not None and inc.expires_at <= now:
                results.append(
                    self.resolve_or_expire_incident(
                        incident_id=inc.id,
                        actor=actor,
                        expired=True,
                        notes="Approved incident window expired; requires re-verification.",
                    )
                )
        return results
