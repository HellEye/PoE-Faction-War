// Pure cadence and retention rules for castle strength samples. No SpacetimeDB imports.

const MICROS_PER_MINUTE = 60_000_000n;

export const STRENGTH_SAMPLE_INTERVAL_MICROS = 10n * MICROS_PER_MINUTE;
export const STRENGTH_RETENTION_MICROS = 120n * MICROS_PER_MINUTE;

export function shouldSampleStrength(lastSampledAtMicros: bigint | undefined, nowMicros: bigint): boolean {
  return lastSampledAtMicros === undefined || nowMicros - lastSampledAtMicros >= STRENGTH_SAMPLE_INTERVAL_MICROS;
}

export function isExpiredStrengthSample(sampledAtMicros: bigint, nowMicros: bigint): boolean {
  return nowMicros - sampledAtMicros > STRENGTH_RETENTION_MICROS;
}
