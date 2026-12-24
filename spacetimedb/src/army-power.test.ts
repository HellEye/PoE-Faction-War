import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateArmyPowerMillions, REFERENCE_TERRITORY, territoryMultiplier } from './army-power.ts';
import { isExpiredStrengthSample, shouldSampleStrength } from './strength.ts';

const MINUTE = 60_000_000n;

test('samples on first sync and then every 10 minutes', () => {
  assert.equal(shouldSampleStrength(undefined, 5n * MINUTE), true);
  assert.equal(shouldSampleStrength(0n, 9n * MINUTE), false);
  assert.equal(shouldSampleStrength(0n, 10n * MINUTE), true);
});

test('expires samples older than two hours', () => {
  assert.equal(isExpiredStrengthSample(0n, 120n * MINUTE), false);
  assert.equal(isExpiredStrengthSample(0n, 121n * MINUTE), true);
});

test('territory multiplier is 1 at the reference and grows as territory shrinks', () => {
  assert.equal(territoryMultiplier(REFERENCE_TERRITORY), 1);
  assert.ok(territoryMultiplier(10) > territoryMultiplier(20));
  assert.ok(territoryMultiplier(60) < 1);
  assert.ok(Number.isFinite(territoryMultiplier(0)));
});

test('army power scales with base power, strength and territory', () => {
  const full = estimateArmyPowerMillions({ basePowerMillions: 10, relativeStrength: 1, territoryCount: REFERENCE_TERRITORY });
  assert.equal(full, 10);
  const half = estimateArmyPowerMillions({ basePowerMillions: 10, relativeStrength: 0.5, territoryCount: REFERENCE_TERRITORY });
  assert.equal(half, 5);
});
