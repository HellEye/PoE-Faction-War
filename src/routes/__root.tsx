/// <reference types="vite/client" />
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
  retainSearchParams,
} from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import appCss from '../index.css?url';
import { themeInitScript } from '../lib/theme';
import { AppProviders } from '../features/providers';
import { LeagueDataSync } from '../features/data/league-data-sync';
import { LeagueUrlSync } from '../features/league/league-url-sync';
import { validateLeagueSearch } from '../features/league/league-search';

export const Route = createRootRoute({
  validateSearch: validateLeagueSearch,
  // Keeps `league` on every internal link and navigation, so links stay on the same league.
  search: { middlewares: [retainSearchParams(['league'])] },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'PoE 2 Faction War Tracker' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  component: RootComponent,
});

function RootComponent() {
  return (
    // suppressHydrationWarning: the theme init script sets the `dark` class before hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <HeadContent />
      </head>
      <body className="flex min-h-svh flex-col bg-background text-foreground antialiased">
        <AppProviders>
          <LeagueUrlSync />
          <LeagueDataSync />
          <div className="flex min-h-0 flex-1 flex-col">
            <Outlet />
          </div>
          <footer className="px-6 py-3 text-center text-xs text-muted-foreground">
            Made using the official Path of Exile 2 Endgame Castles API. Not affiliated with or endorsed by Grinding Gear Games.
          </footer>
        </AppProviders>
        <TanStackRouterDevtools position="bottom-right" />
        <Scripts />
      </body>
    </html>
  );
}
