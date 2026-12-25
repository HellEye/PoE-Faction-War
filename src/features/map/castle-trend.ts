import type { CastleState } from '../../module_bindings/types';
import { STRENGTH_TREND } from './map-config';
import { computeTrend, DEFAULT_TREND_OPTIONS, type StrengthPoint, type Trend, type TrendOptions } from './strength-trend';

const MICROS_PER_MINUTE = 60_000_000;

export const TREND_OPTIONS: TrendOptions = {
  ...DEFAULT_TREND_OPTIONS,
  lookbackMicros: STRENGTH_TREND.lookbackMinutes * MICROS_PER_MINUTE,
  halfLifeMicros: STRENGTH_TREND.recencyHalfLifeMinutes * MICROS_PER_MINUTE,
  steadyPerHour: STRENGTH_TREND.steadyPercentPerHour / 100,
  thresholdStepPercent: STRENGTH_TREND.thresholdStepPercent,
};

export function castleTrend(state: CastleState, samples: readonly StrengthPoint[], nowMicros: number): Trend {
  return computeTrend(
    {
      points: samples,
      current: state.relativeStrength,
      nowMicros,
      capturedAtMicros: Number(state.capturedAt.microsSinceUnixEpoch),
    },
    TREND_OPTIONS
  );
}
