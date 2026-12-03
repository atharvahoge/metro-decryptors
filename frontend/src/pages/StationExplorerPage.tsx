import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppContext } from '../app/AppContext';
import { AssetInspectorPanel } from '../components/AssetInspectorPanel';
import { IndoorGraphSvg } from '../components/IndoorGraphSvg';
import { ErrorState, LoadingState } from '../components/QueryStateCard';
import { api } from '../services/api';
import {
  loadStationGraphFromCache,
  saveStationGraphToCache,
} from '../services/offlineCache';
import type { InfrastructureNode, PathwayEdge } from '../types/api';

export function StationExplorerPage() {
  const { stationId, t, activeSession, isOnline } = useAppContext();
  const [selectedNode, setSelectedNode] = useState<InfrastructureNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<PathwayEdge | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  const graphQuery = useQuery({
    queryKey: ['station-graph', stationId],
    queryFn: () => api.getStationGraph(stationId),
  });

  const incidentsQuery = useQuery({
    queryKey: ['public-incidents', stationId],
    queryFn: () => api.listPublicIncidents(stationId),
  });

  useEffect(() => {
    if (graphQuery.data) {
      saveStationGraphToCache(graphQuery.data);
    }
  }, [graphQuery.data]);

  const cached = loadStationGraphFromCache();
  const usingCachedFallback = !graphQuery.data && graphQuery.isError && cached?.graph.station.id === stationId;
  const graph = graphQuery.data || (usingCachedFallback ? cached?.graph : undefined);

  const selectedAsset =
    graph?.assets.find((a) => a.id === selectedAssetId) ||
    (selectedNode?.facility_asset_id
      ? graph?.assets.find((a) => a.id === selectedNode.facility_asset_id) || null
      : selectedEdge?.facility_asset_id
      ? graph?.assets.find((a) => a.id === selectedEdge.facility_asset_id) || null
      : null);

  const highlightedNodeIds =
    activeSession?.route.station_id === stationId && activeSession.route.primary_route
      ? activeSession.route.primary_route.node_ids
      : [];
  const highlightedEdgeIds =
    activeSession?.route.station_id === stationId && activeSession.route.primary_route
      ? activeSession.route.primary_route.steps.map((s) => s.edge_id)
      : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-navy-900">
            {t.stationExplorerTitle}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">{t.explorerSubtitle}</p>
        </div>
        {graph && (
          <div className="text-xs font-mono bg-white border border-slate-200 rounded-lg px-3 py-1.5">
            Graph v{graph.station.graph_version} • Valid:{' '}
            <strong className={graph.validation.is_valid ? 'text-emerald-700' : 'text-rose-700'}>
              {graph.validation.is_valid ? 'PASS' : 'ERRORS'}
            </strong>
          </div>
        )}
      </div>

      {(!isOnline || usingCachedFallback) && cached && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
        >
          Showing cached station topology from{' '}
          <span className="font-mono">{new Date(cached.cachedAt).toLocaleString()}</span>. Live operational status cannot be verified offline.
        </div>
      )}

      {graphQuery.isLoading && !graph && <LoadingState message="Loading station pathway graph…" />}

      {graphQuery.isError && !graph && (
        <ErrorState
          message={`Unable to load station graph: ${(graphQuery.error as Error).message}`}
          onRetry={() => graphQuery.refetch()}
        />
      )}

      {graph && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2">
            <IndoorGraphSvg
              floors={graph.floors}
              nodes={graph.nodes}
              edges={graph.edges}
              assets={graph.assets}
              highlightedNodeIds={highlightedNodeIds}
              highlightedEdgeIds={highlightedEdgeIds}
              selectedNodeId={selectedNode?.id || null}
              selectedEdgeId={selectedEdge?.id || null}
              onSelectNode={(n) => {
                setSelectedNode(n);
                setSelectedEdge(null);
                setSelectedAssetId(n.facility_asset_id);
              }}
              onSelectEdge={(edge) => {
                setSelectedEdge(edge);
                setSelectedNode(null);
                setSelectedAssetId(edge.facility_asset_id);
              }}
              onSelectAsset={(aid) => setSelectedAssetId(aid)}
            />
          </div>

          <div className="space-y-4">
            <AssetInspectorPanel
              selectedNode={selectedNode}
              selectedEdge={selectedEdge}
              selectedAsset={selectedAsset}
              stationName={graph.station.name}
              floors={graph.floors}
              incidents={incidentsQuery.data || []}
            />

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-bold text-navy-900 mb-2">Quick Asset Selector</h2>
              <div className="flex flex-wrap gap-1.5">
                {graph.assets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      setSelectedAssetId(asset.id);
                      setSelectedEdge(null);
                      const matchingNode = graph.nodes.find(
                        (n) => n.facility_asset_id === asset.id
                      );
                      setSelectedNode(matchingNode || null);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                      selectedAssetId === asset.id
                        ? 'bg-navy-900 text-white border-navy-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {asset.name.split('(')[0].trim()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
