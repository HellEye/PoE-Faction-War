import { ClientOnly, createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FactionMark } from '../components/faction-mark';
import { SiteHeader } from '../components/site-header';
import { useActiveLeague } from '../features/league/use-active-league';
import { formatTimestamp } from '../features/map/castle-status';
import { castleMapLink } from '../features/map/castle-link';
import { colorForFaction, UNKNOWN_COLOR, useLeagueData } from '../features/map/use-league-data';
import { useTable } from 'spacetimedb/react';
import { tables } from '../module_bindings';

const PAGE_SIZE = 25;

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
  const { factionByName, castleByIndex, ready: castlesReady } = useLeagueData();
  const { name: leagueName } = useActiveLeague();
  // Only this page reads ownership changes, so it subscribes here rather than at app root.
  const [changes, changesReady] = useTable(tables.ownershipChange);
  const ready = castlesReady && changesReady;

  const rows = useMemo(
    () =>
      changes
        .filter(c => c.league === leagueName)
        .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)),
    [changes, leagueName]
  );

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const visible = rows.slice(0, visibleCount);
  const hasMore = visibleCount < rows.length;
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Re-observing after each page means a sentinel still in view after a load triggers the next one.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setVisibleCount(count => count + PAGE_SIZE);
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, visibleCount]);

  return (
    <main className="mx-auto max-w-4xl p-6">
      <SiteHeader current="activity" />

      {!ready ? (
        <p className="text-muted-foreground">Loading activity…</p>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground">No ownership changes yet.</p>
      ) : (
        <>
          <ul className="divide-y rounded-lg border">
            {visible.map(change => {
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
          {hasMore && (
            <div className="mt-4 flex flex-col items-center gap-2 text-sm text-muted-foreground">
              <div ref={sentinelRef} aria-hidden="true" />
              <span>
                Showing {visible.length} of {rows.length}
              </span>
              <button
                type="button"
                onClick={() => setVisibleCount(count => count + PAGE_SIZE)}
                className="rounded-md border px-3 py-1.5 hover:bg-muted hover:text-foreground"
              >
                Load more
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
