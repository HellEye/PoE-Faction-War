// Each league has its own castles and ownership. `name` is the full API league name, as it
// appears in the endpoint path. `key` is the short form used in the `league` URL param.
export const LEAGUES = [
  { key: 'trade', name: 'Conquerors of Wraeclast' },
  { key: 'hc', name: 'HC Conquerors of Wraeclast' },
  { key: 'ssf', name: 'SSF Conquerors of Wraeclast' },
  { key: 'hcssf', name: 'HC SSF Conquerors of Wraeclast' },
] as const;

export type League = (typeof LEAGUES)[number];
export type LeagueKey = League['key'];

export const DEFAULT_LEAGUE_KEY: LeagueKey = 'trade';

/** Returns the league key for a URL param or stored value, or undefined when it doesn't match a league. */
export function parseLeagueKey(value: unknown): LeagueKey | undefined {
  return LEAGUES.find(league => league.key === value)?.key;
}

export function leagueByKey(key: LeagueKey): League {
  return LEAGUES.find(league => league.key === key) ?? LEAGUES[0];
}
