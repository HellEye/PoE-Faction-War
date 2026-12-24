import { Castle } from 'lucide-react';
import { FactionMark } from '../../components/faction-mark';
import type { FactionStrengthOverview } from './faction-strength';
import { FrontlineToggle } from './frontline-toggle';
import { StrengthBar, castleEq, pct } from './strength-bar';

export function FactionStrengthCompact({ overview }: { overview: FactionStrengthOverview }) {
  return (
    <div>
      <FrontlineToggle className="mb-3 text-xs" />
      <StrengthBar overview={overview} className="h-3 rounded-full border bg-card" />
      <ul className="mt-3 flex flex-col gap-2">
        {overview.rows.map(row => (
          <li key={row.name} className="flex items-center gap-2">
            <FactionMark name={row.name} color={row.color} />
            <span className="truncate">{row.name}</span>
            <span className="ml-auto flex shrink-0 items-center gap-1 text-xs tabular-nums" title="Castles held">
              <Castle aria-hidden className="size-3.5 text-muted-foreground" />
              <span className="w-6 text-right">{row.castles}</span>
              <span className="sr-only">castles</span>
            </span>
            <span
              className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-muted-foreground"
              title={`Average strength (${castleEq(row.strength)} held in total)`}
            >
              <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                <span className="block h-full" style={{ width: pct(row.averageStrength), backgroundColor: row.color }} />
              </span>
              <span className="w-12 text-right">{pct(row.averageStrength)}</span>
              <span className="sr-only">average strength</span>
            </span>
          </li>
        ))}
      </ul>
      {overview.unknown > 0 && (
        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="size-2.5 rounded-full bg-muted-foreground/60" />
          Unknown: {overview.unknown}
        </div>
      )}
    </div>
  );
}
