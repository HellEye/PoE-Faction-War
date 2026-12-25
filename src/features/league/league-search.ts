import { DEFAULT_LEAGUE_KEY, parseLeagueKey, type LeagueKey } from '../../lib/league.ts';

/** Search params accepted by every route. `league` is the short key, e.g. `hc`. */
export type LeagueSearch = { league?: LeagueKey };

export function validateLeagueSearch(search: Record<string, unknown>): LeagueSearch {
  const league = parseLeagueKey(search.league);
  return league ? { league } : {};
}

/**
 * The URL wins. Without a valid URL param, the saved preference applies, then the default league.
 * Takes raw values: child routes can pass unknown search values through unvalidated.
 */
export function resolveLeagueKey(urlValue: unknown, preferredValue: unknown): LeagueKey {
  return parseLeagueKey(urlValue) ?? parseLeagueKey(preferredValue) ?? DEFAULT_LEAGUE_KEY;
}
