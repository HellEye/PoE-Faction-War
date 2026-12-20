import { createFileRoute } from '@tanstack/react-router';
import { useAuth } from 'react-oidc-context';

export const Route = createFileRoute('/callback')({
  component: CallbackRoute,
});

// react-oidc-context exchanges the code. Once it succeeds, onSigninCallback sends the user home.
function CallbackRoute() {
  const auth = useAuth();
  if (auth.error) {
    return (
      <div className="p-8">
        <p className="text-red-600">Sign-in failed: {auth.error.message}</p>
        <a href="/login" className="text-sm underline">Try again</a>
      </div>
    );
  }
  return <p className="p-8 text-muted-foreground">Signing in…</p>;
}
