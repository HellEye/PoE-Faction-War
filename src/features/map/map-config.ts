// Tunable map presentation. Castles are keyed by their API index.

// Influence radius in API block units (one block is BLOCK_SCALE map units).
// Each castle's Voronoi cell is clipped to this radius; the rest of the cell is gray.
export const DEFAULT_INFLUENCE_RADIUS_BLOCKS = 3;

export const INFLUENCE_RADIUS_BLOCKS: Partial<Record<number, number>> = {};

export function influenceRadiusBlocks(index: number): number {
  return INFLUENCE_RADIUS_BLOCKS[index] ?? DEFAULT_INFLUENCE_RADIUS_BLOCKS;
}

export const UNCLAIMED_COLOR = "#475569";

export type DashStyle = { dash: number; gap: number };

export type LineStyle = {
  // A CSS color, or 'owner' to use the owning faction's color.
  color: string;
  // Screen pixels.
  width: number;
  alpha: number;
  // Screen pixels. Null draws a solid line.
  dash: DashStyle | null;
};

// Adjacent castles are connected. A pair is "same faction" only when both castles
// have a known owner and it is the same faction. Everything else uses the different style.
export const CONNECTION_STYLES: {
  sameFaction: LineStyle;
  differentFaction: LineStyle;
} = {
  sameFaction: { color: "owner", width: 2, alpha: 0.7, dash: null },
  differentFaction: {
    color: "#e2e8f0",
    width: 1.5,
    alpha: 0.6,
    dash: { dash: 6, gap: 4 },
  },
};
