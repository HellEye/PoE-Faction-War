type Timestamp = { microsSinceUnixEpoch: bigint };

export function formatTimestamp(ts: Timestamp | undefined): string {
  if (!ts) return '—';
  return new Date(Number(ts.microsSinceUnixEpoch / 1000n)).toLocaleString();
}

// Relative age, e.g. "just now", "42 min ago", "3 h ago", "5 d ago".
export function formatTimeAgo(ts: Timestamp | undefined, nowMs: number): string {
  if (!ts) return '—';
  const minutes = Math.floor((nowMs - Number(ts.microsSinceUnixEpoch / 1000n)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

// Flag names exactly as the API sends them. Keep in sync with API_FLAG in spacetimedb/src/sync.ts.
export const API_FLAG = {
  underAttack: 'UnderAttack',
  bloodMoon: 'BloodMoon',
  hasWeapon: 'HasWeapon',
  weaponPreparing: 'WeaponPreparing',
} as const;

const FLAG_LABELS: Record<string, string> = {
  [API_FLAG.underAttack]: 'Under attack',
  [API_FLAG.bloodMoon]: 'Blood moon',
  [API_FLAG.hasWeapon]: 'Weapon',
  [API_FLAG.weaponPreparing]: 'Weapon preparing',
};

export function isUnderAttack(flags: readonly string[]): boolean {
  return flags.includes(API_FLAG.underAttack);
}

export function isBloodMoon(flags: readonly string[]): boolean {
  return flags.includes(API_FLAG.bloodMoon);
}

export function hasWeapon(flags: readonly string[]): boolean {
  return flags.includes(API_FLAG.hasWeapon);
}

/** Human label for a flag. Unknown flags are shown as the API sent them. */
export function flagLabel(flag: string): string {
  return FLAG_LABELS[flag] ?? flag;
}

export function formatFlags(flags: readonly string[]): string {
  return flags.length > 0 ? flags.map(flagLabel).join(', ') : '—';
}

type WeaponState = { flags: readonly string[]; weaponReadyAt?: Timestamp };

/**
 * The weapon castle whose ready time is soonest. Castles without a ready time sort last.
 * Returns null when no castle has the weapon flag. More than one can exist if the event recurs.
 */
export function nextWeaponState<T extends WeaponState>(states: Iterable<T>): T | null {
  let best: T | null = null;
  for (const state of states) {
    if (!hasWeapon(state.flags)) continue;
    if (!best || compareReadyAt(state.weaponReadyAt, best.weaponReadyAt) < 0) best = state;
  }
  return best;
}

function compareReadyAt(a: Timestamp | undefined, b: Timestamp | undefined): number {
  if (!a) return b ? 1 : 0;
  if (!b) return -1;
  return a.microsSinceUnixEpoch < b.microsSinceUnixEpoch ? -1 : a.microsSinceUnixEpoch > b.microsSinceUnixEpoch ? 1 : 0;
}

/** Ready time in ms since the Unix epoch, or null when the API did not send one. */
export function readyAtMs(ts: Timestamp | undefined): number | null {
  return ts ? Number(ts.microsSinceUnixEpoch / 1000n) : null;
}

/** Remaining time as "2d 03:14:05" or "03:14:05". Returns "00:00:00" once the time has passed. */
export function formatCountdown(targetMs: number, nowMs: number): string {
  const total = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const clock = [hours, minutes, seconds].map(n => String(n).padStart(2, '0')).join(':');
  return days > 0 ? `${days}d ${clock}` : clock;
}

