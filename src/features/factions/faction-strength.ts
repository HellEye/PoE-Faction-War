import { UNKNOWN_COLOR } from '../map/use-league-data';

export type CastleOwnership = { index: number };
export type OwnershipState = { faction: string; relativeStrength: number };
export type FactionColor = { name: string; color: string };

export type FactionStrengthRow = {
  name: string;
  color: string;
  castles: number;
  // Sum of relative strength across held castles, in castle-equivalents (0..castles).
  strength: number;
  // Castle-equivalents of strength not present: castles - strength.
  missing: number;
  // Share of the whole map this faction's castles take up (0..1).
  shareOfMap: number;
  // Average strength of held castles (0..1). 0 when the faction holds nothing.
  averageStrength: number;
};

export type FactionStrengthOverview = {
  total: number;
  unknown: number;
  // Sum of strength across all owned castles, in castle-equivalents.
  strength: number;
  // Castle-equivalents of strength missing across owned castles.
  missing: number;
  rows: FactionStrengthRow[];
};

export function clampFraction(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

// Each castle is one slot of the map, so a faction's share is castles / total and
// its strength is the sum of castle fractions. Castles without an ownership state
// are counted as unknown and contribute no strength.
export function computeFactionStrength(
  castles: readonly CastleOwnership[],
  stateByIndex: ReadonlyMap<number, OwnershipState>,
  factions: readonly FactionColor[]
): FactionStrengthOverview {
  const colorByName = new Map(factions.map(f => [f.name, f.color]));
  const total = castles.length;
  const byFaction = new Map<string, { castles: number; strength: number }>();
  let unknown = 0;

  for (const castle of castles) {
    const state = stateByIndex.get(castle.index);
    if (!state) {
      unknown += 1;
      continue;
    }
    const entry = byFaction.get(state.faction) ?? { castles: 0, strength: 0 };
    entry.castles += 1;
    entry.strength += clampFraction(state.relativeStrength);
    byFaction.set(state.faction, entry);
  }

  const rows: FactionStrengthRow[] = [...byFaction.entries()]
    .map(([name, { castles: count, strength }]) => ({
      name,
      color: colorByName.get(name) ?? UNKNOWN_COLOR,
      castles: count,
      strength,
      missing: count - strength,
      shareOfMap: total > 0 ? count / total : 0,
      averageStrength: count > 0 ? strength / count : 0,
    }))
    .sort((a, b) => b.castles - a.castles || b.strength - a.strength || a.name.localeCompare(b.name));

  const strength = rows.reduce((sum, row) => sum + row.strength, 0);
  const owned = total - unknown;

  return {
    total,
    unknown,
    strength,
    missing: owned - strength,
    rows,
  };
}

// The faction(s) holding the most frontline castles. Ties all count. Empty when nobody is exposed.
export function mostExposed(rows: readonly FactionStrengthRow[]): string[] {
  const top = rows[0]?.castles ?? 0;
  if (top === 0) return [];
  return rows.filter(row => row.castles === top).map(row => row.name);
}

// The frontline view re-bases the whole report on frontline castles only.
export function castlesForStrengthView<T extends { frontline: boolean }>(
  castles: readonly T[],
  frontlineOnly: boolean
): readonly T[] {
  return frontlineOnly ? castles.filter(c => c.frontline) : castles;
}
