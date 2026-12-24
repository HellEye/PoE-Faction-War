import { useMemo } from 'react';
import { useTable } from 'spacetimedb/react';
import { tables } from '../../module_bindings';
import type { Castle } from '../../module_bindings/types';
import { LEAGUE } from '../../lib/league';
import { computeFrontlineIndices } from './frontline';

export const UNKNOWN_COLOR = '#64748b';

export type LeagueCastle = Castle & { frontline: boolean };

// Castles and their state are keyed by API index. Every row is filtered to the current league.
export function useLeagueData() {
  const [factions, factionsReady] = useTable(tables.faction);
  const [castles, castlesReady] = useTable(tables.castle);
  const [states, statesReady] = useTable(tables.castleState);

  const leagueCastles = useMemo(() => castles.filter(c => c.league === LEAGUE), [castles]);
  const stateByIndex = useMemo(
    () => new Map(states.filter(s => s.league === LEAGUE).map(s => [s.index, s])),
    [states]
  );
  const frontlineIndices = useMemo(
    () => computeFrontlineIndices(leagueCastles, stateByIndex),
    [leagueCastles, stateByIndex]
  );
  const decoratedCastles = useMemo<LeagueCastle[]>(
    () => leagueCastles.map(c => ({ ...c, frontline: frontlineIndices.has(c.index) })),
    [leagueCastles, frontlineIndices]
  );
  const castleByIndex = useMemo(() => new Map(decoratedCastles.map(c => [c.index, c])), [decoratedCastles]);
  const factionByName = useMemo(() => new Map(factions.map(f => [f.name, f])), [factions]);

  return {
    factions,
    castles: decoratedCastles,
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
