// Usage: node --experimental-strip-types scripts/fake-flips.ts <database> [--server <name>] [--count <n>] [--seed <n>]
// Randomly reassigns castle ownership and confidence via the admin-only
// admin_set_castle_owner reducer, so map borders can be checked visually.
import { execFileSync } from 'node:child_process';

const CASTLE_COUNT = 100;
const FACTION_IDS = [1, 2, 3];
const CONFIDENCES = ['confirmed', 'high', 'medium', 'low', 'unknown'];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function readFlag(args: string[], name: string, fallback: number): number {
  const idx = args.indexOf(name);
  if (idx < 0) return fallback;
  const value = Number(args[idx + 1]);
  if (!Number.isInteger(value) || value < 0) {
    console.error(`${name} must be a non-negative integer`);
    process.exit(1);
  }
  return value;
}

const [database, ...rest] = process.argv.slice(2);
if (!database) {
  console.error(
    'Usage: fake-flips.ts <database> [--server <name>] [--count <n>] [--seed <n>]'
  );
  process.exit(1);
}
const serverIdx = rest.indexOf('--server');
const serverArgs = serverIdx >= 0 ? ['--server', rest[serverIdx + 1]] : [];
const count = Math.min(readFlag(rest, '--count', 20), CASTLE_COUNT);
const rand = mulberry32(readFlag(rest, '--seed', Date.now()));

for (let i = 0; i < count; i++) {
  const castleId = 1 + Math.floor(rand() * CASTLE_COUNT);
  // About one in five flips clears the owner, to exercise the unknown-owner layer.
  const owner = rand() < 0.2
    ? null
    : FACTION_IDS[Math.floor(rand() * FACTION_IDS.length)];
  const confidence = CONFIDENCES[Math.floor(rand() * CONFIDENCES.length)];
  const option = owner === null ? 'null' : JSON.stringify({ some: owner });

  execFileSync(
    'spacetime',
    ['call', '--no-config', ...serverArgs, database, 'admin_set_castle_owner',
      String(castleId), option, JSON.stringify(confidence), 'false'],
    { stdio: ['ignore', 'ignore', 'inherit'] }
  );
  console.log(`castle ${castleId} -> ${owner ?? 'unknown'} (${confidence})`);
}
