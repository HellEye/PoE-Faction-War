import type { FactionStrengthOverview, FactionStrengthRow } from './faction-strength';

export const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
export const castleEq = (value: number) => value.toFixed(1);

// Hatched fill in the faction colour, used for strength that is missing.
export function missingPattern(color: string): string {
  return `repeating-linear-gradient(-45deg, color-mix(in srgb, ${color} 75%, transparent) 0 3px, color-mix(in srgb, ${color} 12%, transparent) 3px 8px)`;
}

export const UNKNOWN_PATTERN = 'repeating-linear-gradient(-45deg, rgb(148 163 184 / 0.6) 0 3px, rgb(148 163 184 / 0.12) 3px 8px)';

export function StrengthBar({ overview, className = '' }: { overview: FactionStrengthOverview; className?: string }) {
  const { total, unknown, strength, missing, rows } = overview;
  const summary = `${total - unknown} castles. ${castleEq(strength)} castle-equivalents of strength, ${castleEq(missing)} missing.`;

  return (
    <div role="img" aria-label={summary} className={`flex w-full overflow-hidden ${className}`}>
      {rows.map(row => (
        <BarSegment key={row.name} row={row} />
      ))}
      {unknown > 0 && (
        <div
          title={`Unowned: ${unknown} castles`}
          className="h-full border-l border-background/60 bg-muted"
          style={{ width: pct(total > 0 ? unknown / total : 0), backgroundImage: UNKNOWN_PATTERN }}
        />
      )}
    </div>
  );
}

function BarSegment({ row }: { row: FactionStrengthRow }) {
  return (
    <div
      title={`${row.name}: ${row.castles} castles, ${castleEq(row.strength)} strength, ${castleEq(row.missing)} missing`}
      className="relative h-full border-l border-background/60 first:border-l-0"
      style={{ width: pct(row.shareOfMap), backgroundImage: missingPattern(row.color) }}
    >
      <div className="absolute inset-y-0 left-0" style={{ width: pct(row.averageStrength), backgroundColor: row.color }} />
    </div>
  );
}
