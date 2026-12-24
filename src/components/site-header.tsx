import { Link } from '@tanstack/react-router';
import { useSpacetimeDB } from 'spacetimedb/react';
import { ThemeToggle } from './theme-toggle';
import { LastUpdated } from './last-updated';
import { WeaponBanner } from './weapon-banner';
import { LEAGUE } from '../lib/league';

type Page = 'map' | 'castles' | 'factions' | 'activity' | 'settings';

const LINKS: { page: Page; to: '/' | '/castles' | '/factions' | '/activity' | '/settings'; label: string }[] = [
  { page: 'map', to: '/', label: 'Map' },
  { page: 'castles', to: '/castles', label: 'Castles' },
  { page: 'factions', to: '/factions', label: 'Factions' },
  { page: 'activity', to: '/activity', label: 'Activity' },
  { page: 'settings', to: '/settings', label: 'Settings' },
];

export function SiteHeader({ current, className = 'mb-6' }: { current: Page; className?: string }) {
  const { isActive } = useSpacetimeDB();
  return (
    <header className={`${className} flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3`}>
      <div className="flex flex-wrap items-baseline gap-6">
        <h1 className="text-2xl font-semibold">PoE 2 Faction War</h1>
        <nav className="flex gap-4 text-sm">
          {LINKS.map(link => (
            <Link
              key={link.page}
              to={link.to}
              className={link.page === current ? 'font-medium' : 'text-muted-foreground hover:text-foreground'}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-muted-foreground">{LEAGUE}</span>
        <span className={isActive ? 'text-sm text-green-600' : 'text-sm text-red-600'}>
          {isActive ? 'Live' : 'Offline'}
        </span>
        <LastUpdated />
        <ThemeToggle />
      </div>
      <WeaponBanner />
    </header>
  );
}
