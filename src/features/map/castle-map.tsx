import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { select } from 'd3-selection';
import { zoom as d3Zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { Clock, Lock, TriangleAlert } from 'lucide-react';
import type { Bounds } from './geometry';
import type { ResolvedLandscapeFeature } from './landscape';

export type MapLayer = {
  key: string;
  color: string;
  unknown: boolean;
  path: string;
};

export type MapMarker = {
  id: number;
  name: string;
  x: number;
  y: number;
  color: string;
  icon?: string;
  contested: boolean;
  locked: boolean;
  stale: boolean;
  pending?: { color: string; progress: number };
};

type CastleMapProps = {
  bounds: Bounds;
  landscape: ResolvedLandscapeFeature[];
  layers: MapLayer[];
  markers: MapMarker[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
};

const MIN_SCALE_MULTIPLIER = 1;
const MAX_SCALE_MULTIPLIER = 8;
const MARKER_RADIUS = 6;
const FLAG_SIZE = 7;

export function CastleMap({ bounds, landscape, layers, markers, selectedId, onSelect }: CastleMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const groupRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const fitRef = useRef<ZoomTransform>(zoomIdentity);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svgElement = svgRef.current;
    if (!svgElement || size.width === 0 || size.height === 0) return;

    const mapWidth = bounds.maxX - bounds.minX;
    const mapHeight = bounds.maxY - bounds.minY;
    const fitScale = Math.min(size.width / mapWidth, size.height / mapHeight);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const fit = zoomIdentity
      .translate(size.width / 2, size.height / 2)
      .scale(fitScale)
      .translate(-centerX, -centerY);
    fitRef.current = fit;

    const zoom = d3Zoom<SVGSVGElement, unknown>()
      .scaleExtent([fitScale * MIN_SCALE_MULTIPLIER, fitScale * MAX_SCALE_MULTIPLIER])
      .extent([[0, 0], [size.width, size.height]])
      .translateExtent([
        [bounds.minX, bounds.minY],
        [bounds.maxX, bounds.maxY],
      ])
      .on('zoom', event => {
        groupRef.current?.setAttribute('transform', event.transform.toString());
      });

    const svg = select(svgElement).call(zoom);
    svg.call(zoom.transform, fit);
    zoomRef.current = zoom;

    return () => {
      svg.on('.zoom', null);
      zoomRef.current = null;
    };
  }, [bounds, size]);

  const resetView = useCallback(() => {
    if (!svgRef.current || !zoomRef.current) return;
    select(svgRef.current).call(zoomRef.current.transform, fitRef.current);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden rounded-lg border bg-muted/30"
    >
      <svg
        ref={svgRef}
        width={size.width}
        height={size.height}
        className="block cursor-grab touch-none select-none active:cursor-grabbing"
        onClick={event => {
          if (event.target === event.currentTarget) onSelect(null);
        }}
      >
        <g ref={groupRef}>
          {landscape.map(feature => (
            <LandscapeNode key={feature.key} feature={feature} />
          ))}

          {layers.map(layer => (
            <path
              key={layer.key}
              d={layer.path}
              fill={layer.color}
              fillOpacity={layer.unknown ? 0.08 : 0.3}
              stroke={layer.color}
              strokeWidth={2}
              strokeDasharray={layer.unknown ? '6 4' : undefined}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          ))}

          {markers.map(marker => (
            <CastleMarker
              key={marker.id}
              marker={marker}
              selected={marker.id === selectedId}
              onSelect={onSelect}
            />
          ))}
        </g>
      </svg>

      <button
        type="button"
        onClick={resetView}
        className="absolute right-3 top-3 rounded-md border bg-background/90 px-3 py-1 text-sm shadow-sm hover:bg-background"
      >
        Reset view
      </button>
    </div>
  );
}

function LandscapeNode({ feature }: { feature: ResolvedLandscapeFeature }) {
  let shape: ReactNode;
  if (feature.kind === 'rect') {
    shape = (
      <rect
        x={feature.x}
        y={feature.y}
        width={feature.width}
        height={feature.height}
        fill={feature.color}
        fillOpacity={0.25}
        stroke={feature.color}
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
    );
  } else if (feature.kind === 'polygon') {
    shape = (
      <polygon
        points={feature.points.map(p => `${p.x},${p.y}`).join(' ')}
        fill={feature.color}
        fillOpacity={0.2}
        stroke={feature.color}
        strokeWidth={1.5}
        strokeDasharray="6 4"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    );
  } else {
    const Icon = feature.icon;
    shape = (
      <Icon
        x={feature.x - feature.size / 2}
        y={feature.y - feature.size / 2}
        width={feature.size}
        height={feature.size}
        stroke={feature.color}
      />
    );
  }

  return (
    <g pointerEvents="none">
      {shape}
      {feature.label && (
        <text
          x={feature.labelAt.x}
          y={feature.labelAt.y}
          textAnchor="middle"
          fontSize={10}
          fill={feature.color}
          stroke="var(--background)"
          strokeWidth={2.5}
          paintOrder="stroke"
        >
          {feature.label}
        </text>
      )}
    </g>
  );
}

type CastleMarkerProps = {
  marker: MapMarker;
  selected: boolean;
  onSelect: (id: number) => void;
};

function CastleMarker({ marker, selected, onSelect }: CastleMarkerProps) {
  const { x, y } = marker;
  const pendingCircumference = 2 * Math.PI * (MARKER_RADIUS + 3);
  const flags: { key: string; node: ReactNode }[] = [];
  if (marker.contested) {
    flags.push({
      key: 'contested',
      node: <TriangleAlert width={FLAG_SIZE} height={FLAG_SIZE} stroke="#f59e0b" />,
    });
  }
  if (marker.locked) {
    flags.push({
      key: 'locked',
      node: <Lock width={FLAG_SIZE} height={FLAG_SIZE} stroke="#94a3b8" />,
    });
  }
  if (marker.stale) {
    flags.push({
      key: 'stale',
      node: <Clock width={FLAG_SIZE} height={FLAG_SIZE} stroke="#ef4444" />,
    });
  }

  return (
    <g
      className="cursor-pointer"
      onClick={event => {
        event.stopPropagation();
        onSelect(marker.id);
      }}
    >
      <circle cx={x} cy={y} r={MARKER_RADIUS + 6} fill="transparent" />
      {selected && (
        <circle cx={x} cy={y} r={MARKER_RADIUS + 4} fill="none" stroke="#ffffff" strokeWidth={2} />
      )}
      {marker.pending && (
        <circle
          cx={x}
          cy={y}
          r={MARKER_RADIUS + 3}
          fill="none"
          stroke={marker.pending.color}
          strokeWidth={2}
          strokeDasharray={`${Math.max(0, Math.min(1, marker.pending.progress)) * pendingCircumference} ${pendingCircumference}`}
          transform={`rotate(-90 ${x} ${y})`}
        />
      )}
      {marker.icon ? (
        <image
          href={marker.icon}
          x={x - MARKER_RADIUS}
          y={y - MARKER_RADIUS}
          width={MARKER_RADIUS * 2}
          height={MARKER_RADIUS * 2}
        />
      ) : (
        <circle cx={x} cy={y} r={MARKER_RADIUS} fill={marker.color} stroke="#ffffff" strokeWidth={1.5} />
      )}
      {flags.map((flag, index) => (
        <svg
          key={flag.key}
          x={x + MARKER_RADIUS + 3 + index * (FLAG_SIZE + 2)}
          y={y - MARKER_RADIUS - FLAG_SIZE - 2}
          width={FLAG_SIZE}
          height={FLAG_SIZE}
          overflow="visible"
        >
          {flag.node}
        </svg>
      ))}
      <text
        x={x}
        y={y + MARKER_RADIUS + 10}
        textAnchor="middle"
        fontSize={8}
        fill="currentColor"
        stroke="var(--background)"
        strokeWidth={2.5}
        paintOrder="stroke"
        pointerEvents="none"
      >
        {marker.name}
      </text>
    </g>
  );
}
