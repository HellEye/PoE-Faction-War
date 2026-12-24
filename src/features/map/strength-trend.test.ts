import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTrend, DEFAULT_TREND_OPTIONS, formatDuration, type StrengthPoint } from './strength-trend.ts';

const MIN = 60_000_000;
const NOW = 10_000 * 60 * MIN;

// Samples every 10 minutes for the last `minutes` minutes, following `strengthAt(minutesAgo)`.
function samples(minutes: number, strengthAt: (minutesAgo: number) => number): StrengthPoint[] {
  const points: StrengthPoint[] = [];
  for (let ago = minutes; ago >= 10; ago -= 10) {
    points.push({ atMicros: NOW - ago * MIN, strength: strengthAt(ago) });
  }
  return points;
}

test('falling castle reports the hour delta and a rate', () => {
  // Loses 1 percentage point every 10 minutes, so 6 points per hour.
  const points = samples(60, ago => 0.7 + (ago / 60) * 0.06);
  const trend = computeTrend({ points, current: 0.7, nowMicros: NOW });
  assert.equal(trend.direction, 'falling');
  assert.ok(Math.abs(trend.deltaLookback! - -0.06) < 1e-9);
  assert.ok(Math.abs(trend.ratePerHour! - -0.06) < 1e-6);
});

test('falling from 65% targets 60% and estimates the time to get there', () => {
  // Losing 6 points an hour from 65%, so 60% is 5 points away: 50 minutes.
  const points = samples(60, ago => 0.65 + (ago / 60) * 0.06);
  const trend = computeTrend({ points, current: 0.65, nowMicros: NOW });
  assert.equal(trend.targetPercent, 60);
  assert.ok(Math.abs(trend.etaMicros! - 50 * MIN) < 0.01 * MIN);
});

test('a castle exactly on a threshold targets the next one below', () => {
  const points = samples(60, ago => 0.6 + (ago / 60) * 0.02);
  const trend = computeTrend({ points, current: 0.6, nowMicros: NOW });
  assert.equal(trend.direction, 'falling');
  assert.equal(trend.targetPercent, 50);
});

test('rising castle targets the next threshold above', () => {
  const points = samples(60, ago => 0.65 - (ago / 60) * 0.02);
  const trend = computeTrend({ points, current: 0.65, nowMicros: NOW });
  assert.equal(trend.direction, 'rising');
  assert.equal(trend.targetPercent, 70);
  assert.ok(trend.etaMicros! > 0);
});

test('recent values outweigh older ones', () => {
  // Fell hard an hour ago, then held flat for the last 20 minutes.
  const points = samples(60, ago => (ago > 20 ? 0.9 - ((60 - ago) / 40) * 0.2 : 0.7));
  const recent = computeTrend({ points, current: 0.7, nowMicros: NOW });
  const unweighted = computeTrend(
    { points, current: 0.7, nowMicros: NOW },
    { ...DEFAULT_TREND_OPTIONS, halfLifeMicros: 1e15 }
  );
  assert.ok(Math.abs(recent.ratePerHour!) < Math.abs(unweighted.ratePerHour!));
});

test('samples from before a capture are ignored', () => {
  // 90% under the previous owner, then flat at 50% since the capture 30 minutes ago.
  const points = samples(60, ago => (ago > 30 ? 0.9 : 0.5));
  const capturedAt = NOW - 30 * MIN;
  const trend = computeTrend({ points, current: 0.5, nowMicros: NOW, capturedAtMicros: capturedAt });
  assert.equal(trend.deltaLookback, null);
  assert.equal(trend.direction, 'steady');
  assert.ok(Math.abs(trend.ratePerHour!) < 1e-9);
});

test('a single reading gives no trend', () => {
  const trend = computeTrend({ points: [], current: 0.5, nowMicros: NOW });
  assert.equal(trend.direction, 'unknown');
  assert.equal(trend.ratePerHour, null);
  assert.equal(trend.deltaLookback, null);
});

test('a flat castle is steady with no ETA', () => {
  const trend = computeTrend({ points: samples(60, () => 0.8), current: 0.8, nowMicros: NOW });
  assert.equal(trend.direction, 'steady');
  assert.equal(trend.etaMicros, null);
  assert.equal(trend.targetPercent, null);
});

test('no target is reported past the ends of the scale', () => {
  const falling = computeTrend({ points: samples(60, ago => 0.05 + (ago / 60) * 0.02), current: 0.05, nowMicros: NOW });
  assert.equal(falling.direction, 'falling');
  assert.equal(falling.targetPercent, 0);
  const atBottom = computeTrend({ points: samples(60, ago => (ago / 60) * 0.02), current: 0, nowMicros: NOW });
  assert.equal(atBottom.direction, 'falling');
  assert.equal(atBottom.targetPercent, null);
  assert.equal(atBottom.etaMicros, null);
});

test('formatDuration', () => {
  assert.equal(formatDuration(0), '1 min');
  assert.equal(formatDuration(42 * MIN), '42 min');
  assert.equal(formatDuration(65 * MIN), '1 h 5 min');
  assert.equal(formatDuration(120 * MIN), '2 h');
  assert.equal(formatDuration(72 * 60 * MIN), '3 d');
});
