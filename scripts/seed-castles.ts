// Usage: node --experimental-strip-types scripts/seed-castles.ts <database> [--server local]
// Generates 100 placeholder castles on a Poisson-disc layout and upserts them
// via the admin-only upsert_castles reducer, using the spacetime CLI identity.
import { execFileSync } from 'node:child_process';

const CASTLE_COUNT = 100;
const WIDTH = 1000;
const HEIGHT = 1000;
const SEED = 20240613;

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

// Bridson's Poisson-disc sampling, deterministic via the seeded RNG.
function poissonDisc(radius: number, rand: () => number) {
  const cell = radius / Math.SQRT2;
  const cols = Math.ceil(WIDTH / cell);
  const rows = Math.ceil(HEIGHT / cell);
  const grid: (number | null)[] = new Array(cols * rows).fill(null);
  const points: { x: number; y: number }[] = [];
  const active: number[] = [];

  const gridIndex = (p: { x: number; y: number }) => [
    Math.floor(p.x / cell),
    Math.floor(p.y / cell),
  ];
  const farEnough = (p: { x: number; y: number }) => {
    const [gx, gy] = gridIndex(p);
    for (let i = Math.max(0, gx - 2); i <= Math.min(cols - 1, gx + 2); i++) {
      for (let j = Math.max(0, gy - 2); j <= Math.min(rows - 1, gy + 2); j++) {
        const idx = grid[j * cols + i];
        if (idx === null) continue;
        const q = points[idx];
        if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < radius * radius) return false;
      }
    }
    return true;
  };
  const add = (p: { x: number; y: number }) => {
    const [gx, gy] = gridIndex(p);
    points.push(p);
    grid[gy * cols + gx] = points.length - 1;
    active.push(points.length - 1);
  };

  add({ x: rand() * WIDTH, y: rand() * HEIGHT });
  while (active.length > 0) {
    const pick = Math.floor(rand() * active.length);
    const base = points[active[pick]];
    let placed = false;
    for (let attempt = 0; attempt < 30 && !placed; attempt++) {
      const angle = rand() * Math.PI * 2;
      const dist = radius * (1 + rand());
      const cand = {
        x: base.x + Math.cos(angle) * dist,
        y: base.y + Math.sin(angle) * dist,
      };
      if (cand.x < 0 || cand.x >= WIDTH || cand.y < 0 || cand.y >= HEIGHT) continue;
      if (farEnough(cand)) {
        add(cand);
        placed = true;
      }
    }
    if (!placed) active.splice(pick, 1);
  }
  return points;
}

// Shrink the radius until the layout yields enough points.
function layout() {
  for (let radius = 120; radius >= 20; radius -= 0.5) {
    const points = poissonDisc(radius, mulberry32(SEED));
    if (points.length >= CASTLE_COUNT) return points.slice(0, CASTLE_COUNT);
  }
  throw new Error('Could not place enough castles');
}

const [database, ...rest] = process.argv.slice(2);
if (!database) {
  console.error('Usage: seed-castles.ts <database> [--server <name>]');
  process.exit(1);
}
const serverIdx = rest.indexOf('--server');
const serverArgs = serverIdx >= 0 ? ['--server', rest[serverIdx + 1]] : [];

const castles = layout().map((p, i) => {
  const id = i + 1;
  return {
    id,
    name: `Castle ${String(id).padStart(3, '0')}`,
    x: Math.round(p.x * 10) / 10,
    y: Math.round(p.y * 10) / 10,
    notes: 'placeholder',
  };
});

execFileSync(
  'spacetime',
  ['call', '--no-config', ...serverArgs, database, 'upsert_castles', JSON.stringify(castles)],
  { stdio: 'inherit' }
);
console.log(`Upserted ${castles.length} castles into ${database}`);
