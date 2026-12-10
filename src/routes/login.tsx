import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { DevLoginPage } from '../features/auth/dev-login-page';

export const Route = createFileRoute('/login')({
  component: LoginRoute,
});

function LoginRoute() {
  return (
    <ClientOnly fallback={<p className="p-8 text-muted-foreground">Loading…</p>}>
      <DevLoginPage />
    </ClientOnly>
  );
}
