import { useState } from 'react';
import { useReducer, useTable } from 'spacetimedb/react';
import { reducers, tables } from '../../module_bindings';
import { Button } from '../../../components/ui/button';
import { CreateUserForm } from '../auth/create-user-form';

export function UsersPanel() {
  const [users, usersReady] = useTable(tables.appUser);
  const [tiers, tiersReady] = useTable(tables.trustTierWeight);

  if (!usersReady || !tiersReady) return <p className="text-muted-foreground">Loading users…</p>;

  const sorted = [...users].sort((a, b) => a.displayName.localeCompare(b.displayName));

  return (
    <div className="flex flex-col gap-6">
      <CreateUserForm />
      {sorted.length === 0 ? (
        <p className="text-muted-foreground">No users yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {sorted.map(u => (
            <UserRow key={u.id.toString()} user={u} tiers={tiers.map(t => t.tier)} />
          ))}
        </ul>
      )}
    </div>
  );
}

type User = {
  id: bigint;
  displayName: string;
  trustTier: string;
  trustOverride?: number;
  banned: boolean;
};

function UserRow({ user, tiers }: { user: User; tiers: string[] }) {
  const [override, setOverride] = useState(user.trustOverride === undefined ? '' : String(user.trustOverride));
  const [error, setError] = useState<string | null>(null);
  const setTrust = useReducer(reducers.adminSetUserTrust);
  const setBanned = useReducer(reducers.adminSetUserBanned);

  const run = (p: Promise<unknown>) => {
    setError(null);
    p.catch(err => setError(String(err)));
  };

  const saveTrust = (tier: string, overrideValue: string) =>
    run(
      setTrust({
        userId: user.id,
        tier,
        override: overrideValue === '' ? undefined : Number(overrideValue),
      }),
    );

  return (
    <li className="flex flex-col gap-2 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-medium">
          {user.displayName}
          {user.banned && <span className="ml-2 rounded bg-red-600/15 px-1.5 py-0.5 text-xs text-red-600">banned</span>}
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={() => run(setBanned({ userId: user.id, banned: !user.banned }))}
        >
          {user.banned ? 'Unban' : 'Ban'}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="rounded-md border bg-background px-2 py-1"
          value={user.trustTier}
          onChange={e => saveTrust(e.target.value, override)}
        >
          {tiers.map(t => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <input
          type="number"
          step="any"
          min={0}
          placeholder="Weight override"
          value={override}
          onChange={e => setOverride(e.target.value)}
          className="w-36 rounded-md border bg-background px-2 py-1"
        />
        <Button size="sm" variant="outline" onClick={() => saveTrust(user.trustTier, override)}>
          Save override
        </Button>
      </div>
      {error && <span className="text-red-600">{error}</span>}
    </li>
  );
}
