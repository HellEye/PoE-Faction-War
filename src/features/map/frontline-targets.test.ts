import test from 'node:test';
import assert from 'node:assert/strict';
import { computeEnemyFrontlineTargets, type FrontlineTargetCastle } from './frontline-targets.ts';

type State = { faction: string; relativeStrength: number; flags?: string[] };

// A row of castles: 0 - 1 - 2 - 3 - 4, plus 5 touching 1.
const castles: FrontlineTargetCastle[] = [
  { index: 0, name: 'Alpha', adjacentIndices: [1] },
  { index: 1, name: 'Beta', adjacentIndices: [0, 2, 5] },
  { index: 2, name: 'Gamma', adjacentIndices: [1, 3] },
  { index: 3, name: 'Delta', adjacentIndices: [2, 4] },
  { index: 4, name: 'Epsilon', adjacentIndices: [3] },
  { index: 5, name: 'Zeta', adjacentIndices: [1] },
];

test('lists only enemy castles that border an own castle, weakest first', () => {
  const states = new Map<number, State>([
    [0, { faction: 'Me', relativeStrength: 0.9 }],
    [1, { faction: 'Foe', relativeStrength: 0.4 }],
    [2, { faction: 'Foe', relativeStrength: 0.2 }],
    [3, { faction: 'Foe', relativeStrength: 0.1 }],
    [4, { faction: 'Foe', relativeStrength: 0.05 }],
    [5, { faction: 'Me', relativeStrength: 0.5 }],
  ]);

  const targets = computeEnemyFrontlineTargets(castles, states, 'Me');

  // Only Beta touches an own castle (Alpha). Castles 2-4 are interior enemy land and Zeta is own-held.
  assert.deepEqual(
    targets.map(t => t.name),
    ['Beta']
  );
});

test('sorts targets across multiple frontiers by strength', () => {
  const states = new Map<number, State>([
    [0, { faction: 'Me', relativeStrength: 0.9 }],
    [1, { faction: 'Foe', relativeStrength: 0.4 }],
    [2, { faction: 'Foe', relativeStrength: 0.2 }],
    [3, { faction: 'Foe', relativeStrength: 0.1 }],
    [4, { faction: 'Me', relativeStrength: 0.8 }],
    [5, { faction: 'Foe', relativeStrength: 0.3 }],
  ]);

  const targets = computeEnemyFrontlineTargets(castles, states, 'Me');

  // Beta borders Alpha, Delta borders Epsilon. Zeta only borders Beta (enemy), so it is not a target.
  assert.deepEqual(
    targets.map(t => [t.name, t.strength]),
    [
      ['Delta', 0.1],
      ['Beta', 0.4],
    ]
  );
});

test('excludes unowned castles and own castles', () => {
  const states = new Map<number, State>([
    [0, { faction: 'Me', relativeStrength: 0.9 }],
    [1, { faction: 'Foe', relativeStrength: 0.4 }],
    // Castle 5 is unowned: no state at all.
  ]);

  const targets = computeEnemyFrontlineTargets(castles, states, 'Me');

  assert.deepEqual(
    targets.map(t => t.name),
    ['Beta']
  );
});

test('caps the list at the limit and passes flags through', () => {
  const many: FrontlineTargetCastle[] = [
    { index: 0, name: 'Own', adjacentIndices: Array.from({ length: 12 }, (_, i) => i + 1) },
    ...Array.from({ length: 12 }, (_, i) => ({ index: i + 1, name: `Foe ${i}`, adjacentIndices: [0] })),
  ];
  const states = new Map<number, State>([[0, { faction: 'Me', relativeStrength: 1 }]]);
  for (let i = 1; i <= 12; i++) {
    states.set(i, {
      faction: 'Foe',
      relativeStrength: i / 100,
      flags: i === 1 ? ['Under Attack'] : [],
    });
  }

  const targets = computeEnemyFrontlineTargets(many, states, 'Me', 10);

  assert.equal(targets.length, 10);
  assert.equal(targets[0].name, 'Foe 0');
  assert.deepEqual(targets[0].flags, ['Under Attack']);
  assert.deepEqual(targets[1].flags, []);
});
