import { SETTING_OPTIONS, type UserSettings, useSettingsStore } from './settings-store';

const SETTING_ROWS: { key: keyof UserSettings; title: string }[] = [
  { key: 'strengthRings', title: 'Strength rings' },
  { key: 'links', title: 'Links' },
  { key: 'underAttackRings', title: 'Under attack rings' },
];

export function SettingsPanel() {
  return (
    <div className="flex flex-col gap-4">
      {SETTING_ROWS.map(row => (
        <SettingRow key={row.key} settingKey={row.key} title={row.title} />
      ))}
    </div>
  );
}

function SettingRow({ settingKey, title }: { settingKey: keyof UserSettings; title: string }) {
  const value = useSettingsStore(s => s[settingKey]);
  const setSetting = useSettingsStore(s => s.setSetting);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-medium">{title}</h3>
      <div role="radiogroup" aria-label={title} className="grid grid-flow-col auto-cols-fr rounded-md border text-xs">
        {SETTING_OPTIONS[settingKey].map(option => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setSetting(settingKey, option.value)}
              className={`px-2 py-1.5 first:rounded-l-md last:rounded-r-md ${
                selected ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
