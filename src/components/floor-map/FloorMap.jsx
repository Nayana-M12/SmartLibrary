import React, { useMemo, useRef, useState } from 'react';
import { Maximize2, Move, ZoomIn, ZoomOut } from 'lucide-react';
import { FLOOR_DEFINITIONS, SHELF_LEVELS } from './floorLayouts';
import { computeGraphNavigation } from './navigationGraph';

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.2;

export function FloorMap({
  floorId = 'ground',
  selectedRackId = '',
  selectedShelfId = '',
  onSelectRack,
  onSelectShelf,
  highlightedLabel,
  interactiveRacks = false,
  showGraphOverlay = false,
  isUnavailable = false,
}) {
  const floor = FLOOR_DEFINITIONS[floorId] || FLOOR_DEFINITIONS.ground;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0 });

  const navigation = useMemo(
    () =>
      selectedRackId
        ? computeGraphNavigation(floor.id, selectedRackId, selectedShelfId)
        : null,
    [floor.id, selectedRackId, selectedShelfId],
  );

  const polylinePoints = useMemo(() => {
    if (!navigation) return '';
    return navigation.points.map((p) => `${p.x},${p.y}`).join(' ');
  }, [navigation]);

  const handleZoomIn = () =>
    setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.2).toFixed(2))));

  const handleZoomOut = () =>
    setZoom((z) => Math.max(MIN_ZOOM, Number((z - 0.2).toFixed(2))));

  const handleResetMap = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e) => {
    if (
      interactiveRacks &&
      e.target.closest('[data-rack-node="true"], [data-shelf-node="true"]')
    ) return;
    setDragging(true);
    dragOrigin.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handlePointerMove = (e) => {
    if (!dragging) return;
    setPan({
      x: e.clientX - dragOrigin.current.x,
      y: e.clientY - dragOrigin.current.y,
    });
  };

  const handlePointerUp = () => setDragging(false);

  const activeRackId = navigation?.rack?.id || '';
  const activeShelfId = navigation?.shelfId || selectedShelfId;
  const destinationLabelX = navigation
    ? Math.max(
        28,
        Math.min(
          navigation.rack.x + navigation.rack.w / 2 - 112,
          667,
        ),
      )
    : 0;
  const destinationLabelY = navigation
    ? Math.max(navigation.rack.y - 28, 26)
    : 0;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60 shadow-[0_8px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl">
      {/* Map top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-950/50 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
          <span className="text-xs font-semibold tracking-wide text-slate-100">
            {floor.name} · Library Floor Plan
          </span>
          <span className="hidden text-xs text-slate-400 sm:inline">
            {interactiveRacks
              ? '· Select a rack to inspect · Drag to pan'
              : '· Walkable aisle routing · Drag to pan'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleZoomOut}
            title="Zoom Out"
            aria-label="Zoom out map"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-slate-900/80 text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-white cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[48px] text-center text-xs font-medium text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            title="Zoom In"
            aria-label="Zoom in map"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-slate-900/80 text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-white cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetMap}
            className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/40 hover:text-white cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Reset Map
          </button>
        </div>
      </div>

      {navigation && highlightedLabel && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-400/10 bg-slate-950/70 px-4 py-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
              Navigating to
            </p>
            <p className="truncate text-sm font-semibold text-white">
              {highlightedLabel}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="rounded-md border border-white/10 bg-slate-900 px-2 py-1 text-slate-300">
              {navigation.floor.name}
            </span>
            <span className="rounded-md border border-cyan-400/20 bg-cyan-500/10 px-2 py-1 text-cyan-200">
              Rack {navigation.rack.code}
            </span>
            {navigation.shelfId && (
              <span className="rounded-md border border-amber-400/20 bg-amber-500/10 px-2 py-1 text-amber-200">
                Shelf {navigation.shelfId}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Interactive SVG viewport */}
      <div
        className={`floor-map-viewport relative h-[440px] w-full touch-none overflow-hidden bg-[#08111f] select-none sm:h-[520px] lg:h-[min(68vh,680px)] ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950/80 px-2.5 py-1 text-[11px] text-slate-400 backdrop-blur-md">
          <Move className="h-3 w-3 text-cyan-400" />
          <span>
            Drag to pan · Map route starts at{' '}
            {floor.id === 'ground' ? 'Library Entrance' : `${floor.name} Stairs & Lift`}
          </span>
        </div>

        <svg
          viewBox="0 0 920 560"
          className="floor-map-svg h-full w-full"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: dragging ? 'none' : 'transform 160ms ease-out',
          }}
        >
          <defs>
            <pattern
              id="dark-floor-grid"
              width="20"
              height="20"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 20 0 L 0 0 0 20"
                fill="none"
                stroke="rgba(148, 163, 184, 0.08)"
                strokeWidth="0.7"
              />
            </pattern>
            <filter id="cyan-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer floor blueprint boundary */}
          <rect
            className="floor-base"
            x="20"
            y="20"
            width="880"
            height="520"
            rx="4"
            fill="#0b1626"
            stroke="rgba(148, 163, 184, 0.38)"
            strokeWidth="3"
          />
          <rect
            x="24"
            y="24"
            width="872"
            height="512"
            fill="url(#dark-floor-grid)"
            pointerEvents="none"
          />
          <path
            className="floor-boundary"
            d="M20 20 H900 V540 H168 M42 540 H20 V20"
            fill="none"
            stroke="#94a3b8"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path
            d="M42 540 H168"
            fill="none"
            stroke="#34d399"
            strokeWidth="3"
            strokeDasharray="5 5"
          />

          {/* Walkable Corridors & Aisles */}
          {floor.corridors.map((c, idx) => (
            <g key={`corridor-${idx}`}>
              <rect
                className="floor-corridor"
                x={c.x}
                y={c.y}
                width={c.w}
                height={c.h}
                rx="3"
                fill="rgba(30, 58, 76, 0.24)"
                stroke="rgba(56, 189, 248, 0.14)"
                strokeWidth="1"
              />
              {c.label && c.w > 200 && (
                <text
                  className="floor-corridor-label"
                  x={c.x + c.w / 2}
                  y={c.y + c.h / 2 + 4}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="rgba(148, 163, 184, 0.75)"
                  letterSpacing="0.12em"
                >
                  {c.label.toUpperCase()}
                </text>
              )}
            </g>
          ))}

          {floor.id === 'ground' && (
            <g
              className="pointer-events-none floor-row-label"
              fill="rgba(148,163,184,0.72)"
              fontSize="9"
              fontWeight="700"
              letterSpacing="0.14em"
            >
              <text x="481" y="69" textAnchor="middle">
                NORTH ROW · R1–R4
              </text>
              <text
                x="849"
                y="304"
                textAnchor="middle"
                transform="rotate(90 849 304)"
              >
                EAST ROW · R5–R8
              </text>
            </g>
          )}

          {navigation && (
            <g className="pointer-events-none">
              <polyline
                points={polylinePoints}
                fill="none"
                stroke={isUnavailable ? 'rgba(245,158,11,0.28)' : 'rgba(34,211,238,0.26)'}
                strokeWidth="10"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#cyan-glow)"
              />
              <polyline
                points={polylinePoints}
                fill="none"
                stroke={isUnavailable ? '#fbbf24' : '#22d3ee'}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="2 8"
                className="navigation-route"
              />
            </g>
          )}

          {/* Subtle Walkable Graph Mesh (Edges + Junction Nodes) */}
          {showGraphOverlay && floor.graph && (
            <g className="pointer-events-none" opacity="0.45">
              {floor.graph.edges.map(([fromId, toId], idx) => {
                const a = floor.graph.nodes[fromId];
                const b = floor.graph.nodes[toId];
                if (!a || !b) return null;
                return (
                  <line
                    key={`edge-${idx}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="rgba(100, 116, 139, 0.35)"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                  />
                );
              })}
              {Object.values(floor.graph.nodes).map((n) => (
                <circle
                  key={n.id}
                  cx={n.x}
                  cy={n.y}
                  r="2.5"
                  fill="rgba(148, 163, 184, 0.45)"
                />
              ))}
            </g>
          )}

          {/* Architectural rooms and service areas */}
          {floor.zones.map((zone) => {
            let fill = 'rgba(15, 23, 42, 0.55)';
            let stroke = 'rgba(148, 163, 184, 0.5)';
            let textFill = '#f8fafc';
            let subFill = '#94a3b8';

            if (zone.type === 'entrance') {
              fill = 'rgba(16, 185, 129, 0.14)';
              stroke = 'rgba(52, 211, 153, 0.55)';
              textFill = '#6ee7b7';
              subFill = '#a7f3d0';
            } else if (zone.type === 'desk') {
              fill = 'rgba(59, 130, 246, 0.15)';
              stroke = 'rgba(96, 165, 250, 0.45)';
              textFill = '#bfdbfe';
              subFill = '#93c5fd';
            } else if (zone.type === 'reading') {
              fill = 'rgba(139, 92, 246, 0.12)';
              stroke = 'rgba(167, 139, 250, 0.38)';
              textFill = '#ddd6fe';
              subFill = '#c4b5fd';
            } else if (zone.type === 'stairs') {
              fill = 'rgba(45, 212, 191, 0.12)';
              stroke = 'rgba(45, 212, 191, 0.42)';
              textFill = '#99f6e4';
              subFill = '#5eead4';
            }

            return (
              <g key={zone.id}>
                <rect
                  className={`floor-zone floor-zone-${zone.type}`}
                  x={zone.x}
                  y={zone.y}
                  width={zone.w}
                  height={zone.h}
                  rx="3"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={zone.type === 'reading' ? '2' : '1.5'}
                />
                <text
                  className={`floor-zone-label floor-zone-label-${zone.type}`}
                  x={zone.x + (zone.type === 'reading' ? 12 : zone.w / 2)}
                  y={zone.y + 20}
                  textAnchor={zone.type === 'reading' ? 'start' : 'middle'}
                  fontSize="11.5"
                  fontWeight="700"
                  fill={textFill}
                >
                  {zone.label}
                </text>
                {zone.sublabel && (
                  <text
                    className="floor-zone-sublabel"
                    x={zone.x + (zone.type === 'reading' ? 12 : zone.w / 2)}
                    y={zone.y + 35}
                    textAnchor={zone.type === 'reading' ? 'start' : 'middle'}
                    fontSize="10"
                    fontWeight="500"
                    fill={subFill}
                  >
                    {zone.sublabel}
                  </text>
                )}
                {zone.type === 'reading' && (
                  <g aria-hidden="true">
                    {[0.3, 0.7].map((xRatio) =>
                      [0.48, 0.76].map((yRatio) => {
                        const tableX = zone.x + zone.w * xRatio;
                        const tableY = zone.y + zone.h * yRatio;
                        return (
                          <g key={`${xRatio}-${yRatio}`}>
                            <circle
                              cx={tableX}
                              cy={tableY}
                              r="10"
                              fill="rgba(167,139,250,0.12)"
                              stroke="rgba(196,181,253,0.55)"
                              strokeWidth="1.2"
                            />
                            {[0, 90, 180, 270].map((rotation) => (
                              <rect
                                key={rotation}
                                x={tableX - 3}
                                y={tableY - 17}
                                width="6"
                                height="4"
                                rx="1"
                                fill="rgba(196,181,253,0.55)"
                                transform={`rotate(${rotation} ${tableX} ${tableY})`}
                              />
                            ))}
                          </g>
                        );
                      }),
                    )}
                  </g>
                )}
                {zone.type === 'desk' && (
                  <g aria-hidden="true">
                    <rect
                      x={zone.x + 10}
                      y={zone.y + 42}
                      width={zone.w - 20}
                      height="12"
                      rx="2"
                      fill="rgba(96,165,250,0.36)"
                      stroke="rgba(147,197,253,0.7)"
                    />
                    <line
                      x1={zone.x + 18}
                      y1={zone.y + 57}
                      x2={zone.x + zone.w - 18}
                      y2={zone.y + 57}
                      stroke="rgba(147,197,253,0.45)"
                      strokeWidth="2"
                    />
                  </g>
                )}
                {zone.type === 'stairs' && (
                  <g aria-hidden="true">
                    {[0, 1, 2, 3].map((step) => (
                      <line
                        key={step}
                        x1={zone.x + 12}
                        y1={zone.y + 41 + step * 5}
                        x2={zone.x + 48}
                        y2={zone.y + 41 + step * 5}
                        stroke="rgba(94,234,212,0.75)"
                        strokeWidth="1.5"
                      />
                    ))}
                    <rect
                      x={zone.x + 61}
                      y={zone.y + 38}
                      width="30"
                      height="26"
                      rx="2"
                      fill="rgba(45,212,191,0.12)"
                      stroke="rgba(94,234,212,0.72)"
                    />
                    <text
                      x={zone.x + 76}
                      y={zone.y + 54}
                      textAnchor="middle"
                      fontSize="7.5"
                      fontWeight="700"
                      fill={subFill}
                    >
                      LIFT
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Physical shelf structures */}
          {floor.racks.map((rack) => {
            const isSelected = rack.id === activeRackId;
            const rackStroke = isSelected
              ? isUnavailable
                ? '#f59e0b'
                : '#22d3ee'
              : 'rgba(148, 163, 184, 0.28)';
            const rackFill = isSelected
              ? isUnavailable
                ? 'rgba(245, 158, 11, 0.22)'
                : 'rgba(6, 182, 212, 0.22)'
              : 'rgba(51, 42, 34, 0.94)';
            const shelvesAlongWidth =
              rack.orientation === 'vertical' || !rack.orientation;
            const shelfLength = rack.w - 6;
            const shelfThickness = rack.h - 26;
            const shelfAreaHeight = rack.h - 10;

            return (
              <g
                key={rack.id}
                data-rack-node="true"
                onClick={
                  interactiveRacks ? () => onSelectRack?.(rack.id) : undefined
                }
                className={interactiveRacks ? 'cursor-pointer' : 'cursor-default'}
                filter={isSelected ? 'url(#cyan-glow)' : undefined}
                role={interactiveRacks ? 'button' : undefined}
                tabIndex={interactiveRacks ? 0 : undefined}
                aria-label={interactiveRacks ? `Select ${rack.label}` : undefined}
                onKeyDown={
                  interactiveRacks
                    ? (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onSelectRack?.(rack.id);
                        }
                      }
                    : undefined
                }
              >
                <rect
                  className={`floor-rack-frame${isSelected ? ' floor-rack-selected' : ''}`}
                  x={rack.x}
                  y={rack.y}
                  width={rack.w}
                  height={rack.h}
                  rx="3"
                  fill={rackFill}
                  stroke={rackStroke}
                  strokeWidth={isSelected ? '2.5' : '1.5'}
                />
                <rect
                  className="floor-rack-inset"
                  x={rack.x + 3}
                  y={rack.y + 3}
                  width={rack.w - 6}
                  height={rack.h - 6}
                  rx="2"
                  fill="none"
                  stroke="rgba(226,232,240,0.32)"
                  strokeWidth="0.8"
                />
                {shelvesAlongWidth ? (
                  <text
                    className="floor-rack-label"
                    x={rack.x + rack.w / 2}
                    y={rack.y - 5}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill={isSelected ? '#a5f3fc' : '#cbd5e1'}
                  >
                    {rack.code}
                  </text>
                ) : (
                  <text
                    className="floor-rack-label"
                    x={rack.x + rack.w / 2}
                    y={rack.y + 14}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={isSelected ? '#ffffff' : '#e2e8f0'}
                  >
                    {rack.code}
                  </text>
                )}
                {SHELF_LEVELS.map((shelf, idx) => {
                  const activeShelf =
                    isSelected && activeShelfId === shelf.id;
                  const shelfX = shelvesAlongWidth
                    ? rack.x + 3 + idx * (shelfLength / SHELF_LEVELS.length)
                    : rack.x + 6;
                  const shelfY = shelvesAlongWidth
                    ? rack.y + 5
                    : rack.y + 20 + idx * (shelfThickness / SHELF_LEVELS.length);
                  const shelfW = shelvesAlongWidth
                    ? shelfLength / SHELF_LEVELS.length
                    : rack.w - 12;
                  const shelfH = shelvesAlongWidth
                    ? shelfAreaHeight
                    : shelfThickness / SHELF_LEVELS.length;
                  return (
                    <g
                      key={shelf.id}
                      data-shelf-node="true"
                      onClick={
                        interactiveRacks
                          ? (event) => {
                              event.stopPropagation();
                              if (onSelectShelf) {
                                onSelectShelf(rack.id, shelf.code);
                              } else {
                                onSelectRack?.(rack.id);
                              }
                            }
                          : undefined
                      }
                      onKeyDown={
                        interactiveRacks
                          ? (event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.stopPropagation();
                                if (onSelectShelf) {
                                  onSelectShelf(rack.id, shelf.code);
                                } else {
                                  onSelectRack?.(rack.id);
                                }
                              }
                            }
                          : undefined
                      }
                      role={interactiveRacks ? 'button' : undefined}
                      tabIndex={interactiveRacks ? 0 : undefined}
                      aria-label={interactiveRacks ? `${rack.label}, ${shelf.code}` : undefined}
                    >
                      <rect
                        className={`floor-shelf-cell${activeShelf ? ' floor-shelf-selected' : ''}`}
                        x={shelfX}
                        y={shelfY}
                        width={shelfW}
                        height={shelfH}
                        fill={
                          activeShelf
                            ? 'rgba(251,191,36,0.96)'
                            : isSelected
                              ? 'rgba(34,211,238,0.22)'
                              : 'rgba(120,85,58,0.36)'
                        }
                        stroke={
                          activeShelf
                            ? '#f59e0b'
                            : isSelected
                              ? 'rgba(34,211,238,0.72)'
                              : 'rgba(203,213,225,0.44)'
                        }
                        strokeWidth="1"
                      />
                      <text
                        className={`floor-shelf-label${activeShelf ? ' floor-shelf-label-selected' : ''}`}
                        x={shelfX + shelfW / 2}
                        y={shelfY + shelfH / 2 + 3}
                        textAnchor="middle"
                        fontSize={shelvesAlongWidth ? '7.5' : '8'}
                        fontWeight="700"
                        fill={
                          activeShelf
                            ? '#0f172a'
                            : isSelected
                              ? '#ecfeff'
                              : '#e2e8f0'
                        }
                      >
                        {shelf.code}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Route start and glowing shelf destination */}
          {navigation && (
            <g className="pointer-events-none">
              <circle
                cx={navigation.points[0].x}
                cy={navigation.points[0].y}
                r="8"
                fill="#10b981"
                stroke="#060b18"
                strokeWidth="3"
              />
              <circle
                cx={navigation.points[navigation.points.length - 1].x}
                cy={navigation.points[navigation.points.length - 1].y}
                r="14"
                fill={isUnavailable ? '#f59e0b' : '#22d3ee'}
                fillOpacity="0.22"
                filter="url(#cyan-glow)"
              />
              <circle
                cx={navigation.points[navigation.points.length - 1].x}
                cy={navigation.points[navigation.points.length - 1].y}
                r="6.5"
                fill={isUnavailable ? '#fbbf24' : '#06b6d4'}
                stroke="#ffffff"
                strokeWidth="2"
              />
            </g>
          )}

          {/* Target book label badge above destination rack */}
          {highlightedLabel && navigation && (
            <g className="pointer-events-none">
              <rect
                x={destinationLabelX}
                y={destinationLabelY}
                width="225"
                height="22"
                rx="4"
                fill="#020617"
                stroke={isUnavailable ? '#f59e0b' : '#22d3ee'}
                strokeWidth="1"
              />
              <text
                x={destinationLabelX + 112}
                y={destinationLabelY + 14}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="#f8fafc"
              >
                {highlightedLabel.length > 32
                  ? `${highlightedLabel.slice(0, 30)}…`
                  : highlightedLabel}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
