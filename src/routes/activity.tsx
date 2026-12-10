import { ClientOnly, Link, createFileRoute } from '@tanstack/react-router';
import { useMemo } from 'react';
import { useSpacetimeDB, useTable } from 'spacetimedb/react';
import { tables } from '../module_bindings';
import { FactionMark } from '../components/faction-mark';
import { ThemeToggle } from '../components/theme-toggle';
import { UserMenu } from '../features/auth/user-menu';

const MAX_EVENTS = 100;

export const Route = createFileRoute('/activity')({
  component: ActivityPage,
});

function ActivityPage() {
  return (
    <ClientOnly fallback={<p className="p-8 text-muted-foreground">Loading…</p>}>
      <ActivityFeed />
    </ClientOnly>
  );
}

function ActivityFeed() {
  const { isActive } = useSpacetimeDB();
  const [factions, factionsReady] = useTable(tables.faction);
  const [castles, castlesReady] = useTable(tables.castle);
  const [events, eventsReady] = useTable(tables.castleEvent);

  const factionById = useMemo(() => new Map(factions.map(f => [f.id, f])), [factions]);
  const castleById = useMemo(() => new Map(castles.map(c => [c.id, c])), [castles]);
  const rows = useMemo(
    () => [...events].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)).slice(0, MAX_EVENTS),
    [events]
  );

  const ready = factionsReady && castlesReady && eventsReady;

  return (
    <main className="mx-auto max-w-4xl p-6">
      <header className="mb-6 flex items-baseline justify-between">
        <div className="flex items-baseline gap-6">
          <h1 className="text-2xl font-semibold">PoE 2 Faction War</h1>
          <nav className="flex gap-4 text-sm">
            <Link to="/" className="text-muted-foreground hover:text-foreground">Map</Link>
            <Link to="/castles" className="text-muted-foreground hover:text-foreground">Castles</Link>
            <Link to="/activity" className="font-medium">Activity</Link>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <span className={isActive ? 'text-sm text-green-600' : 'text-sm text-red-600'}>
            {isActive ? 'Live' : 'Offline'}
          </span>
          <UserMenu />
          <ThemeToggle />
        </div>
      </header>

      {!ready ? (
        <p className="text-muted-foreground">Loading activity…</p>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground">No ownership changes yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map(event => {
            const castle = castleById.get(event.castleId);
            const oldFaction = event.oldFaction !== undefined ? factionById.get(event.oldFaction) : undefined;
            const newFaction = event.newFaction !== undefined ? factionById.get(event.newFaction) : undefined;
            return (
              <li key={event.id.toString()} className="flex flex-col gap-1 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{castle?.name ?? `Castle ${event.castleId}`}</span>
                  <span className="text-muted-foreground">
                    {oldFaction ? (
                      <span className="inline-flex items-center gap-1">
                        <FactionMark name={oldFaction.name} color={oldFaction.color} />
                        {oldFaction.name}
                      </span>
                    ) : (
                      'Unknown'
                    )}
                    {' → '}
                  </span>
                  {newFaction ? (
                    <span className="inline-flex items-center gap-1">
                      <FactionMark name={newFaction.name} color={newFaction.color} />
                      {newFaction.name}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Unknown</span>
                  )}
                </div>
                <div className="flex gap-3 text-xs text-muted-foreground">
                  <span>{formatTimestamp(event.at)}</span>
                  <span className="capitalize">{event.reason}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

function formatTimestamp(ts: { microsSinceUnixEpoch: bigint }): string {
  return new Date(Number(ts.microsSinceUnixEpoch / 1000n)).toLocaleString();
}
