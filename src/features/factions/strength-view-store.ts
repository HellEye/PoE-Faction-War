import { create } from 'zustand';

type StrengthViewStore = {
  frontlineOnly: boolean;
  setFrontlineOnly: (frontlineOnly: boolean) => void;
};

export const useStrengthViewStore = create<StrengthViewStore>(set => ({
  frontlineOnly: false,
  setFrontlineOnly: frontlineOnly => set({ frontlineOnly }),
}));
