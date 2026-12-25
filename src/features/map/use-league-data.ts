import { useMemo } from 'react';
import type { Castle } from '../../module_bindings/types';
import { useActiveLeague } from '../league/use-active-league';
import { useLeagueDataStore } from '../data/league-data-store';
import { computeFrontlineIndices } from './frontline';
import type { StrengthPoint } from './strength-trend';

export const UNKNOWN_COLOR = '#64748b';

export type LeagueCastle = Castle & { frontline: boolean };

// Castles and their state are keyed by API index. Every row is filtered to the current league.
export function useLeagueData() {
  const factions = useLeagueDataStore(s => s.factions);
  const castles = useLeagueDataStore(s => s.castles);
  const states = useLeagueDataStore(s => s.states);
  const samples = useLeagueDataStore(s => s.samples);
  const ready = useLeagueDataStore(s => s.loaded);
  const { name: leagueName } = useActiveLeague();

  const leagueCastles = useMemo(() => castles.filter(c => c.league === leagueName), [castles, leagueName]);
  const stateByIndex = useMemo(
    () => new Map(states.filter(s => s.league === leagueName).map(s => [s.index, s])),
    [states, leagueName]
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
  // Sample history per castle, oldest first. Used for strength trends.
  const samplesByIndex = useMemo(() => {
    const byIndex = new Map<number, StrengthPoint[]>();
    for (const sample of samples) {
      if (sample.league !== leagueName) continue;
      const points = byIndex.get(sample.index) ?? [];
      points.push({ atMicros: Number(sample.sampledAt.microsSinceUnixEpoch), strength: sample.relativeStrength });
      byIndex.set(sample.index, points);
    }
    for (const points of byIndex.values()) points.sort((a, b) => a.atMicros - b.atMicros);
    return byIndex;
  }, [samples, leagueName]);

  return {
    factions,
    castles: decoratedCastles,
    castleByIndex,
    stateByIndex,
    factionByName,
    samplesByIndex,
    ready,
  };
}

export function colorForFaction(name: string | undefined, factionByName: ReadonlyMap<string, { color: string }>): string {
  if (name === undefined) return UNKNOWN_COLOR;
  return factionByName.get(name)?.color ?? UNKNOWN_COLOR;
}
