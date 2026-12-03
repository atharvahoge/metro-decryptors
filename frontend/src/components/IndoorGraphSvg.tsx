import { useMemo, useState } from 'react';
import { Layers, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  FacilityAsset,
  InfrastructureNode,
  PathwayEdge,
  StationFloor,
} from '../types/api';

interface IndoorGraphSvgProps {
  floors: StationFloor[];
  nodes: InfrastructureNode[];
  edges: PathwayEdge[];
  assets: FacilityAsset[];
  highlightedNodeIds?: string[];
  highlightedEdgeIds?: string[];
  selectedNodeId?: string | null;
  onSelectNode?: (node: InfrastructureNode) => void;
  onSelectAsset?: (assetId: string) => void;
}

export function IndoorGraphSvg({
  floors,
  nodes,
  edges,
  assets,
  highlightedNodeIds = [],
  highlightedEdgeIds = [],
  selectedNodeId = null,
  onSelectNode,
  onSelectAsset,
}: IndoorGraphSvgProps) {
  const sortedFloors = useMemo(
    () => [...floors].sort((a, b) => a.level_order - b.level_order),
    [floors]
  );
  const [activeFloorId, setActiveFloorId] = useState<string>('ALL');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const assetMap = useMemo(() => {
    const map = new Map<string, FacilityAsset>();
    assets.forEach((a) => map.set(a.id, a));
    return map;
  }, [assets]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, InfrastructureNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  const floorIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    sortedFloors.forEach((f, idx) => map.set(f.id, idx));
    return map;
  }, [sortedFloors]);

  const hasIndoorCoords = nodes.some(
    (n) => n.indoor_x !== null && n.indoor_y !== null
  );

  // Stacked multi-floor view puts L2 at top, L1 middle, L0 bottom so vertical transitions are intuitive
  const getNodeCoords = (node: InfrastructureNode): { x: number; y: number } => {
    const floorIdx = floorIndexMap.get(node.floor_id) ?? 0;
    const rawX = node.indoor_x ?? 120 + (node.display_name.length * 17) % 700;
    const rawY = node.indoor_y ?? 140;

    if (activeFloorId !== 'ALL') {
      return { x: rawX, y: rawY };
    }
    const bandHeight = 390;
    const invertedFloor = Math.max(0, sortedFloors.length - 1 - floorIdx);
    return {
      x: rawX,
      y: invertedFloor * bandHeight + rawY * 0.78,
    };
  };

  const visibleNodes = useMemo(
    () =>
      activeFloorId === 'ALL'
        ? nodes
        : nodes.filter((n) => n.floor_id === activeFloorId),
    [nodes, activeFloorId]
  );

  const visibleNodeIds = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(
    () =>
      edges.filter(
        (e) =>
          visibleNodeIds.has(e.source_node_id) &&
          visibleNodeIds.has(e.target_node_id)
      ),
    [edges, visibleNodeIds]
  );

  const crossFloorEdges = useMemo(() => {
    if (activeFloorId === 'ALL') return [];
    return edges.filter((e) => {
      const srcIn = visibleNodeIds.has(e.source_node_id);
      const dstIn = visibleNodeIds.has(e.target_node_id);
      return srcIn !== dstIn;
    });
  }, [edges, visibleNodeIds, activeFloorId]);

  const totalHeight =
    activeFloorId === 'ALL' ? Math.max(460, sortedFloors.length * 390 + 20) : 480;

  const getEdgeStyle = (edge: PathwayEdge) => {
    const asset = edge.facility_asset_id
      ? assetMap.get(edge.facility_asset_id)
      : undefined;
    const isRoute = highlightedEdgeIds.includes(edge.id);

    if (asset?.operational_status === 'CONFIRMED_UNAVAILABLE') {
      return {
        stroke: '#BE123C',
        dash: '4 4',
        width: isRoute ? 5 : 3,
        label: 'Confirmed Unavailable',
      };
    }
    if (asset?.operational_status === 'REPORTED_DOWN') {
      return {
        stroke: '#C2410C',
        dash: '6 3',
        width: isRoute ? 5 : 3,
        label: 'Reported Down (Unverified)',
      };
    }
    if (isRoute) {
      return {
        stroke: '#0D7377',
        dash: undefined,
        width: 5.5,
        label: 'Selected Accessible Route',
      };
    }
    if (edge.is_step_free === false || (edge.stairs_count ?? 0) > 0) {
      return {
        stroke: '#64748B',
        dash: '2 4',
        width: 2.2,
        label: 'Stairs (Not Step-Free)',
      };
    }
    if (
      edge.verification_status !== 'VERIFIED' ||
      edge.is_step_free === null ||
      asset?.combined_status === 'STALE' ||
      asset?.combined_status === 'UNVERIFIED'
    ) {
      return {
        stroke: '#D97706',
        dash: '8 4',
        width: 2.5,
        label: 'Stale / Unverified / Unknown',
      };
    }
    if ((edge.slope_percent ?? 0) > 3.5) {
      return {
        stroke: '#0284C7',
        dash: '10 3',
        width: 2.8,
        label: 'Accessible Ramp',
      };
    }
    return {
      stroke: '#0F766E',
      dash: undefined,
      width: 2.5,
      label: 'Step-Free Verified Pathway',
    };
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Station floor selector">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 mr-1">
            <Layers className="h-4 w-4 text-teal-600" aria-hidden="true" />
            Floors:
          </span>
          <button
            type="button"
            role="tab"
            aria-selected={activeFloorId === 'ALL'}
            onClick={() => setActiveFloorId('ALL')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${
              activeFloorId === 'ALL'
                ? 'bg-navy-900 text-white'
                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            All Floors (Vertical Links)
          </button>
          {sortedFloors.map((floor) => (
            <button
              key={floor.id}
              type="button"
              role="tab"
              aria-selected={activeFloorId === floor.id}
              onClick={() => setActiveFloorId(floor.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                activeFloorId === floor.id
                  ? 'bg-navy-900 text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              L{floor.level_order}: {floor.name.split('(')[0].trim()}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}
            aria-label="Zoom in station graph"
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.65, +(z - 0.15).toFixed(2)))}
            aria-label="Zoom out station graph"
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Reset zoom and pan"
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!hasIndoorCoords && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900">
          Indoor layout coordinates are unavailable for this station; displaying structured topology graph without claiming physical dimensions.
        </div>
      )}

      <div className="relative bg-slate-50 overflow-auto max-h-[620px]">
        <svg
          role="img"
          aria-label="Indoor floor-aware station accessibility pathway graph"
          viewBox={`${-pan.x} ${-pan.y} ${1000 / zoom} ${totalHeight / zoom}`}
          className="w-full min-w-[680px] h-auto select-none"
        >
          {/* Floor Level Bands when viewing ALL floors */}
          {activeFloorId === 'ALL' &&
            sortedFloors.map((floor, idx) => {
              const inverted = sortedFloors.length - 1 - idx;
              const y0 = inverted * 390 + 10;
              return (
                <g key={floor.id}>
                  <rect
                    x={12}
                    y={y0}
                    width={976}
                    height={372}
                    rx={12}
                    fill="#FFFFFF"
                    stroke="#CBD5E1"
                    strokeWidth={1.5}
                  />
                  <text
                    x={28}
                    y={y0 + 26}
                    className="fill-navy-900 font-semibold"
                    fontSize={13}
                  >
                    {floor.name} {floor.elevation_m !== null ? `(Elev: ${floor.elevation_m}m)` : ''}
                  </text>
                </g>
              );
            })}

          {activeFloorId !== 'ALL' && (
            <rect
              x={12}
              y={10}
              width={976}
              height={455}
              rx={12}
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth={1.5}
            />
          )}

          {/* Pathway Edges */}
          {visibleEdges.map((edge) => {
            const src = nodeMap.get(edge.source_node_id);
            const dst = nodeMap.get(edge.target_node_id);
            if (!src || !dst) return null;
            const p1 = getNodeCoords(src);
            const p2 = getNodeCoords(dst);
            const style = getEdgeStyle(edge);
            const midX = (p1.x + p2.x) / 2;
            const midY = (p1.y + p2.y) / 2;

            return (
              <g key={edge.id}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={style.stroke}
                  strokeWidth={style.width}
                  strokeDasharray={style.dash}
                  strokeLinecap="round"
                  opacity={
                    highlightedEdgeIds.length > 0 && !highlightedEdgeIds.includes(edge.id)
                      ? 0.45
                      : 0.95
                  }
                />
                {edge.distance_m !== null && (
                  <text
                    x={midX}
                    y={midY - 5}
                    textAnchor="middle"
                    fontSize={9.5}
                    className="fill-slate-600 font-mono"
                  >
                    {edge.distance_m}m
                  </text>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {visibleNodes.map((node) => {
            const { x, y } = getNodeCoords(node);
            const asset = node.facility_asset_id
              ? assetMap.get(node.facility_asset_id)
              : undefined;
            const isHighlighted = highlightedNodeIds.includes(node.id);
            const isSelected = selectedNodeId === node.id;

            let fill = '#0F2942';
            if (asset?.combined_status === 'CONFIRMED_UNAVAILABLE') fill = '#BE123C';
            else if (asset?.combined_status === 'REPORTED_DOWN') fill = '#C2410C';
            else if (asset?.combined_status === 'STALE') fill = '#D97706';
            else if (asset?.combined_status === 'UNVERIFIED' || !node.verified) fill = '#64748B';
            else if (isHighlighted) fill = '#0D7377';

            const shortName = node.display_name.replace(/\s*\(L\d.*\)/, '');

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`${node.display_name}, type ${node.node_type}${
                  asset ? `, status ${asset.combined_status}` : ''
                }`}
                className="cursor-pointer focus:outline-none"
                onClick={() => {
                  onSelectNode?.(node);
                  if (node.facility_asset_id) {
                    onSelectAsset?.(node.facility_asset_id);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode?.(node);
                    if (node.facility_asset_id) {
                      onSelectAsset?.(node.facility_asset_id);
                    }
                  }
                }}
              >
                {(isSelected || isHighlighted) && (
                  <circle
                    cx={x}
                    cy={y}
                    r={16}
                    fill="none"
                    stroke={isSelected ? '#0F2942' : '#0D7377'}
                    strokeWidth={3}
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={10.5}
                  fill={fill}
                  stroke="#FFFFFF"
                  strokeWidth={2.5}
                />
                <rect
                  x={x - 66}
                  y={y + 13}
                  width={132}
                  height={17}
                  rx={4}
                  fill="rgba(255,255,255,0.92)"
                />
                <text
                  x={x}
                  y={y + 25}
                  textAnchor="middle"
                  fontSize={9.5}
                  className="fill-slate-900 font-medium"
                >
                  {shortName.length > 24 ? `${shortName.slice(0, 23)}…` : shortName}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Cross-floor connectors notice when viewing single floor */}
      {activeFloorId !== 'ALL' && crossFloorEdges.length > 0 && (
        <div className="border-t border-slate-200 bg-teal-50 px-4 py-2 text-xs text-teal-950">
          <strong>Vertical Connectors to Other Floors:</strong>{' '}
          {crossFloorEdges
            .map((e) => {
              const s = nodeMap.get(e.source_node_id);
              const d = nodeMap.get(e.target_node_id);
              return `${s?.display_name || e.source_node_id} ↔ ${d?.display_name || e.target_node_id}`;
            })
            .join(' | ')}
        </div>
      )}

      {/* Explicit Accessible Legend */}
      <div className="border-t border-slate-200 bg-white px-4 py-3 flex flex-wrap gap-4 text-xs text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-6 h-1 bg-teal-700" aria-hidden="true" />
          Step-Free Verified
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-6 h-0.5 border-t-2 border-dashed border-sky-600" aria-hidden="true" />
          Accessible Ramp
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-6 h-0.5 border-t-2 border-dotted border-slate-500" aria-hidden="true" />
          Stairs (Not Step-Free)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-6 h-0.5 border-t-2 border-dashed border-amber-600" aria-hidden="true" />
          Stale / Unknown
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-6 h-0.5 border-t-2 border-dashed border-orange-700" aria-hidden="true" />
          Reported Down (Pending)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-6 h-0.5 border-t-2 border-dashed border-rose-700" aria-hidden="true" />
          Confirmed Unavailable
        </span>
      </div>
    </div>
  );
}

