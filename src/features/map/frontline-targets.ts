import type { OwnershipState } from '../factions/faction-strength';

export const DEFAULT_TARGET_LIMIT = 10;

export type FrontlineTargetCastle = { index: number; name: string; adjacentIndices: readonly number[] };

export type FrontlineTarget = {
  index: number;
  name: string;
  faction: string;
  strength: number;
  flags: readonly string[];
};

/**
 * Enemy castles that border at least one castle held by `ownFaction`, weakest first.
 * Unowned castles are not targets: they are not held by an enemy.
 */
export function computeEnemyFrontlineTargets(
  castles: readonly FrontlineTargetCastle[],
  stateByIndex: ReadonlyMap<number, OwnershipState & { flags?: readonly string[] }>,
  ownFaction: string,
  limit: number = DEFAULT_TARGET_LIMIT
): FrontlineTarget[] {
  const targets: FrontlineTarget[] = [];
  for (const castle of castles) {
    const state = stateByIndex.get(castle.index);
    if (!state || state.faction === ownFaction) continue;
    const bordersOwn = castle.adjacentIndices.some(
      other => stateByIndex.get(other)?.faction === ownFaction
    );
    if (!bordersOwn) continue;
    targets.push({
      index: castle.index,
      name: castle.name,
      faction: state.faction,
      strength: state.relativeStrength,
      flags: state.flags ?? [],
    });
  }
  targets.sort((a, b) => a.strength - b.strength || a.name.localeCompare(b.name));
  return targets.slice(0, limit);
}
