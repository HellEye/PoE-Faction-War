// Pure parsing and diffing for the endgame-castles API. Kept free of SpacetimeDB
// imports so it can be unit-tested with plain Node.

export type CastleLayout = {
  index: number;
  blockX: number;
  blockY: number;
  adjacentIndices: number[];
};

// Flag names the endgame-castles API sends in `flags`. Matched exactly.
export const API_FLAG = {
  underAttack: 'UnderAttack',
  bloodMoon: 'BloodMoon',
  hasWeapon: 'HasWeapon',
  weaponPreparing: 'WeaponPreparing',
} as const;

export type ApiFlagName = (typeof API_FLAG)[keyof typeof API_FLAG];

// Only the flags the API currently sends. Unknown keys are kept as active flag names too.
export type ApiFlags = Partial<Record<ApiFlagName, boolean>>;

export type CastleState = {
  index: number;
  faction: string;
  account: string;
  capturedAtMicros: bigint;
  relativeStrength: number;
  commanders: number;
  flags: string[];
  // When the castle's weapon is ready. Only set while the API reports one.
  weaponReadyAtMicros?: bigint;
};

export type ParsedSync = {
  lastUpdate: string;
  castles: Array<CastleLayout & CastleState>;
};

type RawCastle = {
  index: unknown;
  block_x: unknown;
  block_y: unknown;
  captured: unknown;
  faction: unknown;
  account: unknown;
  relative_strength: unknown;
  commanders: unknown;
  adjacent_castle_indices: unknown;
  flags?: ApiFlags | null;
  weapon_ready_at?: string | null;
};

const fail = (msg: string): never => {
  throw new Error(`Invalid endgame-castles response: ${msg}`);
};

const asInt = (value: unknown, field: string): number => {
  if (typeof value !== 'number' || !Number.isInteger(value)) fail(`${field} must be an integer`);
  return value as number;
};

const asNumber = (value: unknown, field: string): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${field} must be a number`);
  return value as number;
};

const asString = (value: unknown, field: string): string => {
  if (typeof value !== 'string') fail(`${field} must be a string`);
  return value as string;
};

// `flags` is an object whose keys are flag names. Only truthy entries count as
// active, sorted so that equal states compare equal.
export function flagNames(flags: unknown): string[] {
  if (flags === undefined || flags === null) return [];
  if (typeof flags !== 'object' || Array.isArray(flags)) fail('flags must be an object');
  return Object.entries(flags as Record<string, unknown>)
    .filter(([, on]) => Boolean(on))
    .map(([name]) => name)
    .sort();
}

export function parseTimestampMicros(value: unknown, field: string): bigint {
  const str = asString(value, field);
  const ms = Date.parse(str);
  if (Number.isNaN(ms)) fail(`${field} is not a valid timestamp: ${str}`);
  return BigInt(ms) * 1000n;
}

export function parseCapturedMicros(value: unknown): bigint {
  return parseTimestampMicros(value, 'captured');
}

// Optional timestamp: absent or null means the API reports none.
function parseOptionalTimestampMicros(value: unknown, field: string): bigint | undefined {
  if (value === undefined || value === null) return undefined;
  return parseTimestampMicros(value, field);
}

export function parseSyncResponse(body: unknown): ParsedSync {
  if (typeof body !== 'object' || body === null) fail('body must be an object');
  const { data, meta } = body as { data?: unknown; meta?: unknown };
  if (!Array.isArray(data)) fail('data must be an array');
  const lastUpdate = asString((meta as { last_update?: unknown } | undefined)?.last_update, 'meta.last_update');

  const seen = new Set<number>();
  const castles = (data as RawCastle[]).map(raw => {
    const index = asInt(raw.index, 'index');
    if (seen.has(index)) fail(`duplicate index ${index}`);
    seen.add(index);
    const adjacent = raw.adjacent_castle_indices;
    if (!Array.isArray(adjacent)) fail(`adjacent_castle_indices for ${index} must be an array`);
    return {
      index,
      blockX: asInt(raw.block_x, 'block_x'),
      blockY: asInt(raw.block_y, 'block_y'),
      adjacentIndices: (adjacent as unknown[]).map(v => asInt(v, 'adjacent_castle_indices[]')),
      faction: asString(raw.faction, 'faction'),
      account: asString(raw.account, 'account'),
      capturedAtMicros: parseCapturedMicros(raw.captured),
      relativeStrength: asNumber(raw.relative_strength, 'relative_strength'),
      commanders: asInt(raw.commanders, 'commanders'),
      flags: flagNames(raw.flags),
      weaponReadyAtMicros: parseOptionalTimestampMicros(raw.weapon_ready_at, 'weapon_ready_at'),
    };
  });

  return { lastUpdate, castles };
}

// A change of owner or a new capture time means a new ownership event.
// Strength, commanders, account, flags and weapon time are snapshot-only.
export function isOwnershipChange(
  previous: Pick<CastleState, 'faction' | 'capturedAtMicros'>,
  next: Pick<CastleState, 'faction' | 'capturedAtMicros'>
): boolean {
  return previous.faction !== next.faction || previous.capturedAtMicros !== next.capturedAtMicros;
}

export function sameState(a: CastleState, b: CastleState): boolean {
  return (
    a.faction === b.faction &&
    a.account === b.account &&
    a.capturedAtMicros === b.capturedAtMicros &&
    a.relativeStrength === b.relativeStrength &&
    a.commanders === b.commanders &&
    a.weaponReadyAtMicros === b.weaponReadyAtMicros &&
    a.flags.length === b.flags.length &&
    a.flags.every((flag, i) => flag === b.flags[i])
  );
}

export function sameLayout(a: CastleLayout, b: CastleLayout): boolean {
  return (
    a.blockX === b.blockX &&
    a.blockY === b.blockY &&
    a.adjacentIndices.length === b.adjacentIndices.length &&
    a.adjacentIndices.every((idx, i) => idx === b.adjacentIndices[i])
  );
}

export function leagueApiUrl(league: string): string {
  return `https://web.poecdn.com/api/endgame-castles/${encodeURIComponent(league)}`;
}

export function userAgent(contactEmail: string, version: string): string {
  return `faction-war/${version} (contact: ${contactEmail})`;
}
