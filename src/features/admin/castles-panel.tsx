import { useMemo, useState } from 'react';
import { useTable } from 'spacetimedb/react';
import { tables } from '../../module_bindings';
import { CastleEditor } from './castle-editor';

export function CastlesPanel() {
  const [castles, castlesReady] = useTable(tables.castle);
  const [states, statesReady] = useTable(tables.castleState);
  const [factions, factionsReady] = useTable(tables.faction);
  const [infos, infosReady] = useTable(tables.castleInfo);
  const [maps, mapsReady] = useTable(tables.castleMap);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState('');

  const ready = castlesReady && statesReady && factionsReady && infosReady && mapsReady;

  const sorted = useMemo(
    () => [...castles].sort((a, b) => a.id - b.id),
    [castles],
  );
  const filtered = sorted.filter(c =>
    c.name.toLowerCase().includes(filter.trim().toLowerCase()) || String(c.id) === filter.trim(),
  );

  if (!ready) return <p className="text-muted-foreground">Loading…</p>;

  const selected = sorted.find(c => c.id === selectedId) ?? null;

  return (
    <div className="grid gap-6 md:grid-cols-[16rem_1fr]">
      <aside className="flex flex-col gap-2">
        <input
          value={filter}
          onChange={e => setFilter(e.target.value)}
          placeholder="Filter by name or id"
          className="rounded-md border bg-background px-3 py-1.5 text-sm"
        />
        <ul className="max-h-[70vh] divide-y overflow-y-auto rounded-lg border text-sm">
          {filtered.map(c => {
            const state = states.find(s => s.castleId === c.id);
            const owner = factions.find(f => f.id === state?.ownerFaction);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left ${
                    selectedId === c.id ? 'bg-muted' : 'hover:bg-muted/50'
                  }`}
                >
                  <span className="truncate">{c.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{owner?.name ?? 'none'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {selected ? (
        <CastleEditor
          key={selected.id}
          castle={selected}
          state={states.find(s => s.castleId === selected.id) ?? null}
          info={infos.find(i => i.castleId === selected.id)?.info ?? ''}
          factions={factions}
          maps={maps.filter(m => m.castleId === selected.id)}
        />
      ) : (
        <p className="text-muted-foreground">Select a castle to edit.</p>
      )}
    </div>
  );
}
