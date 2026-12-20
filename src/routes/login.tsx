import { createFileRoute } from '@tanstack/react-router';
import { useAuth } from 'react-oidc-context';
import { Button } from '../../components/ui/button';

export const Route = createFileRoute('/login')({
  component: LoginRoute,
});

function LoginRoute() {
  const auth = useAuth();
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="text-sm text-muted-foreground">
        Sign in with your Discord account to report castle ownership.
      </p>
      <Button onClick={() => void auth.signinRedirect()} disabled={auth.isLoading}>
        Sign in
      </Button>
    </main>
  );
}
