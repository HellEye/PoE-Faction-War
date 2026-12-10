import { Link } from '@tanstack/react-router';
import { useReducer } from 'spacetimedb/react';
import { reducers } from '../../module_bindings';
import { useSession } from './use-session';

export function UserMenu() {
  const { user, isAdmin, ready } = useSession();
  const signOut = useReducer(reducers.devSignOut);

  if (!ready) return null;

  if (!user) {
    return (
      <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground">
        Sign in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="font-medium">{user.displayName}</span>
      {isAdmin && (
        <Link to="/admin" className="text-muted-foreground hover:text-foreground">
          Admin
        </Link>
      )}
      <button
        type="button"
        onClick={() => void signOut().catch(console.error)}
        className="text-muted-foreground hover:text-foreground"
      >
        Sign out
      </button>
    </div>
  );
}
