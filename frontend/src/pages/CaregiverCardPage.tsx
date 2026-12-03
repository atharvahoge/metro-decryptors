import { useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldOff, XCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAppContext } from '../app/AppContext';
import { ErrorState, LoadingState } from '../components/QueryStateCard';
import { CombinedStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

export function CaregiverCardPage() {
  const { token } = useParams<{ token: string }>();
  const { t } = useAppContext();

  const cardQuery = useQuery({
    queryKey: ['caregiver-card', token],
    queryFn: () => api.resolveCaregiverCard(token!),
    enabled: Boolean(token),
  });

  const revokeMutation = useMutation({
    mutationFn: () => api.revokeCaregiverCard(token!),
    onSuccess: () => cardQuery.refetch(),
  });

  if (cardQuery.isLoading) {
    return (
      <div className="max-w-3xl mx-auto">
        <LoadingState message="Fetching and revalidating live caregiver journey card…" />
      </div>
    );
  }

  if (cardQuery.isError) {
    return (
      <div className="max-w-xl mx-auto">
        <ErrorState
          message={`${t.caregiverUnavailable}: ${(cardQuery.error as Error).message}`}
          onRetry={() => cardQuery.refetch()}
        />
      </div>
    );
  }

  const data = cardQuery.data!;
  const route = data.latest_route;
  const currentUrl = window.location.href;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {data.is_synthetic_demo && (
        <div
          role="note"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950 flex items-center justify-between gap-2"
        >
          <span>
            {data.disclaimer_text ||
              'SYNTHETIC DEMONSTRATION DATA — NOT A PHYSICALLY SURVEYED PUNE METRO STATION.'}
          </span>
          <span className="rounded bg-amber-200 px-2 py-0.5 text-[11px] font-bold">
            {t.simulatedDataLabel}
          </span>
        </div>
      )}

      {data.card.revoked && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-900"
        >
          {t.caregiverRevokedBanner}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-teal-700 uppercase">{t.caregiverSubtitle}</div>
            <h1 className="text-xl font-bold text-navy-900 mt-0.5">{data.card.label}</h1>
            <p className="text-xs text-slate-600 mt-1">
              {data.station_name} • Graph v{data.graph_version} • Live resolved at{' '}
              <span className="font-mono">{new Date(data.resolved_at).toLocaleString()}</span>
            </p>
            <p className="text-xs font-mono text-slate-700 mt-1">
              Profile: {route.profile_applied.profile_type} • {route.origin_node_id} →{' '}
              {route.destination_node_id}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <QRCodeSVG value={currentUrl} size={84} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => cardQuery.refetch()}
                disabled={cardQuery.isFetching}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {t.caregiverRefreshLive}
              </button>
              <button
                type="button"
                disabled={data.card.revoked || revokeMutation.isPending}
                onClick={() => revokeMutation.mutate()}
                className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-100 disabled:opacity-50"
              >
                <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                {t.caregiverRevokeLink}
              </button>
            </div>
          </div>
        </div>

        {revokeMutation.isError && (
          <ErrorState message={(revokeMutation.error as Error).message} />
        )}

        <div
          role="status"
          className={`rounded-lg border p-4 text-sm ${
            route.outcome === 'NO_VERIFIED_ACCESSIBLE_ROUTE'
              ? 'border-rose-300 bg-rose-50 text-rose-950'
              : route.outcome === 'ACCESSIBLE_WITH_UNCERTAINTY'
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : 'border-emerald-300 bg-emerald-50 text-emerald-950'
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            {route.outcome === 'NO_VERIFIED_ACCESSIBLE_ROUTE' ? (
              <XCircle className="h-5 w-5 text-rose-700" aria-hidden="true" />
            ) : route.outcome === 'ACCESSIBLE_WITH_UNCERTAINTY' ? (
              <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            )}
            <span>{route.outcome.replaceAll('_', ' ')}</span>
          </div>
          <p className="text-xs mt-1">{route.why_selected}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-mono">
            <span>Verified: {route.verified_infrastructure_count}</span>
            <span>Stale: {route.stale_infrastructure_count}</span>
            <span>Unknown: {route.unknown_infrastructure_count}</span>
          </div>
        </div>

        {(route.reported_disruptions.length > 0 || route.limitations.length > 0) && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
            <strong>Warnings:</strong>
            <ul className="list-disc pl-4">
              {route.reported_disruptions.map((d, idx) => (
                <li key={`d-${idx}`}>{d}</li>
              ))}
              {route.limitations.map((lim, idx) => (
                <li key={`l-${idx}`}>{lim}</li>
              ))}
            </ul>
          </div>
        )}

        {data.assistance_guidance && (
          <div className="rounded-lg border border-slate-200 bg-slate-100 p-3 text-xs text-slate-800">
            <strong>{t.noRouteAssistanceTitle}:</strong> {data.assistance_guidance}
          </div>
        )}

        {route.blocking_diagnostic && (
          <div className="rounded-lg border border-rose-200 bg-white p-4 text-xs space-y-2">
            <div className="font-bold text-rose-900">Blocking Facilities &amp; Constraints:</div>
            <ul className="list-disc pl-4">
              {route.blocking_diagnostic.blocking_assets.map((b) => (
                <li key={b.asset_id}>
                  {b.name} ({b.facility_type}) — {b.operational_status}
                </li>
              ))}
            </ul>
          </div>
        )}

        {route.primary_route && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-navy-900">
              <span>{t.caregiverPathwayHeading}</span>
              <span className="font-mono text-slate-600">
                Total: {route.primary_route.total_distance_m ?? 'Unknown'}m
              </span>
            </div>
            <ol className="space-y-2">
              {route.primary_route.steps.map((step, i) => (
                <li
                  key={`${step.edge_id}-${i}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-navy-900">
                      {i + 1}. {step.from_node_name} → {step.to_node_name}
                    </span>
                    {step.asset_combined_status && (
                      <CombinedStatusBadge status={step.asset_combined_status} />
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 font-mono text-[11px] text-slate-600">
                    <span>Dist: {step.distance_m ?? 'Unknown'}m</span>
                    {step.facility_name && <span>Facility: {step.facility_name}</span>}
                  </div>
                  {step.landmark_instructions && (
                    <div className="text-teal-800 mt-1">{step.landmark_instructions}</div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
