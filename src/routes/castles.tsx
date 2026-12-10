import { ClientOnly, Link, createFileRoute } from '@tanstack/react-router';
import { useMemo } from 'react';
import { useSpacetimeDB, useTable } from 'spacetimedb/react';
import { tables } from '../module_bindings';
import { FactionMark } from '../components/faction-mark';
import { ThemeToggle } from '../components/theme-toggle';
import { UserMenu } from '../features/auth/user-menu';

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

function CastleList() {
  const { isActive } = useSpacetimeDB();
  const [factions] = useTable(tables.faction);
  const [castles, castlesReady] = useTable(tables.castle);
  const [states] = useTable(tables.castleState);

  const factionById = useMemo(
    () => new Map(factions.map(f => [f.id, f])),
    [factions]
  );
  const stateById = useMemo(
    () => new Map(states.map(s => [s.castleId, s])),
    [states]
  );
  const rows = useMemo(
    () => [...castles].sort((a, b) => a.id - b.id),
    [castles]
  );

  return (
    <main className="mx-auto max-w-4xl p-6">
      <header className="mb-6 flex items-baseline justify-between">
        <div className="flex items-baseline gap-6">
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

      {!castlesReady ? (
        <p className="text-muted-foreground">Loading castles…</p>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground">No castles yet.</p>
      ) : (
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              <th className="py-2 pr-4 font-medium">#</th>
              <th className="py-2 pr-4 font-medium">Castle</th>
              <th className="py-2 pr-4 font-medium">Owner</th>
              <th className="py-2 pr-4 font-medium">Confidence</th>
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
                  <td className="py-2 text-muted-foreground">
                    {state?.contested ? 'Contested ' : ''}
                    {state?.locked ? 'Locked' : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </main>
  );
}
