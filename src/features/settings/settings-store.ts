import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Where a map element is shown: never, only on frontline castles, or everywhere. */
export type VisibilityMode = 'hidden' | 'frontline' | 'always';

export type UserSettings = {
  strengthRings: VisibilityMode;
  links: VisibilityMode;
};

export const DEFAULT_SETTINGS: UserSettings = {
  strengthRings: 'frontline',
  links: 'always',
};

// Labels differ per setting: links are faded rather than hidden when set to 'hidden'.
export const SETTING_OPTIONS: Record<keyof UserSettings, { value: VisibilityMode; label: string }[]> = {
  strengthRings: [
    { value: 'hidden', label: 'Hide' },
    { value: 'frontline', label: 'Frontline only' },
    { value: 'always', label: 'Always' },
  ],
  links: [
    { value: 'hidden', label: 'Fade all' },
    { value: 'frontline', label: 'Frontline only' },
    { value: 'always', label: 'Always' },
  ],
};

type SettingsStore = UserSettings & {
  setSetting: <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => void;
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    set => ({
      ...DEFAULT_SETTINGS,
      setSetting: (key, value) => set({ [key]: value } as Pick<UserSettings, typeof key>),
    }),
    {
      name: 'poe-faction-war:settings',
      version: 1,
    }
  )
);
