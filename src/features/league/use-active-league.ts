import { useSearch } from '@tanstack/react-router';
import { leagueByKey, type League } from '../../lib/league.ts';
import { useLeaguePreferenceStore } from './league-preference-store';
import { resolveLeagueKey } from './league-search';

/** The league shown on every page. The URL param wins, then the saved preference. */
export function useActiveLeague(): League {
  const { league } = useSearch({ from: '__root__' });
  const preferredKey = useLeaguePreferenceStore(s => s.leagueKey);
  return leagueByKey(resolveLeagueKey(league, preferredKey));
}
