import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { SpacetimeDBProvider } from 'spacetimedb/react';
import { routeTree } from './routeTree.gen';
import { connectionBuilder } from './lib/spacetimedb';

export function getRouter() {
  return createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultNotFoundComponent: () => (
      <div className="p-8">
        <h1 className="text-2xl font-semibold">404</h1>
        <p>Page not found</p>
      </div>
    ),
    Wrap: ({ children }) => (
      <SpacetimeDBProvider connectionBuilder={connectionBuilder}>
        {children}
      </SpacetimeDBProvider>
    ),
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
