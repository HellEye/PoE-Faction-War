import { Delaunay } from 'd3-delaunay';
import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping';

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

export type MapSite = {
  id: number;
  x: number;
  y: number;
  radius?: number;
};

const CIRCLE_SEGMENTS = 48;

function circlePolygon(cx: number, cy: number, r: number): Polygon {
  const ring: [number, number][] = [];
  for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
    const angle = (2 * Math.PI * i) / CIRCLE_SEGMENTS;
    ring.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)]);
  }
  ring.push(ring[0]);
  return [ring];
}

// polygon-clipping fails on near-coincident vertices, which floating-point Voronoi
// and circle vertices produce. Snapping to a fine grid and dropping repeats avoids them.
const SNAP = 1e3;

function snapRing(ring: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [x, y] of ring) {
    const p: [number, number] = [Math.round(x * SNAP) / SNAP, Math.round(y * SNAP) / SNAP];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) out.pop();
  }
  out.push(out[0]);
  return out;
}

export type InfluenceRegion = {
  // The castle's Voronoi cell.
  cell: MultiPolygon;
  // The circle of the castle's influence radius. Equals the cell when there is no radius.
  disc: MultiPolygon;
};

/**
 * Each castle's region is its Voronoi cell, paired with its influence disc. Castles
 * without a radius claim their whole cell.
 */
export function computeInfluenceRegions(
  sites: MapSite[],
  bounds: Bounds
): Map<number, InfluenceRegion> {
  const regions = new Map<number, InfluenceRegion>();
  if (sites.length === 0) return regions;

  const points = sites.map(s => [s.x, s.y] as [number, number]);
  const voronoi = Delaunay.from(points).voronoi([
    bounds.minX,
    bounds.minY,
    bounds.maxX,
    bounds.maxY,
  ]);

  sites.forEach((site, i) => {
    const cell = voronoi.cellPolygon(i);
    if (!cell) return;
    const cellPoly: Polygon = [snapRing(cell.map(([x, y]) => [x, y] as [number, number]))];
    if (site.radius === undefined || site.radius <= 0) {
      regions.set(site.id, { cell: [cellPoly], disc: [cellPoly] });
      return;
    }
    const circle: Polygon = [snapRing(circlePolygon(site.x, site.y, site.radius)[0])];
    regions.set(site.id, { cell: [cellPoly], disc: [circle] });
  });

  return regions;
}

/**
 * Territory claimed by a set of castles: the cells intersected with the discs. Clipping
 * the unioned cells, rather than each cell separately, keeps shared edges between
 * same-owner castles interior, so they leave no outline.
 */
export function claimedTerritory(cells: MultiPolygon[], discs: MultiPolygon[]): MultiPolygon {
  if (cells.length === 0) return [];
  const cellUnion = unionRegions(cells);
  const discUnion = unionRegions(discs);
  return cleanRegion(polygonClipping.intersection(cellUnion, discUnion));
}

/** Gray area: every cell outside every influence disc. */
export function unclaimedTerritory(cells: MultiPolygon[], discs: MultiPolygon[]): MultiPolygon {
  if (cells.length === 0) return [];
  return cleanRegion(polygonClipping.difference(unionRegions(cells), unionRegions(discs)));
}

/** Merging same-owner regions removes internal seams, leaving only outer borders. */
export function unionRegions(regions: MultiPolygon[]): MultiPolygon {
  if (regions.length === 0) return [];
  const [first, ...rest] = regions;
  const merged = rest.length > 0 ? polygonClipping.union(first, ...rest) : first;
  return cleanRegion(merged);
}

function cleanRegion(region: MultiPolygon): MultiPolygon {
  return region.map(polygon => polygon.map(removeSpikes)).filter(polygon => polygon[0].length >= 4);
}

type Ring = Polygon[number];

/**
 * Removes zero-width slits from a ring. Where the outline doubles back along itself, the
 * tip has no area, but a stroke would still draw a visible line inside the territory.
 */
function removeSpikes(ring: Ring): Ring {
  const points = ring.slice(0, -1);
  let changed = true;
  while (changed && points.length >= 3) {
    changed = false;
    for (let i = 0; i < points.length; i++) {
      const a = points[(i - 1 + points.length) % points.length];
      const b = points[i];
      const c = points[(i + 1) % points.length];
      const ux = a[0] - b[0], uy = a[1] - b[1];
      const vx = c[0] - b[0], vy = c[1] - b[1];
      const cross = ux * vy - uy * vx;
      const dot = ux * vx + uy * vy;
      const scale = Math.hypot(ux, uy) * Math.hypot(vx, vy);
      if (scale === 0 || (Math.abs(cross) <= 1e-9 * scale && dot > 0)) {
        points.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return [...points, points[0]];
}
