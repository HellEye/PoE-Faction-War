import { useMemo } from 'react';
import { useTable } from 'spacetimedb/react';
import { tables } from '../../module_bindings';

export type CastleMapEntry = { id: bigint; castleId: number; name: string; bonusText: string; tags: string[]; sort: number };

// Public bonus and info text per castle, shared by the map panel and the castles list.
export function useCastleDetails() {
  const [infos, infosReady] = useTable(tables.castleInfo);
  const [maps, mapsReady] = useTable(tables.castleMap);

  const infoById = useMemo(() => new Map(infos.map(i => [i.castleId, i.info])), [infos]);
  const mapsById = useMemo(() => {
    const grouped = new Map<number, CastleMapEntry[]>();
    for (const m of maps) {
      const list = grouped.get(m.castleId) ?? [];
      list.push(m);
      grouped.set(m.castleId, list);
    }
    for (const list of grouped.values()) list.sort((a, b) => a.sort - b.sort);
    return grouped;
  }, [maps]);

  return { infoById, mapsById, ready: infosReady && mapsReady };
}

export function CastleDetails({ info, maps }: { info?: string; maps: readonly CastleMapEntry[] }) {
  if (!info && maps.length === 0) return null;
  return (
    <div className="mt-4 flex flex-col gap-3 border-t pt-4">
      {info && <p className="whitespace-pre-line text-sm">{info}</p>}
      {maps.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Maps</h3>
          <ul className="flex flex-col gap-2">
            {maps.map(m => (
              <li key={m.id.toString()} className="rounded-md border px-3 py-2">
                <div className="font-medium">{m.name}</div>
                {m.bonusText && <div className="text-muted-foreground">{m.bonusText}</div>}
                {m.tags.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {m.tags.map(tag => (
                      <span key={tag} className="rounded bg-muted px-1.5 py-0.5 text-xs">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
