import { ClientOnly, createFileRoute } from '@tanstack/react-router';
import { AdminUsersPage } from '../features/auth/admin-users-page';

export const Route = createFileRoute('/admin')({
  component: AdminRoute,
});

function AdminRoute() {
  return (
    <ClientOnly fallback={<p className="p-8 text-muted-foreground">Loading…</p>}>
      <AdminUsersPage />
    </ClientOnly>
  );
}
