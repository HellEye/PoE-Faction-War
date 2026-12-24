// Pure strength trend maths. No imports, so it can be unit-tested with node --test.

const MICROS_PER_MINUTE = 60_000_000;
const MICROS_PER_HOUR = 60 * MICROS_PER_MINUTE;

export type StrengthPoint = { atMicros: number; strength: number };

export type TrendOptions = {
  lookbackMicros: number;
  // Each point's weight halves for every half-life it is older than now.
  halfLifeMicros: number;
  // Rates slower than this (fraction per hour) count as steady.
  steadyPerHour: number;
  // Threshold spacing in percentage points, e.g. 10 for 60%, 50%, 40%...
  thresholdStepPercent: number;
  // How far from the start of the lookback a sample may be and still count as "one hour ago".
  anchorToleranceMicros: number;
  // Minimum time the history must span before a rate is reported.
  minSpanMicros: number;
};

export type TrendDirection = 'falling' | 'rising' | 'steady' | 'unknown';

export type Trend = {
  // Change in strength (fraction) over the lookback window, or null if no sample exists that far back.
  deltaLookback: number | null;
  // Recency-weighted rate of change (fraction per hour), or null if there is not enough history.
  ratePerHour: number | null;
  direction: TrendDirection;
  // The next threshold in the direction of travel, as a percentage, or null if none applies.
  targetPercent: number | null;
  // Estimated time until the target is reached, or null.
  etaMicros: number | null;
};

export type TrendInput = {
  // Historical samples. Any order is accepted.
  points: readonly StrengthPoint[];
  // The current strength as a fraction.
  current: number;
  nowMicros: number;
  // Samples before a capture describe the previous owner, so they are ignored.
  capturedAtMicros?: number;
};

const UNKNOWN_TREND: Trend = {
  deltaLookback: null,
  ratePerHour: null,
  direction: 'unknown',
  targetPercent: null,
  etaMicros: null,
};

export const DEFAULT_TREND_OPTIONS: TrendOptions = {
  lookbackMicros: 60 * MICROS_PER_MINUTE,
  halfLifeMicros: 20 * MICROS_PER_MINUTE,
  steadyPerHour: 0.005,
  thresholdStepPercent: 10,
  anchorToleranceMicros: 10 * MICROS_PER_MINUTE,
  minSpanMicros: 20 * MICROS_PER_MINUTE,
};

export function computeTrend(input: TrendInput, options: TrendOptions = DEFAULT_TREND_OPTIONS): Trend {
  const { current, nowMicros, capturedAtMicros } = input;
  const windowStart = Math.max(nowMicros - options.lookbackMicros, capturedAtMicros ?? -Infinity);
  const history = input.points
    .filter(p => p.atMicros >= windowStart && p.atMicros <= nowMicros && Number.isFinite(p.strength))
    .sort((a, b) => a.atMicros - b.atMicros);

  const deltaLookback = lookbackDelta(input, history, options);
  const earliest = history[0]?.atMicros;
  if (earliest === undefined || nowMicros - earliest < options.minSpanMicros) {
    return { ...UNKNOWN_TREND, deltaLookback };
  }

  // The current value is the newest point, so the fit always follows the latest reading.
  const slopePerMicro = weightedSlope([...history, { atMicros: nowMicros, strength: current }], nowMicros, options);
  if (slopePerMicro === null) return { ...UNKNOWN_TREND, deltaLookback };

  const ratePerHour = slopePerMicro * MICROS_PER_HOUR;
  const direction: TrendDirection =
    Math.abs(ratePerHour) < options.steadyPerHour ? 'steady' : ratePerHour < 0 ? 'falling' : 'rising';
  if (direction === 'steady') {
    return { deltaLookback, ratePerHour, direction, targetPercent: null, etaMicros: null };
  }

  const percent = roundPercent(current);
  const step = options.thresholdStepPercent;
  const slopePercentPerMicro = slopePerMicro * 100;
  if (direction === 'falling') {
    const target = Math.ceil(percent / step) * step - step;
    const valid = target >= 0;
    return {
      deltaLookback,
      ratePerHour,
      direction,
      targetPercent: valid ? target : null,
      etaMicros: valid ? Math.round((percent - target) / -slopePercentPerMicro) : null,
    };
  }
  const target = Math.floor(percent / step) * step + step;
  const valid = target <= 100;
  return {
    deltaLookback,
    ratePerHour,
    direction,
    targetPercent: valid ? target : null,
    etaMicros: valid ? Math.round((target - percent) / slopePercentPerMicro) : null,
  };
}

// Change since the sample closest to one lookback ago. Null if no sample is close enough,
// or if the castle was captured inside the window (its earlier value belongs to a different owner).
function lookbackDelta(input: TrendInput, history: readonly StrengthPoint[], options: TrendOptions): number | null {
  const target = input.nowMicros - options.lookbackMicros;
  if (input.capturedAtMicros !== undefined && target < input.capturedAtMicros) return null;
  let best: StrengthPoint | undefined;
  for (const point of history) {
    if (best === undefined || Math.abs(point.atMicros - target) < Math.abs(best.atMicros - target)) best = point;
  }
  if (best === undefined || Math.abs(best.atMicros - target) > options.anchorToleranceMicros) return null;
  return input.current - best.strength;
}

// Weighted least-squares slope (fraction per microsecond). Newer points weigh more.
function weightedSlope(points: readonly StrengthPoint[], nowMicros: number, options: TrendOptions): number | null {
  let totalWeight = 0;
  let meanTime = 0;
  let meanStrength = 0;
  const weights = points.map(p => {
    const weight = Math.pow(2, -(nowMicros - p.atMicros) / options.halfLifeMicros);
    totalWeight += weight;
    meanTime += weight * p.atMicros;
    meanStrength += weight * p.strength;
    return weight;
  });
  meanTime /= totalWeight;
  meanStrength /= totalWeight;

  let covariance = 0;
  let varianceTime = 0;
  points.forEach((p, i) => {
    const dt = p.atMicros - meanTime;
    covariance += weights[i] * dt * (p.strength - meanStrength);
    varianceTime += weights[i] * dt * dt;
  });
  if (varianceTime === 0) return null;
  return covariance / varianceTime;
}

// Rounds to two decimal places of a percent, so 0.6 does not come out as 60.00000001.
function roundPercent(fraction: number): number {
  return Math.round(fraction * 1e6) / 1e4;
}

export function formatDuration(micros: number): string {
  const minutes = Math.max(1, Math.round(micros / MICROS_PER_MINUTE));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours < 48) return remainder > 0 ? `${hours} h ${remainder} min` : `${hours} h`;
  return `${Math.round(hours / 24)} d`;
}
