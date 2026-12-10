import { Link } from '@tanstack/react-router';
import { useSession } from './use-session';
import { CreateUserForm } from './create-user-form';
import { UserList } from './user-list';
import { UserMenu } from './user-menu';
import { ThemeToggle } from '../../components/theme-toggle';

export function AdminUsersPage() {
  const { isAdmin, ready } = useSession();

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <header className="flex items-baseline justify-between">
        <div className="flex items-baseline gap-6">
          <h1 className="text-2xl font-semibold">Admin</h1>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            Back to map
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <UserMenu />
          <ThemeToggle />
        </div>
      </header>

      {!ready ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : !isAdmin ? (
        <p className="text-muted-foreground">Only admins can view this page.</p>
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-medium">Create user</h2>
            <CreateUserForm />
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-medium">Users</h2>
            <UserList />
          </section>
        </>
      )}
    </main>
  );
}
