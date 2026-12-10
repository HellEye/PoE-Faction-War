import { useState, type FormEvent, type ChangeEvent } from 'react';
import { useReducer } from 'spacetimedb/react';
import { reducers } from '../../module_bindings';
import { Button } from '../../../components/ui/button';

type Castle = { id: number; name: string; x: number; y: number; influenceRadius?: number; notes: string };
type State = {
  castleId: number;
  ownerFaction?: number;
  confidence: string;
  locked: boolean;
  contested: boolean;
};
type Faction = { id: number; name: string };
type CastleMap = { id: bigint; castleId: number; name: string; bonusText: string; tags: string[]; sort: number };

export function CastleEditor({
  castle,
  state,
  info,
  factions,
  maps,
}: {
  castle: Castle;
  state: State | null;
  info: string;
  factions: readonly Faction[];
  maps: CastleMap[];
}) {
  return (
    <div className="flex flex-col gap-8">
      <CastleDetails castle={castle} />
      <OwnerSection castle={castle} state={state} factions={factions} />
      <InfoSection castle={castle} info={info} />
      <MapsSection castle={castle} maps={maps} />
    </div>
  );
}

function ErrorText({ error }: { error: string | null }) {
  return error ? <span className="text-sm text-red-600">{error}</span> : null;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-medium">{title}</h2>
      {children}
    </section>
  );
}

const inputClass = 'rounded-md border bg-background px-3 py-1.5 text-sm';

function CastleDetails({ castle }: { castle: Castle }) {
  const [form, setForm] = useState({
    name: castle.name,
    x: String(castle.x),
    y: String(castle.y),
    radius: castle.influenceRadius === undefined ? '' : String(castle.influenceRadius),
    notes: castle.notes,
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const update = useReducer(reducers.adminUpdateCastle);

  const set = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [key]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    update({
      id: castle.id,
      name: form.name,
      x: Number(form.x),
      y: Number(form.y),
      notes: form.notes,
      influenceRadius: form.radius === '' ? undefined : Number(form.radius),
    })
      .then(() => setSaved(true))
      .catch(err => setError(String(err)));
  };

  return (
    <Section title={`Details (#${castle.id})`}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3 text-sm">
        <label className="col-span-2 flex flex-col gap-1">
          <span className="text-muted-foreground">Name</span>
          <input className={inputClass} value={form.name} onChange={set('name')} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground">X</span>
          <input type="number" step="any" className={inputClass} value={form.x} onChange={set('x')} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground">Y</span>
          <input type="number" step="any" className={inputClass} value={form.y} onChange={set('y')} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground">Influence radius (blank for none)</span>
          <input type="number" step="any" className={inputClass} value={form.radius} onChange={set('radius')} />
        </label>
        <label className="col-span-2 flex flex-col gap-1">
          <span className="text-muted-foreground">Notes</span>
          <textarea rows={2} className={inputClass} value={form.notes} onChange={set('notes')} />
        </label>
        <div className="col-span-2 flex items-center gap-3">
          <Button type="submit" size="sm">Save details</Button>
          {saved && <span className="text-sm text-green-600">Saved</span>}
          <ErrorText error={error} />
        </div>
      </form>
    </Section>
  );
}

function OwnerSection({ castle, state, factions }: { castle: Castle; state: State | null; factions: readonly Faction[] }) {
  const [factionId, setFactionId] = useState(state?.ownerFaction === undefined ? '' : String(state.ownerFaction));
  const [confidence, setConfidence] = useState(state?.confidence ?? 'admin');
  const [locked, setLocked] = useState(state?.locked ?? false);
  const [steps, setSteps] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const setOwner = useReducer(reducers.adminSetCastleOwner);
  const revert = useReducer(reducers.adminRevertCastle);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setOwner({
      castleId: castle.id,
      factionId: factionId === '' ? undefined : Number(factionId),
      confidence,
      locked,
    })
      .then(() => setSaved(true))
      .catch(err => setError(String(err)));
  };

  const doRevert = () => {
    setError(null);
    setSaved(false);
    revert({ castleId: castle.id, steps: Number(steps) }).catch(err => setError(String(err)));
  };

  return (
    <Section title="Owner">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground">Faction</span>
          <select className={inputClass} value={factionId} onChange={e => setFactionId(e.target.value)}>
            <option value="">None</option>
            {factions.map(f => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground">Confidence</span>
          <input className={inputClass} value={confidence} onChange={e => setConfidence(e.target.value)} />
        </label>
        <label className="col-span-2 flex items-center gap-2">
          <input type="checkbox" checked={locked} onChange={e => setLocked(e.target.checked)} />
          <span>Locked (reports cannot change this castle)</span>
        </label>
        <div className="col-span-2 flex items-center gap-3">
          <Button type="submit" size="sm">Set owner</Button>
          {saved && <span className="text-green-600">Saved</span>}
        </div>
      </form>
      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">Revert</span>
        <input
          type="number"
          min={1}
          value={steps}
          onChange={e => setSteps(e.target.value)}
          className="w-20 rounded-md border bg-background px-2 py-1"
        />
        <span className="text-muted-foreground">change(s) back</span>
        <Button size="sm" variant="outline" onClick={doRevert}>
          Revert
        </Button>
      </div>
      <ErrorText error={error} />
    </Section>
  );
}

function InfoSection({ castle, info }: { castle: Castle; info: string }) {
  const [value, setValue] = useState(info);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const setInfo = useReducer(reducers.adminSetCastleInfo);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setInfo({ castleId: castle.id, info: value })
      .then(() => setSaved(true))
      .catch(err => setError(String(err)));
  };

  return (
    <Section title="Info">
      <form onSubmit={submit} className="flex flex-col gap-3 text-sm">
        <textarea rows={4} className={inputClass} value={value} onChange={e => setValue(e.target.value)} />
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm">Save info</Button>
          {saved && <span className="text-green-600">Saved</span>}
          <ErrorText error={error} />
        </div>
      </form>
    </Section>
  );
}

function MapsSection({ castle, maps }: { castle: Castle; maps: CastleMap[] }) {
  const upsert = useReducer(reducers.adminUpsertCastleMap);
  const remove = useReducer(reducers.adminDeleteCastleMap);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<CastleMap | 'new' | null>(null);

  const run = (p: Promise<unknown>) => {
    setError(null);
    p.then(() => setEditing(null)).catch(err => setError(String(err)));
  };

  return (
    <Section title="Maps">
      {maps.length === 0 && <p className="text-sm text-muted-foreground">No maps linked to this castle.</p>}
      <ul className="divide-y rounded-lg border text-sm">
        {[...maps]
          .sort((a, b) => a.sort - b.sort)
          .map(m => (
            <li key={m.id.toString()} className="flex items-center justify-between gap-3 px-4 py-2">
              <div className="min-w-0">
                <div className="font-medium">{m.name}</div>
                <div className="truncate text-muted-foreground">{m.bonusText}</div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(m)}>
                  Edit
                </Button>
                <Button size="sm" variant="outline" onClick={() => run(remove({ id: m.id }))}>
                  Delete
                </Button>
              </div>
            </li>
          ))}
      </ul>
      {editing ? (
        <MapForm
          key={editing === 'new' ? 'new' : editing.id.toString()}
          castleId={castle.id}
          existing={editing === 'new' ? null : editing}
          nextSort={maps.reduce((max, m) => Math.max(max, m.sort), 0) + 1}
          onCancel={() => setEditing(null)}
          onSave={args => run(upsert(args))}
        />
      ) : (
        <Button size="sm" variant="outline" className="self-start" onClick={() => setEditing('new')}>
          Add map
        </Button>
      )}
      <ErrorText error={error} />
    </Section>
  );
}

