import { useState, type FormEvent } from 'react';
import { useReducer } from 'spacetimedb/react';
import { reducers } from '../../module_bindings';
import { Button } from '../../../components/ui/button';

export function CreateUserForm() {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const createUser = useReducer(reducers.adminCreateUser);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const displayName = name.trim();
    if (!displayName) return;
    setError(null);
    createUser({ displayName })
      .then(() => setName(''))
      .catch(err => setError(String(err)));
  };

  return (
    <form onSubmit={submit} className="flex items-center gap-2">
      <input
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="Display name"
        maxLength={64}
        className="flex-1 rounded-md border bg-background px-3 py-1.5 text-sm"
      />
      <Button type="submit" size="sm" disabled={!name.trim()}>
        Create user
      </Button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </form>
  );
}
