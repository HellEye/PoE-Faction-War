import { create } from 'zustand';

type PanelStore = {
  openPanelIds: Record<string, boolean>;
  setPanelOpen: (id: string, open: boolean) => void;
  togglePanel: (id: string) => void;
};

export const usePanelStore = create<PanelStore>(set => ({
  openPanelIds: {},
  setPanelOpen: (id, open) => set(state => ({ openPanelIds: { ...state.openPanelIds, [id]: open } })),
  togglePanel: id => set(state => ({ openPanelIds: { ...state.openPanelIds, [id]: !state.openPanelIds[id] } })),
}));
