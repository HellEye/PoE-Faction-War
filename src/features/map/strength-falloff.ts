// Expected hourly strength change from the unofficial formula. No imports, so it can be unit-tested with node --test.
// Rates are fractions per hour, matching Trend.ratePerHour.

export const FALLOFF_PER_HOUR = {
  // Gained by the castle itself each hour.
  self: 0.005,
  // Lost to each enemy castle beside it.
  perEnemy: 0.01,
  // Gained for each commander more than all adjacent enemy castles combined have.
  perCommanderAdvantage: 0.0005,
} as const;

export type FalloffNeighbour = { commanders: number };

export type FalloffBreakdown = {
  // Gained by the castle itself each hour.
  baseline: number;
  // Gained from commander advantage over all adjacent enemy castles combined.
  commanders: number;
  // Lost to enemy castles beside it (negative).
  sieges: number;
  total: number;
};

export function expectedHourlyBreakdown(commanders: number, enemies: readonly FalloffNeighbour[]): FalloffBreakdown {
  const enemyCommanders = enemies.reduce((sum, enemy) => sum + enemy.commanders, 0);
  const commanderRate =
    enemies.length > 0 ? FALLOFF_PER_HOUR.perCommanderAdvantage * Math.max(0, commanders - enemyCommanders) : 0;
  const siegeRate = -FALLOFF_PER_HOUR.perEnemy * enemies.length;
  const baseline = FALLOFF_PER_HOUR.self;
  return { baseline, commanders: commanderRate, sieges: siegeRate, total: baseline + commanderRate + siegeRate };
}

export function expectedHourlyChange(commanders: number, enemies: readonly FalloffNeighbour[]): number {
  return expectedHourlyBreakdown(commanders, enemies).total;
}
