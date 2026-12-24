import type { Graphics, StrokeStyle } from 'pixi.js';
import type { MultiPolygon } from 'polygon-clipping';

type Ring = [number, number][];

import type { DashStyle } from '../map-config';

function flat(ring: Ring): number[] {
  const out: number[] = [];
  for (const [x, y] of ring) out.push(x, y);
  return out;
}

/** Fills every polygon in the shape, cutting out its holes. */
export function fillRegion(g: Graphics, shape: MultiPolygon, color: number, alpha: number) {
  for (const polygon of shape) {
    const [exterior, ...holes] = polygon;
    if (!exterior) continue;
    g.poly(flat(exterior)).fill({ color, alpha });
    for (const hole of holes) {
      g.poly(flat(hole)).cut();
    }
  }
}

/** Strokes every ring (exterior and holes) of the shape with a solid line. */
export function strokeRegion(g: Graphics, shape: MultiPolygon, style: StrokeStyle) {
  for (const polygon of shape) {
    for (const ring of polygon) {
      g.poly(flat(ring), true).stroke(style);
    }
  }
}

/** Strokes every ring of the shape as a dashed line, since Pixi has no native dashes. */
export function dashRegion(g: Graphics, shape: MultiPolygon, dash: DashStyle, style: StrokeStyle) {
  for (const polygon of shape) {
    for (const ring of polygon) {
      dashPolyline(g, ring, dash, true);
    }
  }
  g.stroke(style);
}

/**
 * Adds dash segments along a polyline to the current path; call `stroke` afterwards.
 * A closed ring also draws the edge back to its first point.
 */
export function dashPolyline(g: Graphics, ring: Ring, { dash, gap }: DashStyle, closed: boolean) {
  if (ring.length < 2) return;
  const last = ring[ring.length - 1];
  const isClosed = last[0] === ring[0][0] && last[1] === ring[0][1];
  const points = closed && !isClosed ? [...ring, ring[0]] : ring;
  let drawing = true;
  let remaining = dash;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const length = Math.hypot(bx - ax, by - ay);
    let pos = 0;
    while (pos < length) {
      const step = Math.min(remaining, length - pos);
      if (drawing) {
        const t0 = pos / length;
        const t1 = (pos + step) / length;
        g.moveTo(ax + (bx - ax) * t0, ay + (by - ay) * t0);
        g.lineTo(ax + (bx - ax) * t1, ay + (by - ay) * t1);
      }
      pos += step;
      remaining -= step;
      if (remaining <= 0) {
        drawing = !drawing;
        remaining = drawing ? dash : gap;
      }
    }
  }
}
