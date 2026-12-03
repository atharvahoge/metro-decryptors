import { useQuery } from '@tanstack/react-query';
import { Clock, Database, History, Info } from 'lucide-react';
import { api } from '../services/api';
import type { FacilityAsset, InfrastructureNode } from '../types/api';
import { CombinedStatusBadge, DimensionChips } from './StatusBadge';

export function AssetInspectorPanel({
  selectedNode,
  selectedAsset,
}: {
  selectedNode: InfrastructureNode | null;
  selectedAsset: FacilityAsset | null;
}) {
  const historyQuery = useQuery({
    queryKey: ['asset-history', selectedAsset?.id],
    queryFn: () => api.getAssetHistory(selectedAsset!.id),
    enabled: Boolean(selectedAsset?.id),
  });

  if (!selectedNode && !selectedAsset) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        <div className="flex items-center gap-2 font-semibold text-navy-900 mb-1">
          <Info className="h-4 w-4 text-teal-600" aria-hidden="true" />
          Infrastructure Inspector
        </div>
        <p>Select any node or facility on the indoor pathway graph to inspect measurements, provenance, verification, freshness TTL, and status transition history.</p>
      </div>
    );
  }

  const nextExpiry =
    selectedAsset?.last_observed_at && selectedAsset.ttl_hours
      ? new Date(
          new Date(selectedAsset.last_observed_at).getTime() +
            selectedAsset.ttl_hours * 3600 * 1000
        ).toISOString()
      : null;

  return (
    <aside
      aria-label="Infrastructure Inspector"
      className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm"
    >
      {selectedNode && (
        <div className="border-b border-slate-200 pb-3">
          <div className="text-xs font-mono uppercase tracking-wide text-teal-700">
            Node • {selectedNode.node_type}
          </div>
          <h3 className="text-base font-bold text-navy-900 mt-0.5">
            {selectedNode.display_name}
          </h3>
          <p className="text-xs text-slate-600 mt-1">{selectedNode.description}</p>
          {selectedNode.landmark_instructions && (
            <p className="text-xs text-teal-800 bg-teal-50 rounded px-2.5 py-1.5 mt-2">
              <strong>Landmark guidance:</strong> {selectedNode.landmark_instructions}
            </p>
          )}
          <div className="mt-2 text-xs text-slate-500 font-mono">
            ID: {selectedNode.id} | Indoor Coords: (
            {selectedNode.indoor_x ?? 'Unknown'}, {selectedNode.indoor_y ?? 'Unknown'})
          </div>
        </div>
      )}

      {selectedAsset && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-mono text-slate-500">
                Asset {selectedAsset.id} • {selectedAsset.facility_type}
              </div>
              <h4 className="text-sm font-bold text-navy-900">{selectedAsset.name}</h4>
            </div>
            <CombinedStatusBadge status={selectedAsset.combined_status} />
          </div>

          <DimensionChips
            verification={selectedAsset.verification_status}
            freshness={selectedAsset.freshness_status}
            operational={selectedAsset.operational_status}
          />

          <dl className="grid grid-cols-1 gap-1.5 text-xs bg-slate-50 rounded-lg p-3 border border-slate-200">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 inline-flex items-center gap-1">
                <Database className="h-3.5 w-3.5" aria-hidden="true" /> Provenance:
              </dt>
              <dd className="font-medium text-slate-900">{selectedAsset.source_type}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Verified By:</dt>
              <dd className="font-medium text-slate-900">
                {selectedAsset.verified_by || 'Not verified'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Last Observed:
              </dt>
              <dd className="font-mono text-slate-900">
                {selectedAsset.last_observed_at
                  ? new Date(selectedAsset.last_observed_at).toLocaleString()
                  : 'Unknown'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Freshness TTL:</dt>
              <dd className="font-mono text-slate-900">{selectedAsset.ttl_hours} hours</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Next Expiry:</dt>
              <dd className="font-mono text-slate-900">
                {nextExpiry ? new Date(nextExpiry).toLocaleString() : 'Unknown'}
              </dd>
            </div>
          </dl>

          {Object.keys(selectedAsset.attributes).length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1">
                Documented Attributes
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(selectedAsset.attributes).map(([k, v]) => (
                  <span
                    key={k}
                    className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-mono text-slate-700"
                  >
                    {k}: {String(v)}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
              <History className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
              Status History
            </div>
            {historyQuery.isLoading ? (
              <p className="text-xs text-slate-500">Loading transition history…</p>
            ) : historyQuery.data?.transitions.length ? (
              <ul className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {historyQuery.data.transitions.map((tr) => (
                  <li
                    key={tr.id}
                    className="rounded border border-slate-200 bg-slate-50 p-2 text-[11px]"
                  >
                    <div className="font-semibold text-slate-900">
                      {tr.from_operational} → {tr.to_operational}
                    </div>
                    <div className="text-slate-600">{tr.reason}</div>
                    <div className="text-slate-500 font-mono mt-0.5">
                      {new Date(tr.created_at).toLocaleString()} • {tr.actor_id}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">No recorded status transitions yet.</p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

