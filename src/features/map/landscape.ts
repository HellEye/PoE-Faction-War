import {
  /* Crosshair,
  Flame,
  Ghost,
  Sparkles, */
  type LucideIcon,
} from "lucide-react";

// Landscape is drawn in the same units as castle x/y, relative to START_POINT.
// Placeholder values: tune once the castle layout and in-game distances are known.
export const START_POINT = { x: 500, y: 500 };

type Point = { x: number; y: number };

type FeatureBase = {
  key: string;
  label?: string;
  // Overrides the default label position (relative to START_POINT).
  labelAt?: Point;
};

export type LandscapeFeature =
  | (FeatureBase & {
      kind: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
    })
  | (FeatureBase & { kind: "polygon"; points: Point[]; color: string })
  | (FeatureBase & {
      kind: "icon";
      icon: LucideIcon;
      x: number;
      y: number;
      size: number;
      color: string;
    });

/* const FORTRESS = "#94a3b8";
const SEA = "#38bdf8";
const LEAGUE = "#a78bfa";
const START = "#e2e8f0"; */

export const LANDSCAPE_FEATURES: LandscapeFeature[] = [
  // Fortress, top-left: a central keep with four corner towers.
  /* { kind: 'rect', key: 'fortress-keep', label: 'Fortress', x: -190, y: -150, width: 130, height: 90, color: FORTRESS },
  { kind: 'rect', key: 'fortress-tower-nw', x: -205, y: -165, width: 30, height: 30, color: FORTRESS },
  { kind: 'rect', key: 'fortress-tower-ne', x: -45, y: -165, width: 30, height: 30, color: FORTRESS },
  { kind: 'rect', key: 'fortress-tower-sw', x: -205, y: -75, width: 30, height: 30, color: FORTRESS },
  { kind: 'rect', key: 'fortress-tower-se', x: -45, y: -75, width: 30, height: 30, color: FORTRESS },

  // Sea, bottom-right. Extends past the castle area so the coastline reads as an edge.
  {
    kind: 'polygon',
    key: 'sea',
    label: 'Sea',
    points: [
      { x: 150, y: 260 },
      { x: 300, y: 330 },
      { x: 420, y: 430 },
      { x: 600, y: 460 },
      { x: 600, y: 600 },
      { x: 150, y: 600 },
    ],
    color: SEA,
    labelAt: { x: 420, y: 530 },
  },

  // Starting point at the centre of the map.
  { kind: 'icon', key: 'start', label: 'Start', icon: Crosshair, x: 0, y: 0, size: 26, color: START },

  // League mechanic areas close to the start point. Labels are placeholders.
  { kind: 'icon', key: 'league-1', label: 'Mechanic 1', icon: Sparkles, x: 110, y: -30, size: 22, color: LEAGUE },
  { kind: 'icon', key: 'league-2', label: 'Mechanic 2', icon: Flame, x: 70, y: 100, size: 22, color: LEAGUE },
  { kind: 'icon', key: 'league-3', label: 'Mechanic 3', icon: Ghost, x: -70, y: 40, size: 22, color: LEAGUE }, */
];

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

/** Features with coordinates converted to absolute map units. */
export type ResolvedLandscapeFeature =
  | (Omit<
      Extract<LandscapeFeature, { kind: "rect" }>,
      "x" | "y" | "labelAt"
    > & { x: number; y: number; labelAt: Point })
  | (Omit<
      Extract<LandscapeFeature, { kind: "polygon" }>,
      "points" | "labelAt"
    > & { points: Point[]; labelAt: Point })
  | (Omit<
      Extract<LandscapeFeature, { kind: "icon" }>,
      "x" | "y" | "labelAt"
    > & { x: number; y: number; labelAt: Point });

function centroid(points: Point[]): Point {
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), {
    x: 0,
    y: 0,
  });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

export function resolveLandscape(
  features: LandscapeFeature[] = LANDSCAPE_FEATURES,
): ResolvedLandscapeFeature[] {
  return features.map((f) => {
    if (f.kind === "rect") {
      const x = START_POINT.x + f.x;
      const y = START_POINT.y + f.y;
      const labelAt = f.labelAt
        ? { x: START_POINT.x + f.labelAt.x, y: START_POINT.y + f.labelAt.y }
        : { x: x + f.width / 2, y: y + f.height / 2 };
      return { ...f, x, y, labelAt };
    }
    if (f.kind === "polygon") {
      const points = f.points.map((p) => ({
        x: START_POINT.x + p.x,
        y: START_POINT.y + p.y,
      }));
      const labelAt = f.labelAt
        ? { x: START_POINT.x + f.labelAt.x, y: START_POINT.y + f.labelAt.y }
        : centroid(points);
      return { ...f, points, labelAt };
    }
    const x = START_POINT.x + f.x;
    const y = START_POINT.y + f.y;
    const labelAt = f.labelAt
      ? { x: START_POINT.x + f.labelAt.x, y: START_POINT.y + f.labelAt.y }
      : { x, y: y + f.size / 2 + 10 };
    return { ...f, x, y, labelAt };
  });
}

/** Map-unit bounds covering every resolved feature. */
export function landscapeBounds(
  features: ResolvedLandscapeFeature[],
): Bounds | null {
  if (features.length === 0) return null;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const f of features) {
    if (f.kind === "rect") {
      xs.push(f.x, f.x + f.width);
      ys.push(f.y, f.y + f.height);
    } else if (f.kind === "polygon") {
      for (const p of f.points) {
        xs.push(p.x);
        ys.push(p.y);
      }
    } else {
      xs.push(f.x - f.size / 2, f.x + f.size / 2);
      ys.push(f.y - f.size / 2, f.y + f.size / 2);
    }
  }
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}
