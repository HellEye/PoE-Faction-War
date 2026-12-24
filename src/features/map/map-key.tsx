import { Droplet } from 'lucide-react';
import type { ReactNode } from 'react';
import { UNCLAIMED_COLOR } from './map-config';

export function MapKey() {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-muted-foreground">
      <Entry label="Under attack">
        <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-amber-500" strokeWidth="1.5">
          <circle cx="8" cy="8" r="7" />
        </svg>
      </Entry>
      <Entry label="Blood moon">
        <Droplet className="size-4 text-red-500" />
      </Entry>
      <Entry label="Weapon">
        <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-purple-500" strokeWidth="1.5">
          <circle cx="8" cy="8" r="7" />
        </svg>
      </Entry>
      <Entry label="Same faction">
        <span className="w-5 border-t-2 border-current" />
      </Entry>
      <Entry label="Rival faction">
        <span className="w-5 border-t-2 border-dashed border-current" />
      </Entry>
      <Entry label="Strength">
        <svg viewBox="0 0 16 16" className="size-4 -rotate-90 fill-none stroke-current" strokeWidth="3">
          <circle cx="8" cy="8" r="6" opacity="0.25" />
          <circle cx="8" cy="8" r="6" pathLength="100" strokeDasharray="70 100" />
        </svg>
      </Entry>
      <Entry label="No influence">
        <span className="size-4 rounded-sm opacity-50" style={{ backgroundColor: UNCLAIMED_COLOR }} />
      </Entry>
    </ul>
  );
}

function Entry({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden className="flex w-5 shrink-0 justify-center">
        {children}
      </span>
      {label}
    </li>
  );
}
