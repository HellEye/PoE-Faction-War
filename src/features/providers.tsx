import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { SpacetimeDBProvider } from 'spacetimedb/react';
import { buildConnection } from '../lib/spacetimedb';

// Renders nothing until mounted in the browser, since the connection needs browser APIs.
export function AppProviders({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const builder = useMemo(() => (mounted ? buildConnection() : null), [mounted]);

  if (!builder) return null;
  return <SpacetimeDBProvider connectionBuilder={builder}>{children}</SpacetimeDBProvider>;
}
