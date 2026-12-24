import { useEffect } from 'react';
import { useTable } from 'spacetimedb/react';
import { tables } from '../../module_bindings';
import { useLeagueDataStore } from './league-data-store';

// Mounted once at the app root so subscriptions live for the whole session.
// Pages read from the store, so navigating between them doesn't unsubscribe and resubscribe.
export function LeagueDataSync() {
  const [factions, factionsReady] = useTable(tables.faction);
  const [castles, castlesReady] = useTable(tables.castle);
  const [states, statesReady] = useTable(tables.castleState);
  const [samples, samplesReady] = useTable(tables.castleStrengthSample);
  const [changes, changesReady] = useTable(tables.ownershipChange);
  const setSnapshot = useLeagueDataStore(s => s.setSnapshot);

  const synced = factionsReady && castlesReady && statesReady && samplesReady && changesReady;

  useEffect(() => {
    setSnapshot({ factions, castles, states, samples, changes }, synced);
  }, [factions, castles, states, samples, changes, synced, setSnapshot]);

  return null;
}
