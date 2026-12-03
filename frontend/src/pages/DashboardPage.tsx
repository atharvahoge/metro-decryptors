import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  FileWarning,
  Navigation,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import { CombinedStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';
import { loadLastRouteFromCache } from '../services/offlineCache';

export function DashboardPage() {
  const { stationId, t, isOnline } = useAppContext();

  const graphQuery = useQuery({
    queryKey: ['station-graph', stationId],
    queryFn: () => api.getStationGraph(stationId),
  });

  const incidentsQuery = useQuery({
    queryKey: ['public-incidents', stationId],
    queryFn: () => api.listPublicIncidents(stationId),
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
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-navy-900 text-white p-6 sm:p-8 shadow-sm">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-teal-600/20 border border-teal-400/40 px-3 py-1 text-xs font-semibold text-teal-100">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Accessibility Intelligence &amp; Verified Journey Planning
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {data?.station.name || 'ACCESS360 Station Overview'}
          </h1>
          <p className="text-slate-200 text-sm sm:text-base">
            Verify step-free pathways, check live infrastructure freshness and approved disruptions,
            and plan journeys tailored to wheelchair, elderly, low-vision, and stroller mobility needs.
          </p>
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
      </section>

      {!isOnline && cachedRoute && (
        <section className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="font-bold">{t.offlineBannerTitle}</div>
          <p className="mt-1">
            Last calculated:{' '}
            <span className="font-mono">
              {new Date(cachedRoute.session.route.calculated_at).toLocaleString()}
            </span>{' '}
            (Graph v{cachedRoute.session.graph_version}). Live lift/ramp operational state cannot be
            verified while offline.
          </p>
        </section>
      )}

      {/* Coverage & Status Summary Cards */}
      <section aria-labelledby="infra-status-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="infra-status-heading" className="text-lg font-bold text-navy-900">
            Infrastructure Status &amp; Verification Coverage
          </h2>
          {data && (
            <span className="text-xs font-mono text-slate-600">
              Graph v{data.station.graph_version} • {data.coverage.nodes_mapped} nodes •{' '}
              {data.coverage.pathways_mapped} pathways ({data.coverage.physically_surveyed_assets}{' '}
              physically surveyed)
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="rounded-xl border border-emerald-200 bg-white p-4">
            <div className="text-xs font-semibold text-emerald-800">Verified &amp; Fresh</div>
            <div className="text-2xl font-bold text-navy-900 mt-1">{counts.verified}</div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-white p-4">
            <div className="text-xs font-semibold text-amber-800">Stale / Uncertain</div>
            <div className="text-2xl font-bold text-navy-900 mt-1">{counts.stale}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-600">Unverified</div>
            <div className="text-2xl font-bold text-navy-900 mt-1">{counts.unverified}</div>
          </div>
          <div className="rounded-xl border border-orange-200 bg-white p-4">
            <div className="text-xs font-semibold text-orange-800">Reported Down (Pending)</div>
            <div className="text-2xl font-bold text-navy-900 mt-1">{counts.reportedDown}</div>
          </div>
          <div className="rounded-xl border border-rose-200 bg-white p-4">
            <div className="text-xs font-semibold text-rose-800">Confirmed Unavailable</div>
            <div className="text-2xl font-bold text-navy-900 mt-1">{counts.unavailable}</div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Key Facilities */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-navy-900 mb-3">
            Station Accessibility Assets
          </h2>
          {graphQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading station infrastructure…</p>
          ) : graphQuery.isError ? (
            <p className="text-sm text-rose-700">
              Unable to load live infrastructure: {(graphQuery.error as Error).message}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {assets.map((asset) => (
                <li key={asset.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-navy-900">{asset.name}</div>
                    <div className="text-xs text-slate-500">
                      {asset.facility_type} • Source: {asset.source_type} • TTL: {asset.ttl_hours}h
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
            <h2 className="text-base font-bold text-navy-900">
              Recent Service &amp; Citizen Notices
            </h2>
            <Link to="/report" className="text-xs font-semibold text-teal-700 hover:underline">
              Submit report →
            </Link>
          </div>
          {incidentsQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading recent notices…</p>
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
            <p className="text-sm text-slate-500">
              No citizen or operator incident notices recorded for this station yet.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

