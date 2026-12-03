import { useQuery } from '@tanstack/react-query';
import { Clock, Database, History, Info, Route, ShieldAlert } from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import { api } from '../services/api';
import type {
  FacilityAsset,
  IncidentReport,
  InfrastructureNode,
  PathwayEdge,
  StationFloor,
} from '../types/api';
import { CombinedStatusBadge, DimensionChips } from './StatusBadge';

export function AssetInspectorPanel({
  selectedNode,
  selectedEdge = null,
  selectedAsset,
  stationName,
  floors = [],
  incidents = [],
}: {
  selectedNode: InfrastructureNode | null;
  selectedEdge?: PathwayEdge | null;
  selectedAsset: FacilityAsset | null;
  stationName?: string;
  floors?: StationFloor[];
  incidents?: IncidentReport[];
}) {
  const { t } = useAppContext();

  const historyQuery = useQuery({
    queryKey: ['asset-history', selectedAsset?.id],
    queryFn: () => api.getAssetHistory(selectedAsset!.id),
    enabled: Boolean(selectedAsset?.id),
  });

  if (!selectedNode && !selectedEdge && !selectedAsset) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        <div className="flex items-center gap-2 font-semibold text-navy-900 mb-1">
          <Info className="h-4 w-4 text-teal-600" aria-hidden="true" />
          {t.infrastructureInspectorTitle}
        </div>
        <p className="text-xs leading-relaxed">{t.inspectorPlaceholder}</p>
      </div>
    );
  }

  const floorLookup = new Map(floors.map((f) => [f.id, f.name]));
  const nodeFloorName = selectedNode ? floorLookup.get(selectedNode.floor_id) || selectedNode.floor_id : null;
  const assetFloorName =
    selectedAsset?.floor_id ? floorLookup.get(selectedAsset.floor_id) || selectedAsset.floor_id : 'Multi-level / Unassigned';

  const nextExpiry =
    selectedAsset?.last_observed_at && selectedAsset.ttl_hours
      ? new Date(
          new Date(selectedAsset.last_observed_at).getTime() +
            selectedAsset.ttl_hours * 3600 * 1000
        ).toISOString()
      : null;

  const assetIncidents = selectedAsset
    ? incidents.filter((inc) => inc.asset_id === selectedAsset.id)
    : [];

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
          {stationName && (
            <div className="text-[11px] text-slate-500 mt-0.5">
              {stationName} • {nodeFloorName}
            </div>
          )}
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

      {selectedEdge && (
        <div className="border-b border-slate-200 pb-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-mono uppercase tracking-wide text-teal-700 inline-flex items-center gap-1">
              <Route className="h-3.5 w-3.5" aria-hidden="true" />
              Pathway Edge • {selectedEdge.id}
            </div>
            <span className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-mono">
              {selectedEdge.verification_status}
            </span>
          </div>
          <div className="text-xs font-semibold text-navy-900 font-mono">
            {selectedEdge.source_node_id} {selectedEdge.bidirectional ? '↔' : '→'}{' '}
            {selectedEdge.target_node_id}
          </div>
          <dl className="grid grid-cols-2 gap-1.5 text-xs bg-slate-50 rounded-lg p-2.5 border border-slate-200 font-mono">
            <div>Distance: {selectedEdge.distance_m ?? 'Unknown'}m</div>
            <div>Width: {selectedEdge.clear_width_m ?? 'Unknown'}m</div>
            <div>Gradient: {selectedEdge.slope_percent ?? 'Unknown'}%</div>
            <div>
              Step-Free:{' '}
              {selectedEdge.is_step_free === null
                ? 'Unknown'
                : selectedEdge.is_step_free
                ? 'Yes'
                : 'No'}
            </div>
            <div>Stairs: {selectedEdge.stairs_count ?? 'Unknown'}</div>
            <div>
              Surface: {selectedEdge.surface_type || 'Unknown'} ({selectedEdge.surface_condition})
            </div>
            <div>
              Door Width: {selectedEdge.door_clear_width_m ?? 'N/A'}m
            </div>
            <div>
              Handrail / Tactile:{' '}
              {selectedEdge.has_handrail ? 'Handrail' : 'No handrail'} /{' '}
              {selectedEdge.has_tactile_guidance ? 'Tactile' : 'No tactile'}
            </div>
          </dl>
          {selectedEdge.obstacle_notes && (
            <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
              <strong>Notes:</strong> {selectedEdge.obstacle_notes}
            </div>
          )}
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
              <div className="text-[11px] text-slate-500">
                {stationName ? `${stationName} • ` : ''}
                {assetFloorName}
              </div>
            </div>
            <CombinedStatusBadge status={selectedAsset.combined_status} />
          </div>

          <DimensionChips
            verification={selectedAsset.verification_status}
            freshness={selectedAsset.freshness_status}
            operational={selectedAsset.operational_status}
          />

          <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded p-2">
            {t.inspectorStatusExplanation}
          </p>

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
              <dt className="text-slate-500">Last Verified:</dt>
              <dd className="font-mono text-slate-900">
                {selectedAsset.verified_at
                  ? new Date(selectedAsset.verified_at).toLocaleString()
                  : 'Unknown'}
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
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Evidence File:</dt>
              <dd className="font-mono text-slate-900">
                {selectedAsset.evidence_file_id || 'None attached'}
              </dd>
            </div>
          </dl>

          {Object.keys(selectedAsset.attributes).length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1">
                Documented Attributes &amp; Dimensions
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

          {assetIncidents.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                Asset Incident History ({assetIncidents.length})
              </div>
              <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {assetIncidents.map((inc) => (
                  <li
                    key={inc.id}
                    className="rounded border border-slate-200 bg-slate-50 p-2 text-[11px]"
                  >
                    <div className="font-semibold text-navy-900">
                      {inc.issue_type} • <span className="font-mono">{inc.status}</span>
                    </div>
                    <div className="text-slate-700">{inc.description}</div>
                    <div className="text-slate-500 font-mono">
                      Observed {new Date(inc.observed_at).toLocaleString()}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
              <History className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
              Status Transition History
            </div>
            {historyQuery.isLoading ? (
              <p className="text-xs text-slate-500">Loading transition history…</p>
            ) : historyQuery.isError ? (
              <p className="text-xs text-rose-700">
                Unable to load history: {(historyQuery.error as Error).message}
              </p>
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
