import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AuthProvider, useAuth } from 'react-oidc-context';
import { SpacetimeDBProvider } from 'spacetimedb/react';
import { authConfig } from '../../lib/auth';
import { buildConnection } from '../../lib/spacetimedb';

// Renders nothing until mounted in the browser. Auth state is only known there,
// so the first SpacetimeDB connection already carries the right token.
export function AppProviders({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const config = useMemo(() => (mounted ? authConfig() : null), [mounted]);

  if (!config) return null;
  return (
    <AuthProvider {...config}>
      <SpacetimeSession>{children}</SpacetimeSession>
    </AuthProvider>
  );
}

function SpacetimeSession({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const token = auth.isAuthenticated ? auth.user?.id_token : undefined;
  // The provider ignores new builders while connected, so sign-in and sign-out reload the page.
  const builder = useMemo(() => buildConnection(token), [token]);

  if (auth.isLoading) {
    return <p className="p-8 text-muted-foreground">Loading…</p>;
  }
  return <SpacetimeDBProvider connectionBuilder={builder}>{children}</SpacetimeDBProvider>;
}
