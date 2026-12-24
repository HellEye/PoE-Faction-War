import test from 'node:test';
import assert from 'node:assert/strict';
import { armyPower, estimateArmyPower, strengthPowerFactor } from './army-power.ts';

test('estimate points are returned as they are, but not exact', () => {
  assert.deepEqual(armyPower(10), { power: 8_285_714, exact: false });
  assert.deepEqual(armyPower(100), { power: 10_000, exact: false });
});

test('between points power is interpolated geometrically', () => {
  const mid = armyPower(15);
  assert.ok(mid);
  assert.equal(mid.exact, false);
  assert.ok(Math.abs(mid.power - Math.sqrt(8_285_714 * 4_000_000)) < 1);
});

test('power falls as more castles are held', () => {
  let previous = Infinity;
  for (let castles = 10; castles <= 100; castles++) {
    const { power } = armyPower(castles)!;
    assert.ok(power <= previous, `${castles} castles`);
    previous = power;
  }
});

test('outside the covered range there is no estimate', () => {
  assert.equal(armyPower(9), null);
  assert.equal(armyPower(101), null);
});

test('strength scales linearly from 10% at 0 to 100% at 1', () => {
  assert.equal(strengthPowerFactor(0), 0.1);
  assert.equal(strengthPowerFactor(0.5), 0.55);
  assert.equal(strengthPowerFactor(1), 1);
  assert.equal(strengthPowerFactor(-1), 0.1);
  assert.equal(strengthPowerFactor(2), 1);
  assert.equal(strengthPowerFactor(Number.NaN), 0.1);
});

test('estimate is table power times strength factor, rounded to 1000', () => {
  assert.deepEqual(estimateArmyPower(20, 0), { power: 400_000, exact: false });
  assert.deepEqual(estimateArmyPower(20, 1), { power: 4_000_000, exact: false });
  assert.equal(estimateArmyPower(20, 0.5)!.power % 1000, 0);
});
