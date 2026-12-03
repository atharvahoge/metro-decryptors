import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Layers,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAppContext } from '../app/AppContext';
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
  selectedEdgeId?: string | null;
  onSelectNode?: (node: InfrastructureNode) => void;
  onSelectEdge?: (edge: PathwayEdge) => void;
  onSelectAsset?: (assetId: string) => void;
}

const NODE_TYPE_CODE: Record<string, string> = {
  ENTRANCE: 'IN',
  EXIT: 'EX',
  TICKETING_COUNTER: 'TK',
  TICKET_VENDING_MACHINE: 'TV',
  AUTOMATIC_GATE: 'GT',
  CORRIDOR: 'CR',
  LIFT: 'LF',
  LIFT_LOBBY: 'LL',
  RAMP: 'RM',
  STAIRS: 'ST',
  LANDING: 'LD',
  PLATFORM: 'PL',
  WAITING_AREA: 'WT',
  RESTING_POINT: 'RS',
  ACCESSIBLE_RESTROOM: 'WC',
  ASSISTANCE_DESK: 'AS',
  TRAIN_BOARDING_POINT: 'TB',
};

export function IndoorGraphSvg({
  floors,
  nodes,
  edges,
  assets,
  highlightedNodeIds = [],
  highlightedEdgeIds = [],
  selectedNodeId = null,
  selectedEdgeId = null,
  onSelectNode,
  onSelectEdge,
  onSelectAsset,
}: IndoorGraphSvgProps) {
  const { t } = useAppContext();
  const sortedFloors = useMemo(
    () => [...floors].sort((a, b) => a.level_order - b.level_order),
    [floors]
  );
  const [activeFloorId, setActiveFloorId] = useState<string>('ALL');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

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
    const rawX = node.indoor_x ?? 120 + ((node.display_name.length * 17) % 700);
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
        width: isRoute ? 5 : 3.2,
        label: 'Confirmed Unavailable',
      };
    }
    if (asset?.operational_status === 'REPORTED_DOWN') {
      return {
        stroke: '#C2410C',
        dash: '6 3',
        width: isRoute ? 5 : 3.2,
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
        width: 2.6,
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
      width: 2.6,
      label: 'Step-Free Verified Pathway',
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[role="button"]')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({
      x: Math.round(dragRef.current.origX + dx / zoom),
      y: Math.round(dragRef.current.origY + dy / zoom),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Station floor selector"
        >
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

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setPan((p) => ({ ...p, x: p.x + 60 }))}
            aria-label="Pan station graph left"
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPan((p) => ({ ...p, y: p.y + 60 }))}
            aria-label="Pan station graph up"
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPan((p) => ({ ...p, y: p.y - 60 }))}
            aria-label="Pan station graph down"
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPan((p) => ({ ...p, x: p.x - 60 }))}
            aria-label="Pan station graph right"
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 mr-1"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.9, +(z + 0.15).toFixed(2)))}
            aria-label="Zoom in station graph"
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <span className="text-[11px] font-mono text-slate-600 px-1">
            {Math.round(zoom * 100)}%
          </span>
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
          Indoor layout coordinates are unavailable for this station; displaying structured schematic topology graph without claiming physical dimensions.
        </div>
      )}

      <div className="relative bg-slate-50 overflow-auto max-h-[640px]">
        <svg
          role="img"
          aria-label="Indoor floor-aware station accessibility pathway graph"
          viewBox={`${-pan.x} ${-pan.y} ${1000 / zoom} ${totalHeight / zoom}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="w-full min-w-[680px] h-auto select-none cursor-grab active:cursor-grabbing"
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
                    {floor.name}{' '}
                    {floor.elevation_m !== null ? `(Elev: ${floor.elevation_m}m)` : ''}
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

          {/* Pathway Edges (interactive & keyboard focusable) */}
          {visibleEdges.map((edge) => {
            const src = nodeMap.get(edge.source_node_id);
            const dst = nodeMap.get(edge.target_node_id);
            if (!src || !dst) return null;
            const p1 = getNodeCoords(src);
            const p2 = getNodeCoords(dst);
            const style = getEdgeStyle(edge);
            const isSelectedEdge = selectedEdgeId === edge.id;
            const midX = (p1.x + p2.x) / 2;
            const midY = (p1.y + p2.y) / 2;

            const handleSelectEdge = () => {
              onSelectEdge?.(edge);
              if (edge.facility_asset_id) {
                onSelectAsset?.(edge.facility_asset_id);
              }
            };

            const edgeAsset = edge.facility_asset_id
              ? assetMap.get(edge.facility_asset_id)
              : undefined;
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = (-dy / len) * 7;
            const ny = (dx / len) * 7;
            const hitPoints = `${p1.x + nx},${p1.y + ny} ${p2.x + nx},${p2.y + ny} ${
              p2.x - nx
            },${p2.y - ny} ${p1.x - nx},${p1.y - ny}`;

            return (
              <g
                key={edge.id}
                role="button"
                tabIndex={0}
                aria-label={`Pathway ${edge.id}${
                  edgeAsset ? ` (${edgeAsset.name})` : ''
                }: ${style.label}${
                  edge.distance_m !== null ? `, ${edge.distance_m} meters` : ''
                }`}
                className="cursor-pointer focus:outline-none"
                onClick={handleSelectEdge}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectEdge();
                  }
                }}
              >
                {isSelectedEdge && (
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#0F2942"
                    strokeWidth={style.width + 5}
                    strokeLinecap="round"
                    opacity={0.3}
                  />
                )}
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
                {/* Polygon hit area guarantees non-zero bounding box even on horizontal/vertical edges */}
                <polygon points={hitPoints} fill="transparent" />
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
            const typeCode = NODE_TYPE_CODE[node.node_type] || 'ND';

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
                    r={17}
                    fill="none"
                    stroke={isSelected ? '#0F2942' : '#0D7377'}
                    strokeWidth={3}
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={12}
                  fill={fill}
                  stroke="#FFFFFF"
                  strokeWidth={2.5}
                />
                <text
                  x={x}
                  y={y + 3}
                  textAnchor="middle"
                  fontSize={7.5}
                  fontWeight={700}
                  fill="#FFFFFF"
                  className="font-mono pointer-events-none"
                >
                  {typeCode}
                </text>
                <rect
                  x={x - 66}
                  y={y + 14}
                  width={132}
                  height={17}
                  rx={4}
                  fill="rgba(255,255,255,0.92)"
                />
                <text
                  x={x}
                  y={y + 26}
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

      {/* Interactive Cross-floor connectors when viewing single floor */}
      {activeFloorId !== 'ALL' && crossFloorEdges.length > 0 && (
        <div className="border-t border-slate-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-950 space-y-1.5">
          <div className="font-semibold">Vertical Connectors to Other Floors:</div>
          <div className="flex flex-wrap gap-1.5">
            {crossFloorEdges.map((e) => {
              const s = nodeMap.get(e.source_node_id);
              const d = nodeMap.get(e.target_node_id);
              const targetNode = s && !visibleNodeIds.has(s.id) ? s : d;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => {
                    if (targetNode) {
                      setActiveFloorId(targetNode.floor_id);
                      onSelectNode?.(targetNode);
                    }
                    onSelectEdge?.(e);
                  }}
                  className="rounded border border-teal-300 bg-white px-2 py-0.5 text-[11px] font-medium text-teal-900 hover:bg-teal-100"
                >
                  {s?.display_name || e.source_node_id} ↔ {d?.display_name || e.target_node_id}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Explicit Accessible Legend */}
      <div
        aria-label={t.legendTitle}
        className="border-t border-slate-200 bg-white px-4 py-3 space-y-2 text-xs text-slate-700"
      >
        <div className="flex flex-wrap gap-4">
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
        <div className="text-[11px] text-slate-500 font-mono">
          Node Badges: IN Entrance • EX Exit • TK Ticketing • GT Gate • CR Corridor • LF Lift • RM Ramp • ST Stairs • PL Platform • RS Rest • AS Assistance
        </div>
      </div>
    </div>
  );
}
