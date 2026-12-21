type Timestamp = { microsSinceUnixEpoch: bigint };

export function formatTimestamp(ts: Timestamp | undefined): string {
  if (!ts) return '—';
  return new Date(Number(ts.microsSinceUnixEpoch / 1000n)).toLocaleString();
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
