import { FactionMark } from '../../components/faction-mark';
import { mostExposed, type FactionStrengthOverview } from './faction-strength';
import { FrontlineToggle } from './frontline-toggle';
import { StrengthBar, castleEq } from './strength-bar';

export function FactionStrengthCompact({
  overview,
  frontlineOnly,
}: {
  overview: FactionStrengthOverview;
  frontlineOnly: boolean;
}) {
  const exposed = frontlineOnly ? mostExposed(overview.rows) : [];

  return (
    <section className="rounded-lg border p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
        <h2 className="font-semibold">Faction strength</h2>
        <FrontlineToggle className="text-xs" />
      </div>
      <StrengthBar overview={overview} className="h-3 rounded-full border bg-card" />
      <ul className="mt-3 flex flex-col gap-2">
        {overview.rows.map(row => (
          <li key={row.name} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <FactionMark name={row.name} color={row.color} />
              <span className="truncate">{row.name}</span>
              {exposed.includes(row.name) && (
                <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 text-[10px] font-medium uppercase text-amber-600 dark:text-amber-400">
                  Exposed
                </span>
              )}
            </span>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title="Castles · strength held">
              {row.castles} · {castleEq(row.strength)}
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
    </section>
  );
}
