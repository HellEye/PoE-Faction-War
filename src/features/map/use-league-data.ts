import { useMemo } from 'react';
import { useTable } from 'spacetimedb/react';
import { tables } from '../../module_bindings';
import { LEAGUE } from '../../lib/league';

export const UNKNOWN_COLOR = '#64748b';

// Castles and their state are keyed by API index. Every row is filtered to the current league.
export function useLeagueData() {
  const [factions, factionsReady] = useTable(tables.faction);
  const [castles, castlesReady] = useTable(tables.castle);
  const [states, statesReady] = useTable(tables.castleState);

  const leagueCastles = useMemo(() => castles.filter(c => c.league === LEAGUE), [castles]);
  const castleByIndex = useMemo(() => new Map(leagueCastles.map(c => [c.index, c])), [leagueCastles]);
  const stateByIndex = useMemo(
    () => new Map(states.filter(s => s.league === LEAGUE).map(s => [s.index, s])),
    [states]
  );
  const factionByName = useMemo(() => new Map(factions.map(f => [f.name, f])), [factions]);

  return {
    factions,
    castles: leagueCastles,
    castleByIndex,
    stateByIndex,
    factionByName,
    ready: factionsReady && castlesReady && statesReady,
  };
}

export function colorForFaction(name: string | undefined, factionByName: Map<string, { color: string }>): string {
  if (name === undefined) return UNKNOWN_COLOR;
  return factionByName.get(name)?.color ?? UNKNOWN_COLOR;
}
