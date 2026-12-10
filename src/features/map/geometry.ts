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

/**
 * Each castle's region is its Voronoi cell, optionally clipped to a circle of
 * its influence radius. Castles without a radius claim their whole cell.
 */
export function computeInfluenceRegions(
  sites: MapSite[],
  bounds: Bounds
): Map<number, MultiPolygon> {
  const regions = new Map<number, MultiPolygon>();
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
    const cellPoly: Polygon = [cell.map(([x, y]) => [x, y] as [number, number])];
    const region: MultiPolygon =
      site.radius !== undefined && site.radius > 0
        ? polygonClipping.intersection(cellPoly, circlePolygon(site.x, site.y, site.radius))
        : [cellPoly];
    regions.set(site.id, region);
  });

  return regions;
}

/** Merging same-owner regions removes internal seams, leaving only outer borders. */
export function unionRegions(regions: MultiPolygon[]): MultiPolygon {
  if (regions.length === 0) return [];
  const [first, ...rest] = regions;
  return rest.length > 0 ? polygonClipping.union(first, ...rest) : first;
}

export function multiPolygonToPath(shape: MultiPolygon): string {
  return shape
    .map(polygon =>
      polygon
        .map(ring => `M${ring.map(([x, y]) => `${x} ${y}`).join('L')}Z`)
        .join('')
    )
    .join('');
}
