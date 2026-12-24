import { useEffect } from 'react';
import { useTable } from 'spacetimedb/react';
import { tables } from '../../module_bindings';
import { LEAGUE } from '../../lib/league';
import { useLeagueDataStore } from './league-data-store';

// Mounted once at the app root so subscriptions live for the whole session.
// Pages read from the store, so navigating between them doesn't unsubscribe and resubscribe.
export function LeagueDataSync() {
  const [factions, factionsReady] = useTable(tables.faction);
  const [castles, castlesReady] = useTable(tables.castle);
  const [states, statesReady] = useTable(tables.castleState);
  const [samples, samplesReady] = useTable(tables.castleStrengthSample);
  const [changes, changesReady] = useTable(tables.ownershipChange);
  const [leagues, leaguesReady] = useTable(tables.league);
  const setSnapshot = useLeagueDataStore(s => s.setSnapshot);
  const setLastSuccessAtMs = useLeagueDataStore(s => s.setLastSuccessAtMs);

  const synced = factionsReady && castlesReady && statesReady && samplesReady && changesReady;

  useEffect(() => {
    setSnapshot({ factions, castles, states, samples, changes }, synced);
  }, [factions, castles, states, samples, changes, synced, setSnapshot]);

  const lastSuccessAt = leagues.find(l => l.name === LEAGUE)?.lastSuccessAt;
  const lastSuccessAtMs = lastSuccessAt ? Number(lastSuccessAt.microsSinceUnixEpoch / 1000n) : null;
  useEffect(() => {
    if (leaguesReady) setLastSuccessAtMs(lastSuccessAtMs);
  }, [lastSuccessAtMs, leaguesReady, setLastSuccessAtMs]);

  return null;
}
