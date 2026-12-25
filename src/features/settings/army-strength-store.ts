import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type ArmyStrengthStore = {
  // The user's own army power, in the same units as the estimate. Null when unset.
  armyStrength: number | null;
  setArmyStrength: (value: number | null) => void;
};

export const useArmyStrengthStore = create<ArmyStrengthStore>()(
  persist(
    set => ({
      armyStrength: null,
      setArmyStrength: value => set({ armyStrength: value }),
    }),
    {
      name: 'poe-faction-war:army-strength',
      version: 1,
    }
  )
);
