import { useEffect, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Check, Link as LinkIcon } from 'lucide-react';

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

/** Copies the current page URL with the `castle` param set to `castleId`. */
export function CopyCastleLinkButton({ castleId }: { castleId: number }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    const url = new URL(window.location.href);
    url.searchParams.set('castle', String(castleId));
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
    } catch {
      // Clipboard access can be denied (e.g. non-secure contexts); the button simply stays unchanged.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? 'Castle link copied' : 'Copy castle link'}
      title={copied ? 'Copied!' : 'Copy castle link'}
      className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {copied ? <Check className="size-4" /> : <LinkIcon className="size-4" />}
    </button>
  );
}
