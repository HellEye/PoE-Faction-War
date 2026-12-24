// Expected hourly strength change from the unofficial formula. No imports, so it can be unit-tested with node --test.
// Rates are fractions per hour, matching Trend.ratePerHour.

export const FALLOFF_PER_HOUR = {
  // Gained by the castle itself each hour.
  self: 0.005,
  // Lost to each enemy castle beside it.
  perEnemy: 0.01,
  // Gained for each commander more than an enemy castle has.
  perCommanderAdvantage: 0.0005,
} as const;

export type FalloffNeighbour = { commanders: number };

export function expectedHourlyChange(commanders: number, enemies: readonly FalloffNeighbour[]): number {
  let rate = FALLOFF_PER_HOUR.self;
  for (const enemy of enemies) {
    rate -= FALLOFF_PER_HOUR.perEnemy;
    rate += FALLOFF_PER_HOUR.perCommanderAdvantage * Math.max(0, commanders - enemy.commanders);
  }
  return rate;
}
