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
  // The part of the castle's Voronoi cell within its influence radius.
  claimed: MultiPolygon;
  // The rest of the cell, beyond the radius.
  unclaimed: MultiPolygon;
};

/**
 * Each castle's region is its Voronoi cell, split by a circle of its influence
 * radius. Castles without a radius claim their whole cell.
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
      regions.set(site.id, { claimed: [cellPoly], unclaimed: [] });
      return;
    }
    const circle: Polygon = [snapRing(circlePolygon(site.x, site.y, site.radius)[0])];
    regions.set(site.id, {
      claimed: polygonClipping.intersection(cellPoly, circle),
      unclaimed: polygonClipping.difference(cellPoly, circle),
    });
  });

  return regions;
}

/** Merging same-owner regions removes internal seams, leaving only outer borders. */
export function unionRegions(regions: MultiPolygon[]): MultiPolygon {
  if (regions.length === 0) return [];
  const [first, ...rest] = regions;
  return rest.length > 0 ? polygonClipping.union(first, ...rest) : first;
}
