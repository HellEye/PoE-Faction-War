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

// Flag names come straight from the API and aren't documented, so show them as-is.
export function isUnderAttack(flags: readonly string[]): boolean {
  return flags.some(flag => /attack/i.test(flag));
}

export function isBloodMoon(flags: readonly string[]): boolean {
  return flags.some(flag => /blood/i.test(flag));
}

export function formatFlags(flags: readonly string[]): string {
  return flags.length > 0 ? flags.join(', ') : '—';
}
