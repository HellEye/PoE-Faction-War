import { useState } from 'react';
import { useReducer, useTable } from 'spacetimedb/react';
import { reducers, tables } from '../../module_bindings';
import { Button } from '../../../components/ui/button';
import { useSession } from './use-session';

export function UserList() {
  const [users, usersReady] = useTable(tables.appUser);
  const { user: current } = useSession();
  const signIn = useReducer(reducers.devSignIn);
  const [error, setError] = useState<string | null>(null);

  const sorted = [...users].sort((a, b) => a.displayName.localeCompare(b.displayName));

  return (
    <section className="flex flex-col gap-2">
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!usersReady ? (
        <p className="text-muted-foreground">Loading users…</p>
      ) : sorted.length === 0 ? (
        <p className="text-muted-foreground">No users yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {sorted.map(u => (
            <li key={u.id.toString()} className="flex items-center justify-between gap-3 px-4 py-2">
              <span className="font-medium">{u.displayName}</span>
              {current?.id === u.id ? (
                <span className="text-sm text-green-600">Signed in</span>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setError(null);
                    signIn({ userId: u.id }).catch(err => setError(String(err)));
                  }}
                >
                  Sign in as
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
