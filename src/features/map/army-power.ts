// Estimated army power from a table of full-strength power by castles held. No imports, so it can be unit-tested
// with node --test. Estimates come from unofficial community calculations. Observed readings override nearby estimates.

type Source = "observed" | "estimate";

type Point = {
  castles: number;
  power: number;
  source: Source;
};

export type PowerEstimate = {
  power: number;
  exact: boolean;
};

const est = (castles: number, power: number): Point => ({
  castles,
  power,
  source: "estimate",
});
const obs = (castles: number, power: number): Point => ({
  castles,
  power,
  source: "observed",
});
// Add real readings as { castles: 36, power: ..., source: 'observed' }
const POINTS: Point[] = [
  est(10, 8_285_714),
  est(20, 4_000_000),
  est(30, 1_000_000),
  est(40, 700_000),
  est(50, 400_000),
  est(60, 300_000),
  est(70, 200_000),
  est(80, 100_000),
  est(90, 55_000),
  est(100, 10_000),
  obs(38, 760_000),
  obs(37, 790_000),
  obs(36, 820_000),
  obs(35, 850_000),
  obs(34, 880_000),
  obs(33, 910_000),
  obs(29, 1_300_000),
];

// Estimates this close to a real reading are ignored.
const OVERRIDE_RADIUS = 3;

// Army power is scaled by castle strength: 10% at 0 and 100% at 1.
const MIN_POWER_FRACTION = 0.1;
const ROUND_TO = 1000;

function buildTable(points: Point[]): Point[] {
  const observed = points.filter((p) => p.source === "observed");

  return points
    .filter(
      (p) =>
        p.source === "observed" ||
        !observed.some(
          (o) => Math.abs(o.castles - p.castles) <= OVERRIDE_RADIUS,
        ),
    )
    .sort((a, b) => a.castles - b.castles);
}

const TABLE = buildTable(POINTS);

// Full-strength power for a faction holding `castles` castles. Returns null outside the range covered by data.
// Between points, power is interpolated geometrically, which matches the exponential shape of the data.
export function armyPower(castles: number): PowerEstimate | null {
  const i = TABLE.findIndex((p) => p.castles >= castles);
  if (i === -1) return null;

  const hi = TABLE[i];
  if (hi.castles === castles) {
    return { power: hi.power, exact: hi.source === "observed" };
  }
  if (i === 0) return null;

  const lo = TABLE[i - 1];
  const t = (castles - lo.castles) / (hi.castles - lo.castles);

  return { power: lo.power * (hi.power / lo.power) ** t, exact: false };
}

// Strength is a fraction in [0, 1]. Non-finite input is treated as 0.
export function strengthPowerFactor(strength: number): number {
  const clamped = Number.isFinite(strength)
    ? Math.min(1, Math.max(0, strength))
    : 0;
  return MIN_POWER_FRACTION + (1 - MIN_POWER_FRACTION) * clamped;
}

// Power for a castle at its current strength, rounded to the nearest 1000. Exact only when the table is exact
// and the castle is at full strength, since the strength scaling is itself an assumption.
export function estimateArmyPower(
  castles: number,
  strength: number,
): PowerEstimate | null {
  const base = armyPower(castles);
  if (!base) return null;
  const factor = strengthPowerFactor(strength);
  return {
    power: Math.round((base.power * factor) / ROUND_TO) * ROUND_TO,
    exact: base.exact && factor === 1,
  };
}

// Inverse of estimateArmyPower: the strength at which a faction holding `castles` castles has `power` army.
// Null when the table has no data for that castle count, or when the power is out of reach (above full strength,
// or below the floor at zero strength).
export function strengthForPower(
  castles: number,
  power: number,
): number | null {
  const base = armyPower(castles);
  if (!base) return null;
  const strength =
    (power / base.power - MIN_POWER_FRACTION) / (1 - MIN_POWER_FRACTION);
  return strength >= 0 && strength <= 1 ? strength : null;
}
