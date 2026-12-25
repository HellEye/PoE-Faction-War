import test from 'node:test';
import assert from 'node:assert/strict';
import { expectedHourlyBreakdown, expectedHourlyChange } from './strength-falloff.ts';

test('an isolated castle gains 0.5% per hour plus commander advantage over zero enemies', () => {
  assert.equal(expectedHourlyChange(0, []), 0.005);
  assert.ok(Math.abs(expectedHourlyChange(10, []) - (0.005 + 10 * 0.0005)) < 1e-12);
});

test('each enemy neighbour costs 1% per hour', () => {
  assert.ok(Math.abs(expectedHourlyChange(0, [{ commanders: 0 }]) - -0.005) < 1e-12);
  assert.ok(Math.abs(expectedHourlyChange(0, [{ commanders: 0 }, { commanders: 0 }]) - -0.015) < 1e-12);
});

test('commander advantage over an enemy adds 0.05% per commander', () => {
  const rate = expectedHourlyChange(5, [{ commanders: 3 }]);
  assert.ok(Math.abs(rate - (0.005 - 0.01 + 2 * 0.0005)) < 1e-12);
});

test('commander advantage is measured against the sum of adjacent enemy commanders', () => {
  const breakdown = expectedHourlyBreakdown(100, [{ commanders: 30 }, { commanders: 50 }]);
  assert.ok(Math.abs(breakdown.commanders - 20 * 0.0005) < 1e-12);
});

test('commander deficit does not reduce the rate', () => {
  assert.equal(expectedHourlyChange(1, [{ commanders: 4 }]), expectedHourlyChange(1, [{ commanders: 1 }]));
  assert.equal(expectedHourlyBreakdown(1, [{ commanders: 4 }, { commanders: 4 }]).commanders, 0);
});

test('the breakdown splits the rate into baseline, commanders and sieges', () => {
  const breakdown = expectedHourlyBreakdown(15, [{ commanders: 3 }, { commanders: 7 }]);
  assert.equal(breakdown.baseline, 0.005);
  assert.ok(Math.abs(breakdown.commanders - 5 * 0.0005) < 1e-12);
  assert.ok(Math.abs(breakdown.sieges - -0.02) < 1e-12);
  assert.ok(Math.abs(breakdown.total - expectedHourlyChange(15, [{ commanders: 3 }, { commanders: 7 }])) < 1e-12);
});
