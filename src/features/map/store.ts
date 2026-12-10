import { create } from 'zustand';

type MapStore = {
  selectedCastleId: number | null;
  selectCastle: (id: number | null) => void;
};

export const useMapStore = create<MapStore>(set => ({
  selectedCastleId: null,
  selectCastle: id => set({ selectedCastleId: id }),
}));
