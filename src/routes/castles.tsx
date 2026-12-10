import { ClientOnly, Link, createFileRoute } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useSpacetimeDB, useTable } from 'spacetimedb/react';
import { tables } from '../module_bindings';
import { FactionMark } from '../components/faction-mark';
import { ThemeToggle } from '../components/theme-toggle';
import { UserMenu } from '../features/auth/user-menu';
import { useCastleDetails } from '../features/map/castle-details';
import { formatTimestamp, isStale, useNowMicros } from '../features/map/castle-status';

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

type SortKey = 'id' | 'name' | 'owner' | 'confidence' | 'confirmed';
type Sort = { key: SortKey; dir: 1 | -1 };

const inputClass = 'rounded-md border bg-background px-3 py-1.5 text-sm';

function CastleList() {
  const { isActive } = useSpacetimeDB();
  const [factions] = useTable(tables.faction);
  const [castles, castlesReady] = useTable(tables.castle);
  const [states] = useTable(tables.castleState);
  const { infoById, mapsById } = useCastleDetails();
  const nowMicros = useNowMicros();
  const [query, setQuery] = useState('');
  // 'all', 'unknown', or a faction id as a string.
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [staleOnly, setStaleOnly] = useState(false);
  const [sort, setSort] = useState<Sort>({ key: 'id', dir: 1 });

  const factionById = useMemo(
    () => new Map(factions.map(f => [f.id, f])),
    [factions]
  );
  const stateById = useMemo(
    () => new Map(states.map(s => [s.castleId, s])),
    [states]
  );

  // Everything a player might search for: names, notes, info, and map bonuses.
  const searchText = useMemo(() => {
    const out = new Map<number, string>();
    for (const c of castles) {
      const parts = [c.name, c.notes, infoById.get(c.id)];
      for (const m of mapsById.get(c.id) ?? []) parts.push(m.name, m.bonusText, ...m.tags);
      out.set(c.id, parts.filter(Boolean).join(' ').toLowerCase());
    }
    return out;
  }, [castles, infoById, mapsById]);

  const ownerName = (castleId: number) => {
    const ownerId = stateById.get(castleId)?.ownerFaction;
    return ownerId !== undefined ? factionById.get(ownerId)?.name.toLowerCase() ?? '' : '';
  };

  const sortValue = (castleId: number, castle: { name: string }, key: SortKey): string | number => {
    const state = stateById.get(castleId);
    switch (key) {
      case 'id': return castleId;
      case 'name': return castle.name.toLowerCase();
      case 'owner': return ownerName(castleId);
      case 'confidence': return state?.confidence ?? '';
      case 'confirmed': return state?.lastConfirmedAt ? Number(state.lastConfirmedAt.microsSinceUnixEpoch) : -1;
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = castles.filter(c => {
      const state = stateById.get(c.id);
      if (ownerFilter === 'unknown' && state?.ownerFaction !== undefined) return false;
      if (ownerFilter !== 'all' && ownerFilter !== 'unknown' && state?.ownerFaction !== Number(ownerFilter)) return false;
      if (staleOnly && !isStale(state?.lastConfirmedAt, nowMicros)) return false;
      if (q && !(searchText.get(c.id) ?? '').includes(q)) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      const av = sortValue(a.id, a, sort.key);
      const bv = sortValue(b.id, b, sort.key);
      if (av < bv) return -sort.dir;
      if (av > bv) return sort.dir;
      return a.id - b.id;
    });
  }, [castles, stateById, factionById, ownerFilter, staleOnly, nowMicros, query, searchText, sort]);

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
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-baseline gap-6">
          <h1 className="text-2xl font-semibold">PoE 2 Faction War</h1>
          <nav className="flex gap-4 text-sm">
            <Link to="/" className="text-muted-foreground hover:text-foreground">Map</Link>
            <Link to="/castles" className="font-medium">Castles</Link>
            <Link to="/activity" className="text-muted-foreground hover:text-foreground">Activity</Link>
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

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Search</span>
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Castle, map, bonus, tag, or info"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Owner</span>
          <select value={ownerFilter} onChange={e => setOwnerFilter(e.target.value)} className={inputClass}>
            <option value="all">All</option>
            <option value="unknown">Unknown</option>
            {factions.map(f => (
              <option key={f.id} value={String(f.id)}>{f.name}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-sm">
          <input type="checkbox" checked={staleOnly} onChange={e => setStaleOnly(e.target.checked)} />
          Stale only
        </label>
      </div>

      {!castlesReady ? (
        <p className="text-muted-foreground">Loading castles…</p>
      ) : castles.length === 0 ? (
        <p className="text-muted-foreground">No castles yet.</p>
      ) : (
        <>
          <p className="mb-2 text-xs text-muted-foreground">
            Showing {rows.length} of {castles.length}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  {sortHeader('id', '#')}
                  {sortHeader('name', 'Castle')}
                  {sortHeader('owner', 'Owner')}
                  {sortHeader('confidence', 'Confidence')}
                  {sortHeader('confirmed', 'Last confirmed')}
                  <th className="py-2 font-medium">Flags</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(castle => {
                  const state = stateById.get(castle.id);
                  const owner =
                    state?.ownerFaction !== undefined
                      ? factionById.get(state.ownerFaction)
                      : undefined;
                  const stale = isStale(state?.lastConfirmedAt, nowMicros);
                  return (
                    <tr key={castle.id} className="border-b">
                      <td className="py-2 pr-4 tabular-nums">{castle.id}</td>
                      <td className="py-2 pr-4">{castle.name}</td>
                      <td className="py-2 pr-4">
                        {owner ? (
                          <span className="inline-flex items-center gap-2">
                            <FactionMark name={owner.name} color={owner.color} />
                            {owner.name}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Unknown</span>
                        )}
                      </td>
                      <td className="py-2 pr-4 capitalize">{state?.confidence ?? '—'}</td>
                      <td className="py-2 pr-4">
                        {formatTimestamp(state?.lastConfirmedAt)}
                        {stale && <span className="ml-2 text-xs text-red-600">Stale</span>}
                      </td>
                      <td className="py-2 text-muted-foreground">
                        {state?.contested ? 'Contested ' : ''}
                        {state?.locked ? 'Locked' : ''}
                      </td>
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
