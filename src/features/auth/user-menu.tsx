import { Link } from '@tanstack/react-router';
import { useAuth } from 'react-oidc-context';
import { useSession } from './use-session';

export function UserMenu() {
  const { user, isAdmin, ready } = useSession();
  const auth = useAuth();

  if (!ready) return null;

  if (!user) {
    return (
      <Link to="/login" className="text-sm text-muted-foreground hover:text-foreground">
        Sign in
      </Link>
    );
  }

  // Reloading drops the connection's token, so the next connection is anonymous.
  const signOut = async () => {
    await auth.removeUser();
    window.location.replace('/');
  };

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
        onClick={() => void signOut()}
        className="text-muted-foreground hover:text-foreground"
      >
        Sign out
      </button>
    </div>
  );
}
