import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { SiteHeader } from '../components/site-header';
import { FactionMark } from '../components/faction-mark';
import { colorForFaction, useLeagueData } from '../features/map/use-league-data';
import { formatFlags, formatTimestamp, isBloodMoon, isUnderAttack } from '../features/map/castle-status';
import { CastleLink } from '../features/map/castle-link';

export const Route = createFileRoute('/castles')({
  component: CastlesPage,
});

function CastlesPage() {
  return (
    <ClientOnly fallback={<p className="p-8 text-muted-foreground">Loading…</p>}>
      <CastleList />
    </ClientOnly>
  );
}

type SortKey = 'index' | 'name' | 'owner' | 'strength' | 'captured';
type Sort = { key: SortKey; dir: 1 | -1 };

const inputClass = 'rounded-md border bg-background px-3 py-1.5 text-sm';

function CastleList() {
  const { factions, castles, stateByIndex, factionByName, ready } = useLeagueData();
  const [query, setQuery] = useState('');
  // 'all', 'unknown', or a faction name.
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [sort, setSort] = useState<Sort>({ key: 'index', dir: 1 });

  const sortValue = (index: number, name: string, key: SortKey): string | number => {
    const state = stateByIndex.get(index);
    switch (key) {
      case 'index': return index;
      case 'name': return name.toLowerCase();
      case 'owner': return state?.faction.toLowerCase() ?? '';
      case 'strength': return state?.relativeStrength ?? -1;
      case 'captured': return state ? Number(state.capturedAt.microsSinceUnixEpoch) : -1;
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = castles.filter(c => {
      const state = stateByIndex.get(c.index);
      if (ownerFilter === 'unknown' && state !== undefined) return false;
      if (ownerFilter !== 'all' && ownerFilter !== 'unknown' && state?.faction !== ownerFilter) return false;
      if (flaggedOnly && (state?.flags.length ?? 0) === 0) return false;
      if (q && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      const av = sortValue(a.index, a.name, sort.key);
      const bv = sortValue(b.index, b.name, sort.key);
      if (av < bv) return -sort.dir;
      if (av > bv) return sort.dir;
      return a.index - b.index;
    });
  }, [castles, stateByIndex, ownerFilter, flaggedOnly, query, sort]);

  const toggleSort = (key: SortKey) =>
    setSort(s => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  const sortHeader = (key: SortKey, label: string) => {
    const active = sort.key === key;
    return (
      <th className="py-2 pr-4 font-medium" aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={`hover:text-foreground ${active ? 'text-foreground' : ''}`}
        >
          {label}
          {active ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
        </button>
      </th>
    );
  };

  return (
    <main className="mx-auto max-w-6xl p-6">
      <SiteHeader current="castles" />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Search</span>
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Castle name"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Owner</span>
          <select value={ownerFilter} onChange={e => setOwnerFilter(e.target.value)} className={inputClass}>
            <option value="all">All</option>
            <option value="unknown">Unknown</option>
            {factions.map(f => (
              <option key={f.name} value={f.name}>{f.name}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-sm">
          <input type="checkbox" checked={flaggedOnly} onChange={e => setFlaggedOnly(e.target.checked)} />
          Flagged only
        </label>
      </div>

      {!ready ? (
        <p className="text-muted-foreground">Loading castles…</p>
      ) : castles.length === 0 ? (
        <p className="text-muted-foreground">No castles yet.</p>
      ) : (
        <>
          <p className="mb-2 text-xs text-muted-foreground">
            Showing {rows.length} of {castles.length}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  {sortHeader('index', '#')}
                  {sortHeader('name', 'Castle')}
                  {sortHeader('owner', 'Owner')}
                  <th className="py-2 pr-4 font-medium">Account</th>
                  {sortHeader('strength', 'Strength')}
                  <th className="py-2 pr-4 font-medium">Commanders</th>
                  {sortHeader('captured', 'Captured')}
                  <th className="py-2 font-medium">Flags</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(castle => {
                  const state = stateByIndex.get(castle.index);
                  const flags = state?.flags ?? [];
                  const flagText = [
                    isUnderAttack(flags) && 'Under attack',
                    isBloodMoon(flags) && 'Blood moon',
                  ].filter(Boolean).join(', ');
                  return (
                    <tr key={castle.index} className="border-b">
                      <td className="py-2 pr-4 tabular-nums">{castle.index}</td>
                      <td className="py-2 pr-4">
                        <CastleLink castleId={castle.index} className="hover:underline">
                          {castle.name}
                        </CastleLink>
                      </td>
                      <td className="py-2 pr-4">
                        {state ? (
                          <span className="inline-flex items-center gap-2">
                            <FactionMark
                              name={state.faction}
                              color={colorForFaction(state.faction, factionByName)}
                            />
                            {state.faction}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Unknown</span>
                        )}
                      </td>
                      <td className="py-2 pr-4">{state?.account || '—'}</td>
                      <td className="py-2 pr-4 tabular-nums">
                        {state ? `${(state.relativeStrength * 100).toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2 pr-4 tabular-nums">{state?.commanders ?? '—'}</td>
                      <td className="py-2 pr-4">{formatTimestamp(state?.capturedAt)}</td>
                      <td className="py-2 text-muted-foreground">{flagText || formatFlags(flags)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && <p className="mt-4 text-muted-foreground">No castles match these filters.</p>}
        </>
      )}
    </main>
  );
}
