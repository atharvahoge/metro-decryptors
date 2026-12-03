import { useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldOff, XCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { CombinedStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

export function CaregiverCardPage() {
  const { token } = useParams<{ token: string }>();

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
      <div className="max-w-3xl mx-auto rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Fetching and revalidating live caregiver journey card…
      </div>
    );
  }

  if (cardQuery.isError) {
    return (
      <div className="max-w-xl mx-auto rounded-xl border border-rose-300 bg-rose-50 p-6 text-sm text-rose-900">
        <strong>Caregiver Card Unavailable:</strong> {(cardQuery.error as Error).message}
      </div>
    );
  }

  const data = cardQuery.data!;
  const route = data.latest_route;
  const currentUrl = window.location.href;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-teal-700 uppercase">
              Live Caregiver Journey Card
            </div>
            <h1 className="text-xl font-bold text-navy-900 mt-0.5">{data.card.label}</h1>
            <p className="text-xs text-slate-600 mt-1">
              {data.station_name} • Graph v{data.graph_version} • Live resolved at{' '}
              <span className="font-mono">{new Date(data.resolved_at).toLocaleString()}</span>
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <QRCodeSVG value={currentUrl} size={84} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => cardQuery.refetch()}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh Live State
              </button>
              <button
                type="button"
                onClick={() => revokeMutation.mutate()}
                className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-100"
              >
                <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                Revoke Link
              </button>
            </div>
          </div>
        </div>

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
        </div>

        {route.blocking_diagnostic && (
          <div className="rounded-lg border border-rose-200 bg-white p-4 text-xs space-y-2">
            <div className="font-bold text-rose-900">Blocking Facilities &amp; Assistance:</div>
            <ul className="list-disc pl-4">
              {route.blocking_diagnostic.blocking_assets.map((b) => (
                <li key={b.asset_id}>
                  {b.name} — {b.operational_status}
                </li>
              ))}
            </ul>
            {data.assistance_guidance && (
              <div className="rounded bg-slate-100 p-2 text-slate-800">
                <strong>Assistance:</strong> {data.assistance_guidance}
              </div>
            )}
          </div>
        )}

        {route.primary_route && (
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
                {step.landmark_instructions && (
                  <div className="text-teal-800 mt-1">{step.landmark_instructions}</div>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

