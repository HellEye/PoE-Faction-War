import { create } from 'zustand';
import type {
  Castle,
  CastleState,
  CastleStrengthSample,
  Faction,
  OwnershipChange,
} from '../../module_bindings/types';

export type LeagueDataSnapshot = {
  factions: readonly Faction[];
  castles: readonly Castle[];
  states: readonly CastleState[];
  samples: readonly CastleStrengthSample[];
  changes: readonly OwnershipChange[];
};

type LeagueDataStore = LeagueDataSnapshot & {
  // Sticky: once the first sync lands, it stays true so reconnects don't flash loading states.
  loaded: boolean;
  // Time of the most recent successful API poll, in ms since the Unix epoch. Null until the first poll lands.
  lastSuccessAtMs: number | null;
  setSnapshot: (snapshot: LeagueDataSnapshot, synced: boolean) => void;
  setLastSuccessAtMs: (ms: number | null) => void;
};

export const useLeagueDataStore = create<LeagueDataStore>(set => ({
  factions: [],
  castles: [],
  states: [],
  samples: [],
  changes: [],
  loaded: false,
  lastSuccessAtMs: null,
  setSnapshot: (snapshot, synced) =>
    set(state => ({ ...snapshot, loaded: state.loaded || synced })),
  setLastSuccessAtMs: lastSuccessAtMs => set({ lastSuccessAtMs }),
}));
