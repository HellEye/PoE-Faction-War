import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

/** Search params accepted by the map route (`/`). */
export type MapSearch = { castle?: number };

export function validateMapSearch(search: Record<string, unknown>): MapSearch {
  const raw = search.castle;
  const castle = (typeof raw === 'string' && raw !== '') || typeof raw === 'number' ? Number(raw) : NaN;
  return Number.isInteger(castle) && castle >= 0 ? { castle } : {};
}

/** Link props that open the map with the castle selected and centered. Spread them onto a `Link`. */
export function castleMapLink(castleId: number) {
  return { to: '/', search: { castle: castleId } } as const;
}

type CastleLinkProps = {
  castleId: number;
  className?: string;
  children: ReactNode;
};

export function CastleLink({ castleId, className, children }: CastleLinkProps) {
  return (
    <Link {...castleMapLink(castleId)} className={className}>
      {children}
    </Link>
  );
}
