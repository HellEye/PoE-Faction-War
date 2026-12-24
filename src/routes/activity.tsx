import { ClientOnly, createFileRoute, Link } from '@tanstack/react-router';
import { useMemo } from 'react';
import { useTable } from 'spacetimedb/react';
import { tables } from '../module_bindings';
import { FactionMark } from '../components/faction-mark';
import { SiteHeader } from '../components/site-header';
import { LEAGUE } from '../lib/league';
import { formatTimestamp } from '../features/map/castle-status';
import { castleMapLink } from '../features/map/castle-link';
import { colorForFaction, UNKNOWN_COLOR, useLeagueData } from '../features/map/use-league-data';

const MAX_CHANGES = 100;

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
  const { factionByName, castleByIndex, ready: leagueReady } = useLeagueData();
  const [changes, changesReady] = useTable(tables.ownershipChange);

  const rows = useMemo(
    () =>
      changes
        .filter(c => c.league === LEAGUE)
        .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
        .slice(0, MAX_CHANGES),
    [changes]
  );

  const ready = leagueReady && changesReady;

  return (
    <main className="mx-auto max-w-4xl p-6">
      <SiteHeader current="activity" />

      {!ready ? (
        <p className="text-muted-foreground">Loading activity…</p>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground">No ownership changes yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map(change => {
            const name = castleByIndex.get(change.index)?.name ?? `Castle ${change.index}`;
            const previous = change.previousFaction;
            return (
              <li key={change.id.toString()}>
                <Link
                  {...castleMapLink(change.index)}
                  className="flex flex-col gap-1 p-4 text-sm transition-colors hover:bg-muted/50"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{name}</span>
                    <span className="text-muted-foreground">
                      {previous !== undefined ? (
                        <span className="inline-flex items-center gap-1">
                          <FactionMark name={previous} color={colorForFaction(previous, factionByName)} />
                          {previous}
                        </span>
                      ) : (
                        'Unclaimed'
                      )}
                      {' → '}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FactionMark
                        name={change.faction}
                        color={factionByName.get(change.faction)?.color ?? UNKNOWN_COLOR}
                      />
                      {change.faction}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span>{change.account || 'Unknown account'}</span>
                    <span>Strength {(change.relativeStrength * 100).toFixed(1)}%</span>
                    <span>Captured {formatTimestamp(change.capturedAt)}</span>
                    <span>Recorded {formatTimestamp(change.recordedAt)}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