function MapForm({
  castleId,
  existing,
  nextSort,
  onCancel,
  onSave,
}: {
  castleId: number;
  existing: CastleMap | null;
  nextSort: number;
  onCancel: () => void;
  onSave: (args: { id: bigint; castleId: number; name: string; bonusText: string; tags: string[]; sort: number }) => void;
}) {
  const [name, setName] = useState(existing?.name ?? '');
  const [bonusText, setBonusText] = useState(existing?.bonusText ?? '');
  const [tags, setTags] = useState((existing?.tags ?? []).join(', '));
  const [sort, setSort] = useState(String(existing?.sort ?? nextSort));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      id: existing?.id ?? BigInt(Date.now()),
      castleId,
      name,
      bonusText,
      tags: tags.split(',').map(t => t.trim()).filter(Boolean),
      sort: Number(sort),
    });
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 rounded-lg border p-4 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground">Name</span>
        <input className={inputClass} value={name} onChange={e => setName(e.target.value)} required />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted-foreground">Sort</span>
        <input type="number" min={0} className={inputClass} value={sort} onChange={e => setSort(e.target.value)} />
      </label>
      <label className="col-span-2 flex flex-col gap-1">
        <span className="text-muted-foreground">Bonus text</span>
        <input className={inputClass} value={bonusText} onChange={e => setBonusText(e.target.value)} />
      </label>
      <label className="col-span-2 flex flex-col gap-1">
        <span className="text-muted-foreground">Tags (comma separated)</span>
        <input className={inputClass} value={tags} onChange={e => setTags(e.target.value)} />
      </label>
      <div className="col-span-2 flex gap-2">
        <Button type="submit" size="sm">{existing ? 'Save map' : 'Add map'}</Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
