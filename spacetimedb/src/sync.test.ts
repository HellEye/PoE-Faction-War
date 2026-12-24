import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  flagNames,
  isOwnershipChange,
  leagueApiUrl,
  parseSyncResponse,
  sameState,
  userAgent,
  type CastleState,
} from './sync.ts';

const sample = {
  data: [
    {
      index: 0,
      block_x: -2,
      block_y: 12,
      captured: '2026-12-14T12:56:54Z',
      faction: 'Ezomyte',
      account: 'Dakarien#2335',
      relative_strength: 1,
      commanders: 99,
      adjacent_castle_indices: [34, 43, 68, 77],
      flags: {},
    },
    {
      index: 1,
      block_x: -8,
      block_y: 14,
      captured: '2026-12-15T01:01:22Z',
      faction: 'Maraketh',
      account: 'My_secret_friend#2885',
      relative_strength: 0.95343,
      commanders: 9,
      adjacent_castle_indices: [91, 50],
      flags: { UnderAttack: true, BloodMoon: false },
    },
    {
      index: 2,
      block_x: 3,
      block_y: 4,
      captured: '2026-12-15T01:01:22Z',
      faction: 'Karui',
      account: 'Bomber#1234',
      relative_strength: 1,
      commanders: 5,
      adjacent_castle_indices: [],
      flags: { HasWeapon: true, WeaponPreparing: true },
      weapon_ready_at: '2026-12-26T19:00:00Z',
    },
  ],
  meta: { last_update: '2026-12-20T01:04:11Z' },
};

const state = (overrides: Partial<CastleState> = {}): CastleState => ({
  index: 0,
  faction: 'Ezomyte',
  account: 'Dakarien#2335',
  capturedAtMicros: 1_000_000n,
  relativeStrength: 1,
  commanders: 99,
  flags: [],
  ...overrides,
});

test('parses and flattens castles', () => {
  const parsed = parseSyncResponse(sample);
  assert.equal(parsed.lastUpdate, '2026-12-20T01:04:11Z');
  assert.equal(parsed.castles.length, 3);
  const [first, second, weapon] = parsed.castles;
  assert.deepEqual(
    { index: first.index, blockX: first.blockX, blockY: first.blockY, adjacentIndices: first.adjacentIndices },
    { index: 0, blockX: -2, blockY: 12, adjacentIndices: [34, 43, 68, 77] }
  );
  assert.equal(first.capturedAtMicros, BigInt(Date.parse("2026-12-14T12:56:54Z")) * 1000n);
  assert.deepEqual(first.flags, []);
  assert.deepEqual(second.flags, ['UnderAttack']);
  assert.equal(second.weaponReadyAtMicros, undefined);
});

test('parses weapon flags and weapon_ready_at', () => {
  const { castles } = parseSyncResponse(sample);
  const weapon = castles[2];
  assert.deepEqual(weapon.flags, ['HasWeapon', 'WeaponPreparing']);
  assert.equal(weapon.weaponReadyAtMicros, BigInt(Date.parse('2026-12-26T19:00:00Z')) * 1000n);
});

test('rejects a malformed weapon_ready_at', () => {
  const bad = structuredClone(sample);
  (bad.data[2] as { weapon_ready_at: unknown }).weapon_ready_at = 'soon';
  assert.throws(() => parseSyncResponse(bad), /weapon_ready_at/);
});

test('rejects duplicate indices', () => {
  const dup = { ...sample, data: [sample.data[0], sample.data[0]] };
  assert.throws(() => parseSyncResponse(dup), /duplicate index 0/);
});

test('rejects malformed fields', () => {
  const bad = structuredClone(sample);
  (bad.data[0] as { faction: unknown }).faction = 42;
  assert.throws(() => parseSyncResponse(bad), /faction must be a string/);
});

test('rejects a missing meta block', () => {
  assert.throws(() => parseSyncResponse({ data: [] }), /meta.last_update/);
});

test('flagNames keeps only truthy keys, sorted', () => {
  assert.deepEqual(flagNames({ b: true, a: true, c: false }), ['a', 'b']);
  assert.deepEqual(flagNames(undefined), []);
  assert.throws(() => flagNames(['x']), /flags must be an object/);
});

test('ownership change depends on faction or capture time only', () => {
  const base = state();
  assert.equal(isOwnershipChange(base, state({ relativeStrength: 0.5 })), false);
  assert.equal(isOwnershipChange(base, state({ faction: 'Karui' })), true);
  assert.equal(isOwnershipChange(base, state({ capturedAtMicros: 2_000_000n })), true);
});

test('sameState detects snapshot-only changes', () => {
  assert.equal(sameState(state(), state()), true);
  assert.equal(sameState(state(), state({ commanders: 3 })), false);
  assert.equal(sameState(state(), state({ flags: ['BloodMoon'] })), false);
  assert.equal(sameState(state(), state({ weaponReadyAtMicros: 5_000_000n })), false);
});

test('league URL escapes spaces', () => {
  assert.equal(
    leagueApiUrl('HC SSF Conquerors of Wraeclast'),
    'https://web.poecdn.com/api/endgame-castles/HC%20SSF%20Conquerors%20of%20Wraeclast'
  );
});

test('user agent includes version and contact', () => {
  assert.equal(userAgent('dev@example.com', '1.0.0'), 'faction-war/1.0.0 (contact: dev@example.com)');
});
