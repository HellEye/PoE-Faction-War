import { FactionMark } from '../../components/faction-mark';
import type { FactionStrengthOverview, FactionStrengthRow } from './faction-strength';
import { StrengthBar, UNKNOWN_PATTERN, castleEq, missingPattern, pct } from './strength-bar';

export function FactionStrengthOverviewView({
  overview,
  frontlineOnly,
}: {
  overview: FactionStrengthOverview;
  frontlineOnly: boolean;
}) {
  const { unknown, total, rows } = overview;

  return (
    <div className="flex flex-col gap-6">
      {frontlineOnly && rows.length === 0 && <p className="text-sm text-muted-foreground">No frontline castles yet.</p>}

      <section aria-label="Faction share of the map">
        <StrengthBar overview={overview} className="h-14 rounded-lg border bg-card" />
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
          <LegendSwatch label="Strength held" solid />
          <LegendSwatch label="Strength missing" />
          <span>
            {frontlineOnly
              ? 'Frontline castles only. Segment width = castle count.'
              : 'Segment width = castle count.'}{' '}
            Solid = strength held. Hatched = strength missing.
          </span>
        </div>
      </section>

      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(row => (
          <FactionCard key={row.name} row={row} />
        ))}
      </ul>
      {unknown > 0 && total > 0 && (
        <p className="text-xs text-muted-foreground">{unknown} castles have no ownership data.</p>
      )}
    </div>
  );
}

function FactionCard({ row }: { row: FactionStrengthRow }) {
  return (
    <li className="rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <FactionMark name={row.name} color={row.color} />
          <span className="truncate font-medium">{row.name}</span>
        </div>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {row.castles} {row.castles === 1 ? 'castle' : 'castles'}
        </span>
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <div className="text-xs text-muted-foreground">Strength held</div>
          <div className="text-2xl font-semibold tabular-nums" style={{ color: row.color }}>
            {castleEq(row.strength)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-muted-foreground">Missing</div>
          <div className="text-lg tabular-nums text-muted-foreground">{castleEq(row.missing)}</div>
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted" style={{ backgroundImage: missingPattern(row.color) }}>
        <div className="h-full rounded-full" style={{ width: pct(row.averageStrength), backgroundColor: row.color }} />
      </div>
      <div className="mt-2 text-xs tabular-nums text-muted-foreground">Average strength {pct(row.averageStrength)}</div>
    </li>
  );
}

function LegendSwatch({ label, solid }: { label: string; solid?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="size-3 rounded-sm border border-muted-foreground/40"
        style={solid ? { backgroundColor: 'currentColor' } : { backgroundImage: UNKNOWN_PATTERN }}
      />
      {label}
    </span>
  );
}
