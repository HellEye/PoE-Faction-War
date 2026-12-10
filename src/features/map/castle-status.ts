import { useEffect, useState } from 'react';

export const STALE_AFTER_MICROS = 7n * 24n * 60n * 60n * 1_000_000n;

type Timestamp = { microsSinceUnixEpoch: bigint };

export function isStale(lastConfirmedAt: Timestamp | undefined, nowMicros: bigint): boolean {
  return lastConfirmedAt === undefined || nowMicros - lastConfirmedAt.microsSinceUnixEpoch > STALE_AFTER_MICROS;
}

// Re-renders on an interval so staleness flips without a data change.
export function useNowMicros(intervalMs = 60_000): bigint {
  const [now, setNow] = useState(() => BigInt(Date.now()) * 1000n);
  useEffect(() => {
    const id = setInterval(() => setNow(BigInt(Date.now()) * 1000n), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function formatTimestamp(ts: Timestamp | undefined): string {
  if (!ts) return '—';
  return new Date(Number(ts.microsSinceUnixEpoch / 1000n)).toLocaleString();
}
