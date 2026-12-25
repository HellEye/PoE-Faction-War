import { useEffect } from 'react';
import { useTable } from 'spacetimedb/react';
import { tables } from '../../module_bindings';
import { useActiveLeague } from '../league/use-active-league';
import { useLeagueDataStore } from './league-data-store';

// Mounted once at the app root so subscriptions live for the whole session.
// Pages read from the store, so navigating between them doesn't unsubscribe and resubscribe.
export function LeagueDataSync() {
  const [factions, factionsReady] = useTable(tables.faction);
  const [castles, castlesReady] = useTable(tables.castle);
  const [states, statesReady] = useTable(tables.castleState);
  const [samples, samplesReady] = useTable(tables.castleStrengthSample);
  const [leagues, leaguesReady] = useTable(tables.league);
  const activeLeague = useActiveLeague();
  const setSnapshot = useLeagueDataStore(s => s.setSnapshot);
  const setLastSuccessAtMs = useLeagueDataStore(s => s.setLastSuccessAtMs);

  const synced = factionsReady && castlesReady && statesReady && samplesReady;

  useEffect(() => {
    setSnapshot({ factions, castles, states, samples }, synced);
  }, [factions, castles, states, samples, synced, setSnapshot]);

  const lastSuccessAt = leagues.find(l => l.name === activeLeague.name)?.lastSuccessAt;
  const lastSuccessAtMs = lastSuccessAt ? Number(lastSuccessAt.microsSinceUnixEpoch / 1000n) : null;
  useEffect(() => {
    if (leaguesReady) setLastSuccessAtMs(lastSuccessAtMs);
  }, [lastSuccessAtMs, leaguesReady, setLastSuccessAtMs]);

  return null;
}
