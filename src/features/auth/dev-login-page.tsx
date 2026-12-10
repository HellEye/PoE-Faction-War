import { useSession } from './use-session';
import { UserList } from './user-list';
import { UserMenu } from './user-menu';
import { ThemeToggle } from '../../components/theme-toggle';

// Dev stub: picks an existing user without real authentication.
export function DevLoginPage() {
  const { user } = useSession();

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <header className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Dev sign-in</h1>
        <div className="flex items-center gap-3">
          <UserMenu />
          <ThemeToggle />
        </div>
      </header>
      <p className="text-sm text-muted-foreground">
        {user
          ? `Acting as ${user.displayName}. Pick another user to switch.`
          : 'No user selected. Pick a user to act as. Accounts are created by admins.'}
      </p>
      <UserList />
    </main>
  );
}
