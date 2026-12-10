import { useState, type FormEvent } from 'react';
import { useReducer } from 'spacetimedb/react';
import { reducers } from '../../module_bindings';
import { Button } from '../../../components/ui/button';

export function LoginForm() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const login = useReducer(reducers.adminLogin);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    login({ password })
      .then(() => setPassword(''))
      .catch(err => setError(String(err)));
  };

  return (
    <form onSubmit={submit} className="flex max-w-sm flex-col gap-3">
      <h2 className="text-lg font-medium">Admin sign in</h2>
      <input
        type="password"
        value={password}
        onChange={e => setPassword(e.target.value)}
        placeholder="Password"
        className="rounded-md border bg-background px-3 py-1.5 text-sm"
      />
      <Button type="submit" size="sm" disabled={!password}>
        Sign in
      </Button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}
