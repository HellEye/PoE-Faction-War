import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type FactionSelectionStore = {
  // Name of the user's own faction, matching `Faction.name` from the API. Null when unset.
  ownFaction: string | null;
  setOwnFaction: (name: string | null) => void;
};

export const useFactionSelectionStore = create<FactionSelectionStore>()(
  persist(
    set => ({
      ownFaction: null,
      setOwnFaction: name => set({ ownFaction: name }),
    }),
    {
      name: 'poe-faction-war:own-faction',
      version: 1,
    }
  )
);
