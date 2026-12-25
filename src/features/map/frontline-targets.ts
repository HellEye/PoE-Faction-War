import type { OwnershipState } from '../factions/faction-strength';
import { estimateArmyPower } from './army-power.ts';

export const DEFAULT_TARGET_LIMIT = 10;

export type FrontlineTargetCastle = { index: number; name: string; adjacentIndices: readonly number[] };

export type FrontlineTarget = {
  index: number;
  name: string;
  faction: string;
  strength: number;
  // Estimated army power of the defending faction. Null when the estimate has no data for its castle count.
  power: number | null;
  // Castles held by the target's faction, which sets its full-strength army power.
  held: number;
  flags: readonly string[];
};

/**
 * Enemy castles that border at least one castle held by `ownFaction`, weakest estimated power first.
 * Castles without a power estimate sort last, by strength.
 * Unowned castles are not targets: they are not held by an enemy.
 */
export function computeEnemyFrontlineTargets(
  castles: readonly FrontlineTargetCastle[],
  stateByIndex: ReadonlyMap<number, OwnershipState & { flags?: readonly string[] }>,
  ownFaction: string,
  limit: number = DEFAULT_TARGET_LIMIT
): FrontlineTarget[] {
  const heldByFaction = new Map<string, number>();
  for (const state of stateByIndex.values()) {
    heldByFaction.set(state.faction, (heldByFaction.get(state.faction) ?? 0) + 1);
  }

  const targets: FrontlineTarget[] = [];
  for (const castle of castles) {
    const state = stateByIndex.get(castle.index);
    if (!state || state.faction === ownFaction) continue;
    const held = heldByFaction.get(state.faction) ?? 0;
    const bordersOwn = castle.adjacentIndices.some(
      other => stateByIndex.get(other)?.faction === ownFaction
    );
    if (!bordersOwn) continue;
    targets.push({
      index: castle.index,
      name: castle.name,
      faction: state.faction,
      strength: state.relativeStrength,
      power: estimateArmyPower(held, state.relativeStrength)?.power ?? null,
      held,
      flags: state.flags ?? [],
    });
  }
  targets.sort((a, b) => {
    if (a.power !== b.power) {
      if (a.power === null) return 1;
      if (b.power === null) return -1;
      return a.power - b.power;
    }
    return a.strength - b.strength || a.name.localeCompare(b.name);
  });
  return targets.slice(0, limit);
}
