import { useNavigate } from '@tanstack/react-router';
import { LEAGUES, parseLeagueKey } from '../../lib/league';
import { useActiveLeague } from './use-active-league';
import { useLeaguePreferenceStore } from './league-preference-store';

/** Switches the league: saves it as the preference and puts it in the URL. */
export function LeagueSelect() {
  const active = useActiveLeague();
  const navigate = useNavigate();
  const setLeagueKey = useLeaguePreferenceStore(s => s.setLeagueKey);

  return (
    <select
      aria-label="League"
      value={active.key}
      onChange={e => {
        const key = parseLeagueKey(e.target.value);
        if (!key) return;
        setLeagueKey(key);
        navigate({ to: '.', search: prev => ({ ...prev, league: key }) });
      }}
      className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
    >
      {LEAGUES.map(league => (
        <option key={league.key} value={league.key}>
          {league.name}
        </option>
      ))}
    </select>
  );
}
