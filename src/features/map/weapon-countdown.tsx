import { formatCountdown } from './castle-status';
import { useNow } from './use-now';

/** Counts down to a weapon's ready time. `readyAtMs` is null when the API sent no time. */
export function WeaponCountdown({ readyAtMs }: { readyAtMs: number | null }) {
  const now = useNow(1000);
  if (readyAtMs === null) return <span>Ready time unknown</span>;
  if (now >= readyAtMs) return <span>Ready</span>;
  return <span className="font-mono tabular-nums">{formatCountdown(readyAtMs, now)}</span>;
}
