import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, voteWeight, type Vote } from './consensus.ts';

const rules = { quorum: 3, marginRatio: 1.5 };
const GUEST = 0.25;
const SIGNED_IN = 1;

const votes = (faction: number, count: number, weight = SIGNED_IN): Vote[] =>
  Array.from({ length: count }, () => ({ faction, weight }));

test('no votes holds with nothing pending', () => {
  assert.deepEqual(decide(1, [], rules), { kind: 'hold', confirmed: false, contested: false });
});

test('a challenger below quorum is shown as pending progress', () => {
  const d = decide(1, votes(2, 2), rules);
  assert.equal(d.kind, 'hold');
  assert.deepEqual(d.kind === 'hold' && d.pending, { faction: 2, progress: 2 / 3 });
});

test('a challenger reaching quorum with a clear lead flips the castle', () => {
  const d = decide(1, votes(2, 3), rules);
  assert.equal(d.kind, 'flip');
  assert.equal(d.kind === 'flip' && d.faction, 2);
});

test('an unowned castle is claimed once quorum is reached', () => {
  const d = decide(undefined, votes(3, 3), rules);
  assert.equal(d.kind, 'flip');
});

test('a tie between challengers blocks the flip', () => {
  const d = decide(1, [...votes(2, 3), ...votes(3, 3)], rules);
  assert.equal(d.kind, 'hold');
  assert.equal(d.kind === 'hold' && d.contested, true);
});

test('a lead under the margin ratio blocks the flip', () => {
  // 4 vs 3 is below the 1.5x margin.
  const d = decide(1, [...votes(2, 4), ...votes(3, 3)], rules);
  assert.equal(d.kind, 'hold');
});

test('guest reports count for a quarter of a signed-in report', () => {
  assert.equal(decide(1, votes(2, 4, GUEST), rules).kind, 'hold');
  assert.equal(decide(1, votes(2, 12, GUEST), rules).kind, 'flip');
});

test('pending progress is clamped at 1 when blocked by the margin', () => {
  const d = decide(1, [...votes(2, 5), ...votes(3, 4)], rules);
  assert.equal(d.kind, 'hold');
  assert.equal(d.kind === 'hold' && d.pending?.progress, 1);
});

test('reports for the current owner confirm it once half of quorum is reached', () => {
  assert.deepEqual(decide(1, votes(1, 1), rules), { kind: 'hold', confirmed: false, contested: false });
  assert.deepEqual(decide(1, votes(1, 2), rules), { kind: 'hold', confirmed: true, contested: false });
});

test('a strong rival next to the owner marks the castle contested', () => {
  const d = decide(1, [...votes(1, 3), ...votes(2, 2)], rules);
  assert.equal(d.kind === 'hold' && d.contested, true);
});

test('a weak runner-up does not mark the castle contested', () => {
  const d = decide(1, [...votes(1, 5), ...votes(2, 1)], rules);
  assert.equal(d.kind === 'hold' && d.contested, false);
});

test('zero-weight votes are ignored', () => {
  assert.equal(decide(1, votes(2, 10, 0), rules).kind, 'hold');
});

test('a single voter is capped at maxVoteShare of quorum', () => {
  // Creator-tier weight (5) against quorum 3 with a 0.5 share: capped at 1.5.
  assert.equal(voteWeight(5, 0.5, 3), 1.5);
  assert.equal(decide(1, [{ faction: 2, weight: voteWeight(5, 0.5, 3) }], rules).kind, 'hold');
});

test('voter weights below the cap are kept and banned (0) weight stays 0', () => {
  assert.equal(voteWeight(0.25, 0.5, 3), 0.25);
  assert.equal(voteWeight(0, 0.5, 3), 0);
});
