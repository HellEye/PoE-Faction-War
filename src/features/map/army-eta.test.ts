import test from 'node:test';
import assert from 'node:assert/strict';
import { microsUntilArmyPower } from './army-eta.ts';
import { armyPower, estimateArmyPower, strengthForPower } from './army-power.ts';
import type { Trend } from './strength-trend.ts';

const HOUR = 3_600_000_000;

function falling(ratePerHour: number): Trend {
  return { deltaLookback: null, ratePerHour, direction: 'falling', targetPercent: null, etaMicros: null };
}

test('strengthForPower inverts estimateArmyPower', () => {
  for (const strength of [0, 0.25, 0.5, 0.9, 1]) {
    const power = estimateArmyPower(30, strength)!.power;
    const back = strengthForPower(30, power);
    assert.ok(back !== null && Math.abs(back - strength) < 0.001, `strength ${strength}`);
  }
});

test('strengthForPower is null when out of reach', () => {
  const base = armyPower(30)!.power;
  assert.equal(strengthForPower(30, base * 1.5), null);
  assert.equal(strengthForPower(30, base * 0.05), null);
  assert.equal(strengthForPower(5, 1_000_000), null);
});

test('time is the strength gap divided by the falling rate', () => {
  const base = armyPower(30)!.power;
  const armyPowerNow = base * (0.1 + 0.9 * 0.5);
  // From 60% to 50% strength at 5 points per hour takes two hours.
  const micros = microsUntilArmyPower({ castles: 30, strength: 0.6, trend: falling(-0.05), armyPower: armyPowerNow });
  assert.ok(micros !== null);
  assert.ok(Math.abs(micros - 2 * HOUR) < 1000);
});

test('null when the castle is not falling', () => {
  const base = armyPower(30)!.power;
  const target = base * 0.5;
  const steady: Trend = { deltaLookback: null, ratePerHour: 0, direction: 'steady', targetPercent: null, etaMicros: null };
  const rising: Trend = { ...steady, ratePerHour: 0.05, direction: 'rising' };
  const unknown: Trend = { ...steady, ratePerHour: null, direction: 'unknown' };
  for (const trend of [steady, rising, unknown]) {
    assert.equal(microsUntilArmyPower({ castles: 30, strength: 0.6, trend, armyPower: target }), null);
  }
});

test('null when the castle is already at or below the army power', () => {
  const base = armyPower(30)!.power;
  const aboveNow = base * (0.1 + 0.9 * 0.8);
  assert.equal(microsUntilArmyPower({ castles: 30, strength: 0.5, trend: falling(-0.05), armyPower: aboveNow }), null);
});

test('null when the army power cannot be reached', () => {
  assert.equal(microsUntilArmyPower({ castles: 30, strength: 0.6, trend: falling(-0.05), armyPower: 1e12 }), null);
});
