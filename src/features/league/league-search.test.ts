import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLeagueKey, validateLeagueSearch } from './league-search.ts';

test('a valid league param is kept and unknown values are dropped', () => {
  assert.deepEqual(validateLeagueSearch({ league: 'hcssf' }), { league: 'hcssf' });
  assert.deepEqual(validateLeagueSearch({ league: 'bogus' }), {});
  assert.deepEqual(validateLeagueSearch({}), {});
});

test('the URL param wins over the saved preference', () => {
  assert.equal(resolveLeagueKey('ssf', 'hc'), 'ssf');
});

test('the saved preference applies when the URL has no league', () => {
  assert.equal(resolveLeagueKey(undefined, 'hc'), 'hc');
});

test('falls back to the base league when neither source is valid', () => {
  assert.equal(resolveLeagueKey(undefined, undefined), 'trade');
  assert.equal(resolveLeagueKey('nonsense', 'nonsense'), 'trade');
});

test('an invalid URL param falls back to the saved preference', () => {
  assert.equal(resolveLeagueKey('bogus', 'hc'), 'hc');
});
