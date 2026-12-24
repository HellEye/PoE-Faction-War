import { useEffect, useState } from 'react';
import { useLeagueDataStore } from '../features/data/league-data-store';

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

export function formatElapsed(elapsedMs: number): string {
  const seconds = Math.max(0, Math.floor(elapsedMs / 1000));
  if (seconds < 60) return plural(seconds, 'second');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return plural(minutes, 'minute');
  return plural(Math.floor(minutes / 60), 'hour');
}

// Ticks once a second so the elapsed time stays current between API polls.
export function LastUpdated() {
  const lastSuccessAtMs = useLeagueDataStore(s => s.lastSuccessAtMs);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (lastSuccessAtMs === null) return null;

  return (
    <span className="text-xs text-muted-foreground" title={new Date(lastSuccessAtMs).toLocaleString()}>
      Last update {formatElapsed(now - lastSuccessAtMs)}
    </span>
  );
}
