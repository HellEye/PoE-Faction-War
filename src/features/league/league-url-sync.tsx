import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useLeaguePreferenceStore } from './league-preference-store';
import { parseLeagueKey } from '../../lib/league.ts';

/** Adds the saved league to the URL when it is missing or invalid, so every page URL is shareable. */
export function LeagueUrlSync() {
  const { league } = useSearch({ from: '__root__' });
  const preferredKey = useLeaguePreferenceStore(s => s.leagueKey);
  const navigate = useNavigate();

  useEffect(() => {
    if (parseLeagueKey(league)) return;
    navigate({ to: '.', search: prev => ({ ...prev, league: preferredKey }), replace: true });
  }, [league, preferredKey, navigate]);

  return null;
}
