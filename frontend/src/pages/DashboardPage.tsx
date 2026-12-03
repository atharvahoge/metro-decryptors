import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  FileWarning,
  Navigation,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import {
  ErrorState,
  LoadingState,
  OfflineLimitationsCard,
} from '../components/QueryStateCard';
import { CombinedStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';
import { loadLastRouteFromCache } from '../services/offlineCache';
import type { MobilityProfileType } from '../types/api';

export function DashboardPage() {
  const { stationId, setStationId, t, isOnline, lastCaregiverToken } = useAppContext();

  const stationsQuery = useQuery({
    queryKey: ['stations'],
    queryFn: api.listStations,
    staleTime: 60000,
  });

  const graphQuery = useQuery({
    queryKey: ['station-graph', stationId],
    queryFn: () => api.getStationGraph(stationId),
  });

  const incidentsQuery = useQuery({
    queryKey: ['public-incidents', stationId],
    queryFn: () => api.listPublicIncidents(stationId),
  });

  const recentJourneysQuery = useQuery({
    queryKey: ['recent-journeys', stationId],
    queryFn: () =>
      typeof api.getRecentJourneys === 'function'
        ? api.getRecentJourneys(stationId, 5)
        : Promise.resolve([]),
  });

  const cachedRoute = loadLastRouteFromCache();
  const data = graphQuery.data;
  const assets = data?.assets || [];

  const counts = {
    verified: assets.filter((a) => a.combined_status === 'VERIFIED').length,
    stale: assets.filter((a) => a.combined_status === 'STALE').length,
    unverified: assets.filter((a) => a.combined_status === 'UNVERIFIED').length,
    reportedDown: assets.filter((a) => a.combined_status === 'REPORTED_DOWN').length,
    unavailable: assets.filter((a) => a.combined_status === 'CONFIRMED_UNAVAILABLE').length,
    freshDim: assets.filter((a) => a.freshness_status === 'FRESH').length,
    staleDim: assets.filter((a) => a.freshness_status === 'STALE').length,
    expiredDim: assets.filter((a) => a.freshness_status === 'EXPIRED_UNKNOWN').length,
  };

  const quickProfiles: Array<{ type: MobilityProfileType; label: string }> = [
    { type: 'WHEELCHAIR', label: t.profileWheelchair },
    { type: 'ELDERLY', label: t.profileElderly },
    { type: 'LOW_VISION', label: t.profileLowVision },
    { type: 'STROLLER', label: t.profileStroller },
    { type: 'GENERAL', label: t.profileGeneral },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-navy-900 text-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-600/20 border border-teal-400/40 px-3 py-1 text-xs font-semibold text-teal-100">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {t.dashBadge}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {data?.station.name || 'WayScout Station Overview'}
            </h1>
            <p className="text-slate-200 text-sm sm:text-base">{t.dashSubtitle}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/plan"
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 hover:bg-teal-500 px-4 py-2.5 text-sm font-semibold text-white"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                {t.planAccessibleRoute}
              </Link>
              <Link
                to="/explorer"
                className="inline-flex items-center gap-2 rounded-lg bg-navy-800 hover:bg-navy-700 border border-navy-700 px-4 py-2.5 text-sm font-semibold text-white"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                {t.navExplorer}
              </Link>
              <Link
                to="/report"
                className="inline-flex items-center gap-2 rounded-lg bg-white text-navy-900 hover:bg-slate-100 px-4 py-2.5 text-sm font-semibold"
              >
                <FileWarning className="h-4 w-4" aria-hidden="true" />
                {t.navReport}
              </Link>
              <Link
                to="/assistant"
                className="inline-flex items-center gap-2 rounded-lg bg-navy-800 hover:bg-navy-700 border border-navy-700 px-4 py-2.5 text-sm font-semibold text-teal-100"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {t.navAssistant}
              </Link>
            </div>
          </div>

          {/* Station Selector Card */}
          <div className="w-full lg:w-72 rounded-xl bg-navy-800/80 border border-navy-700 p-4 space-y-2">
            <label htmlFor="dash-station-select" className="block text-xs font-semibold text-teal-100">
              {t.activeStationLabel}
            </label>
            <select
              id="dash-station-select"
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
              className="w-full rounded-lg bg-navy-950 border border-navy-700 px-3 py-2 text-xs text-white"
            >
              {(stationsQuery.data?.length
                ? stationsQuery.data
                : [{ id: 'synthetic-demo-station', name: 'WayScout Synthetic Demo Station' }]
              ).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {data && (
              <div className="text-[11px] font-mono text-slate-300">
                Code: {data.station.code} • Graph v{data.station.graph_version}
              </div>
            )}
          </div>
        </div>
      </section>

      {!isOnline && cachedRoute && (
        <OfflineLimitationsCard
          cachedAt={cachedRoute.cachedAt}
          calculatedAt={cachedRoute.session.route.calculated_at}
          graphVersion={cachedRoute.session.graph_version}
        />
      )}

      {/* Mobility Profile Quick Access + Caregiver Access */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section
          aria-labelledby="quick-profiles-heading"
          className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
        >
          <h2 id="quick-profiles-heading" className="text-sm font-bold text-navy-900">
            {t.dashQuickProfilesTitle}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {quickProfiles.map((p) => (
              <Link
                key={p.type}
                to={`/plan?profile=${p.type}`}
                className="rounded-lg border border-slate-200 bg-slate-50 hover:border-teal-600 hover:bg-teal-50 px-3 py-2.5 text-xs font-semibold text-navy-900 transition-colors"
              >
                <span className="block text-[10px] font-mono text-teal-700">{p.type}</span>
                <span className="mt-0.5 block">{p.label}</span>
              </Link>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="caregiver-quick-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between space-y-3"
        >
          <div>
            <h2
              id="caregiver-quick-heading"
              className="text-sm font-bold text-navy-900 flex items-center gap-1.5"
            >
              <QrCode className="h-4 w-4 text-teal-600" aria-hidden="true" />
              {t.dashCaregiverAccessTitle}
            </h2>
            <p className="text-xs text-slate-600 mt-1">{t.dashCaregiverAccessDesc}</p>
          </div>
          {lastCaregiverToken ? (
            <Link
              to={`/caregiver/${lastCaregiverToken}`}
              className="inline-flex items-center justify-center rounded-lg bg-navy-900 hover:bg-navy-800 px-3 py-2 text-xs font-semibold text-white"
            >
              {t.caregiverCardTitle} ({lastCaregiverToken.slice(0, 8)}…)
            </Link>
          ) : (
            <Link
              to="/plan"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-navy-900"
            >
              {t.dashOpenCaregiverCard}
            </Link>
          )}
        </section>
      </div>

      {/* Coverage & Status Summary Cards */}
      <section aria-labelledby="infra-status-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="infra-status-heading" className="text-lg font-bold text-navy-900">
            {t.dashInfraSummaryTitle}
          </h2>
          {data && (
            <span className="text-xs font-mono text-slate-600">
              Graph v{data.station.graph_version} • {data.coverage.nodes_mapped} nodes •{' '}
              {data.coverage.pathways_mapped} pathways ({data.coverage.physically_surveyed_assets}{' '}
              physically surveyed)
            </span>
          )}
        </div>

        {graphQuery.isLoading ? (
          <LoadingState message={t.loadingLabel} />
        ) : graphQuery.isError ? (
          <ErrorState
            message={`${t.dashLoadError} (${(graphQuery.error as Error).message})`}
            onRetry={() => graphQuery.refetch()}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="rounded-xl border border-emerald-200 bg-white p-4">
                <div className="text-xs font-semibold text-emerald-800">{t.statusVerified}</div>
                <div className="text-2xl font-bold text-navy-900 mt-1">{counts.verified}</div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-white p-4">
                <div className="text-xs font-semibold text-amber-800">{t.statusStale}</div>
                <div className="text-2xl font-bold text-navy-900 mt-1">{counts.stale}</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-semibold text-slate-600">{t.statusUnverified}</div>
                <div className="text-2xl font-bold text-navy-900 mt-1">{counts.unverified}</div>
              </div>
              <div className="rounded-xl border border-orange-200 bg-white p-4">
                <div className="text-xs font-semibold text-orange-800">{t.statusReportedDown}</div>
                <div className="text-2xl font-bold text-navy-900 mt-1">{counts.reportedDown}</div>
              </div>
              <div className="rounded-xl border border-rose-200 bg-white p-4">
                <div className="text-xs font-semibold text-rose-800">
                  {t.statusConfirmedUnavailable}
                </div>
                <div className="text-2xl font-bold text-navy-900 mt-1">{counts.unavailable}</div>
              </div>
            </div>

            {/* Data Freshness & Survey Provenance Strip */}
            {data && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-bold text-navy-900">{t.dashFreshnessSummaryTitle}:</span>
                <div className="flex flex-wrap gap-3 font-mono text-slate-700">
                  <span>
                    {t.dashFreshLabel}: <strong>{counts.freshDim}</strong>
                  </span>
                  <span>
                    {t.dashStaleLabel}: <strong>{counts.staleDim}</strong>
                  </span>
                  <span>
                    {t.dashExpiredUnknownLabel}: <strong>{counts.expiredDim}</strong>
                  </span>
                  <span>
                    {t.dashPhysicalSurveyLabel}:{' '}
                    <strong>
                      {data.coverage.physically_surveyed_assets}/{data.coverage.total_assets}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Key Facilities */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-navy-900 mb-3">{t.dashAssetsTitle}</h2>
          {graphQuery.isLoading ? (
            <LoadingState message="Loading station infrastructure…" />
          ) : graphQuery.isError ? (
            <ErrorState
              message={(graphQuery.error as Error).message}
              onRetry={() => graphQuery.refetch()}
            />
          ) : assets.length === 0 ? (
            <p className="text-sm text-slate-500">No accessibility assets documented yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {assets.map((asset) => (
                <li
                  key={asset.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-navy-900">{asset.name}</div>
                    <div className="text-xs text-slate-500">
                      {asset.facility_type} • Source: {asset.source_type} • TTL: {asset.ttl_hours}h
                      • Freshness: {asset.freshness_status}
                    </div>
                  </div>
                  <CombinedStatusBadge status={asset.combined_status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Accessibility Notices & Incident Reports */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-navy-900">{t.dashRecentNoticesTitle}</h2>
            <Link to="/report" className="text-xs font-semibold text-teal-700 hover:underline">
              {t.submitIncident} →
            </Link>
          </div>
          {incidentsQuery.isLoading ? (
            <LoadingState message="Loading recent notices…" />
          ) : incidentsQuery.isError ? (
            <ErrorState
              message={(incidentsQuery.error as Error).message}
              onRetry={() => incidentsQuery.refetch()}
            />
          ) : incidentsQuery.data?.length ? (
            <ul className="space-y-2.5">
              {incidentsQuery.data.slice(0, 6).map((inc) => (
                <li
                  key={inc.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-navy-900 inline-flex items-center gap-1.5">
                      {inc.status === 'APPROVED' ? (
                        <AlertCircle className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                      )}
                      {inc.issue_type} • Asset: {inc.asset_id}
                    </span>
                    <span className="rounded bg-white border border-slate-300 px-2 py-0.5 font-mono text-[11px]">
                      {inc.status}
                    </span>
                  </div>
                  <p className="text-slate-700 mt-1">{inc.description}</p>
                  <div className="text-slate-500 mt-1 font-mono">
                    {inc.is_simulated ? '[SIMULATED] ' : ''}Observed{' '}
                    {new Date(inc.observed_at).toLocaleString()} • Corroborations:{' '}
                    {inc.corroboration_count}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">{t.dashEmptyNotices}</p>
          )}
        </section>
      </div>

      {/* Recent Planned Journeys (from persisted backend route sessions) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-navy-900">{t.dashRecentJourneysTitle}</h2>
          <Link to="/plan" className="text-xs font-semibold text-teal-700 hover:underline">
            {t.planAccessibleRoute} →
          </Link>
        </div>
        {recentJourneysQuery.data?.length ? (
          <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {recentJourneysQuery.data.map((j) => (
              <li
                key={j.session_id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-navy-900">{j.profile_type}</span>
                  <span className="rounded bg-white border border-slate-300 px-1.5 py-0.5 font-mono text-[10px]">
                    {j.outcome}
                  </span>
                </div>
                <div className="text-slate-700">
                  {j.origin_node_id} → {j.destination_node_id}
                </div>
                <div className="text-slate-500 font-mono">
                  {j.total_distance_m != null ? `${j.total_distance_m.toFixed(1)}m • ` : ''}
                  v{j.graph_version} • {new Date(j.calculated_at).toLocaleString()}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">{t.dashEmptyJourneys}</p>
        )}
      </section>
    </div>
  );
}
