export type FrontlineCastle = { index: number; adjacentIndices: readonly number[] };
export type OwnerState = { faction: string };

// A castle is on the frontline when it has a known owner and at least one adjacent
// castle with a different known owner. Unowned castles never count.
export function computeFrontlineIndices(
  castles: readonly FrontlineCastle[],
  stateByIndex: ReadonlyMap<number, OwnerState>
): Set<number> {
  const frontline = new Set<number>();
  for (const castle of castles) {
    const owner = stateByIndex.get(castle.index)?.faction;
    if (owner === undefined) continue;
    const exposed = castle.adjacentIndices.some(other => {
      const otherOwner = stateByIndex.get(other)?.faction;
      return otherOwner !== undefined && otherOwner !== owner;
    });
    if (exposed) frontline.add(castle.index);
  }
  return frontline;
}
