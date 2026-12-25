// Time until a castle's army power falls to the user's own army. No React imports, so it can be unit-tested with node --test.

import { strengthForPower } from './army-power.ts';
import type { Trend } from './strength-trend.ts';

const MICROS_PER_HOUR = 60 * 60_000_000;

export type ArmyEtaInput = {
  // Castles held by the castle's owner. Sets the full-strength army power.
  castles: number;
  // The castle's current strength as a fraction.
  strength: number;
  trend: Trend;
  // The user's army power to compare against.
  armyPower: number;
};

/**
 * Microseconds until the castle's army power falls to `armyPower`, or null when it will not get there.
 * That covers castles that are not falling, castles already at or below that power, and powers outside the estimate.
 */
export function microsUntilArmyPower({ castles, strength, trend, armyPower }: ArmyEtaInput): number | null {
  if (trend.direction !== 'falling' || trend.ratePerHour === null) return null;
  const target = strengthForPower(castles, armyPower);
  if (target === null || target >= strength) return null;
  return Math.round(((strength - target) / -trend.ratePerHour) * MICROS_PER_HOUR);
}
