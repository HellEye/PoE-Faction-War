import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useReducer } from 'spacetimedb/react';
import { reducers } from '../../module_bindings';
import { useSession } from '../auth/use-session';
import { UserMenu } from '../auth/user-menu';
import { ThemeToggle } from '../../components/theme-toggle';
import { Button } from '../../../components/ui/button';
import { LoginForm } from './login-form';
import { CastlesPanel } from './castles-panel';
import { UsersPanel } from './users-panel';
import { ConfigPanel } from './config-panel';
import { AuditPanel } from './audit-panel';

const TABS = [
  { id: 'castles', label: 'Castles' },
  { id: 'users', label: 'Users' },
  { id: 'config', label: 'Config' },
  { id: 'audit', label: 'Audit log' },
] as const;

type Tab = (typeof TABS)[number]['id'];

export function AdminPage() {
  const { isAdmin, ready } = useSession();
  const [tab, setTab] = useState<Tab>('castles');
  const logout = useReducer(reducers.adminLogout);

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <header className="flex items-baseline justify-between">
        <div className="flex items-baseline gap-6">
          <h1 className="text-2xl font-semibold">Admin</h1>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            Back to map
          </Link>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <Button size="sm" variant="outline" onClick={() => void logout()}>
              Sign out of admin
            </Button>
          )}
          <UserMenu />
          <ThemeToggle />
        </div>
      </header>

      {!ready ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : !isAdmin ? (
        <LoginForm />
      ) : (
        <>
          <nav className="flex gap-2 border-b">
            {TABS.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                  tab === t.id
                    ? 'border-foreground font-medium'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
          {tab === 'castles' && <CastlesPanel />}
          {tab === 'users' && <UsersPanel />}
          {tab === 'config' && <ConfigPanel />}
          {tab === 'audit' && <AuditPanel />}
        </>
      )}
    </main>
  );
}
