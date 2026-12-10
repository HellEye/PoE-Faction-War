import { useState, type FormEvent } from 'react';
import { useReducer, useTable } from 'spacetimedb/react';
import { reducers, tables } from '../../module_bindings';
import { Button } from '../../../components/ui/button';

export function ConfigPanel() {
  const [configs, configReady] = useTable(tables.consensusConfig);
  const [tiers, tiersReady] = useTable(tables.trustTierWeight);

  if (!configReady || !tiersReady) return <p className="text-muted-foreground">Loading…</p>;

  const config = configs[0];
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Consensus</h2>
        {config ? (
          <ConfigForm key={`${config.quorum}-${config.ttlHours}-${config.marginRatio}-${config.maxVoteShare}-${config.reportsPerMinute}`} config={config} />
        ) : (
          <p className="text-muted-foreground">No config found.</p>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Trust tier weights</h2>
        <p className="text-sm text-muted-foreground">
          Base vote weight for each tier. A user's override replaces their tier weight.
        </p>
        <ul className="divide-y rounded-lg border">
          {[...tiers]
            .sort((a, b) => a.weight - b.weight)
            .map(tier => (
              <TierRow key={tier.tier} tier={tier.tier} weight={tier.weight} />
            ))}
        </ul>
      </section>
    </div>
  );
}

type ConfigValues = {
  quorum: number;
  ttlHours: number;
  marginRatio: number;
  maxVoteShare: number;
  reportsPerMinute: number;
};

function ConfigForm({ config }: { config: ConfigValues }) {
  const [values, setValues] = useState<ConfigValues>(config);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const update = useReducer(reducers.adminUpdateConfig);

  const set = (key: keyof ConfigValues) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues(v => ({ ...v, [key]: Number(e.target.value) }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    update(values)
      .then(() => setSaved(true))
      .catch(err => setError(String(err)));
  };

  return (
    <form onSubmit={submit} className="grid max-w-lg grid-cols-2 gap-3 text-sm">
      <Field label="Quorum (weighted votes)">
        <input type="number" step="any" min={1} value={values.quorum} onChange={set('quorum')} className={inputClass} />
      </Field>
      <Field label="Report TTL (hours)">
        <input type="number" step="any" min={1} value={values.ttlHours} onChange={set('ttlHours')} className={inputClass} />
      </Field>
      <Field label="Margin ratio">
        <input type="number" step="any" min={0} value={values.marginRatio} onChange={set('marginRatio')} className={inputClass} />
      </Field>
      <Field label="Max vote share (of quorum)">
        <input type="number" step="any" min={0} max={1} value={values.maxVoteShare} onChange={set('maxVoteShare')} className={inputClass} />
      </Field>
      <Field label="Report changes per minute (per user)">
        <input type="number" step="1" min={1} value={values.reportsPerMinute} onChange={set('reportsPerMinute')} className={inputClass} />
      </Field>
      <div className="col-span-2 flex items-center gap-3">
        <Button type="submit" size="sm">Save config</Button>
        {saved && <span className="text-green-600">Saved</span>}
        {error && <span className="text-red-600">{error}</span>}
      </div>
    </form>
  );
}

function TierRow({ tier, weight }: { tier: string; weight: number }) {
  const [value, setValue] = useState(String(weight));
  const [error, setError] = useState<string | null>(null);
  const setWeight = useReducer(reducers.adminSetTierWeight);

  const save = () => {
    setError(null);
    setWeight({ tier, weight: Number(value) }).catch(err => setError(String(err)));
  };

  return (
    <li className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
      <span className="font-medium capitalize">{tier}</span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          step="any"
          min={0}
          value={value}
          onChange={e => setValue(e.target.value)}
          className="w-24 rounded-md border bg-background px-2 py-1"
        />
        <Button size="sm" variant="outline" onClick={save} disabled={Number(value) === weight}>
          Save
        </Button>
        {error && <span className="text-red-600">{error}</span>}
      </div>
    </li>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

const inputClass = 'rounded-md border bg-background px-3 py-1.5';
