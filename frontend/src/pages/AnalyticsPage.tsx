import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle } from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import { ErrorState, LoadingState } from '../components/QueryStateCard';
import { api } from '../services/api';

export function AnalyticsPage() {
  const { stationId, t } = useAppContext();

  const summaryQuery = useQuery({
    queryKey: ['analytics-summary', stationId],
    queryFn: () => api.getAnalyticsSummary(stationId),
  });

  const data = summaryQuery.data;

  const issueChartData = data
    ? Object.entries(data.incidents.by_issue_type).map(([name, count]) => ({
        name: name.replaceAll('_', ' '),
        count,
      }))
    : [];

  const coverageChartData = data
    ? [
        { name: 'Verified', count: data.verification_coverage.verified || 0 },
        { name: 'Stale', count: data.verification_coverage.stale || 0 },
        { name: 'Unverified', count: data.verification_coverage.unverified || 0 },
        { name: 'Reported Down', count: data.verification_coverage.reported_down || 0 },
        { name: 'Unavailable', count: data.verification_coverage.confirmed_unavailable || 0 },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-navy-900">{t.analyticsTitle}</h1>
          <p className="text-xs sm:text-sm text-slate-600">{t.analyticsSubtitle}</p>
        </div>
        {data?.contains_synthetic_demo_data && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            {t.simulatedDataLabel}
          </span>
        )}
      </div>

      {summaryQuery.isLoading && <LoadingState message="Loading authority analytics…" />}
      {summaryQuery.isError && (
        <ErrorState
          message={`Unable to load analytics summary: ${(summaryQuery.error as Error).message}`}
          onRetry={() => summaryQuery.refetch()}
        />
      )}

      {data && (
        <>
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs sm:text-sm text-amber-950">
            {data.data_disclosure}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-600">{t.analyticsTotalIncidents}</div>
              <div className="text-2xl font-bold text-navy-900 mt-1">{data.incidents.total}</div>
              <div className="text-[11px] text-slate-500 mt-1">
                Simulated: {data.incidents.simulated_count} • Real: {data.incidents.real_recorded_count}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-600">{t.analyticsAvgReview}</div>
              <div className="text-2xl font-bold text-navy-900 mt-1">
                {data.incidents.avg_time_to_review_minutes !== null
                  ? `${data.incidents.avg_time_to_review_minutes} min`
                  : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">From recorded timestamps</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-600">{t.analyticsAvgResolution}</div>
              <div className="text-2xl font-bold text-navy-900 mt-1">
                {data.incidents.avg_time_to_resolution_minutes !== null
                  ? `${data.incidents.avg_time_to_resolution_minutes} min`
                  : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">From recorded timestamps</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-600">{t.analyticsMeasuredPathways}</div>
              <div className="text-2xl font-bold text-navy-900 mt-1">
                {data.survey_coverage.measured_pathways}/{data.survey_coverage.pathways_mapped}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Physically surveyed assets: {data.survey_coverage.physically_surveyed_assets}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section
              aria-label="Infrastructure Verification Coverage Chart"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-sm font-bold text-navy-900 mb-3">
                Asset Verification &amp; Freshness Breakdown
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={coverageChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0D7377" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="sr-only">
                Verification coverage counts:{' '}
                {coverageChartData.map((d) => `${d.name}: ${d.count}`).join(', ')}
              </p>
            </section>

            <section
              aria-label="Incidents by Category Chart"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-sm font-bold text-navy-900 mb-3">
                Reported Incidents by Issue Type
              </h2>
              {issueChartData.length === 0 ? (
                <p className="text-sm text-slate-500 py-12 text-center">
                  {t.analyticsEmptyIncidents}
                </p>
              ) : (
                <>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={issueChartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#0F2942" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="sr-only">
                    Incident distribution:{' '}
                    {issueChartData.map((d) => `${d.name}: ${d.count}`).join(', ')}
                  </p>
                </>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-navy-900 mb-2">
              Frequently Failing / Reported Assets
            </h2>
            {data.incidents.frequently_failing_assets.length === 0 ? (
              <p className="text-xs text-slate-500">No asset incident history recorded yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {data.incidents.frequently_failing_assets.map((row) => (
                  <li key={row.asset_id} className="py-2 flex justify-between">
                    <span className="font-medium text-navy-900">
                      {row.asset_name} ({row.asset_id})
                    </span>
                    <span className="font-mono font-bold">{row.incident_count} report(s)</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
