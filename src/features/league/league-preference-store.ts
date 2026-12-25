import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_LEAGUE_KEY, type LeagueKey } from '../../lib/league';

type LeaguePreferenceStore = {
  // Last league chosen in the header. Used when a URL has no valid `league` param.
  leagueKey: LeagueKey;
  setLeagueKey: (key: LeagueKey) => void;
};

export const useLeaguePreferenceStore = create<LeaguePreferenceStore>()(
  persist(
    set => ({
      leagueKey: DEFAULT_LEAGUE_KEY,
      setLeagueKey: key => set({ leagueKey: key }),
    }),
    {
      name: 'poe-faction-war:league',
      version: 1,
    }
  )
);
