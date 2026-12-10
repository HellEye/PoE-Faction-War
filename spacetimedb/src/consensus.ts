// Pure weighted-quorum rules for castle ownership. No SpacetimeDB imports, so
// the rules can be unit tested directly with node --test.

// A castle's top faction must have at least this share of the top score to
// keep a runner-up "contested".
export const CONTESTED_RATIO = 0.4;
// The current owner is reconfirmed once reports reach this fraction of quorum.
const CONFIRM_RATIO = 0.5;

export type Vote = { faction: number; weight: number };

export type ConsensusRules = { quorum: number; marginRatio: number };

// Caps one voter's weight so no single account can reach quorum alone.
// The cap is maxVoteShare * quorum, e.g. 0.5 * 3 = 1.5 with the defaults.
export function voteWeight(baseWeight: number, maxVoteShare: number, quorum: number): number {
  return Math.max(0, Math.min(baseWeight, maxVoteShare * quorum));
}

export type Decision =
  | { kind: 'flip'; faction: number; score: number; contested: boolean }
  | {
      kind: 'hold';
      confirmed: boolean;
      contested: boolean;
      pending?: { faction: number; progress: number };
    };

export function decide(
  owner: number | undefined,
  votes: readonly Vote[],
  rules: ConsensusRules
): Decision {
  const scores = new Map<number, number>();
  for (const { faction, weight } of votes) {
    if (weight <= 0) continue;
    scores.set(faction, (scores.get(faction) ?? 0) + weight);
  }
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0) {
    return { kind: 'hold', confirmed: false, contested: false };
  }

  const [[top, topScore], second] = ranked;
  const runnerUp = second?.[1] ?? 0;
  const contested = runnerUp > 0 && runnerUp > CONTESTED_RATIO * topScore;

  if (top === owner) {
    return { kind: 'hold', confirmed: topScore >= rules.quorum * CONFIRM_RATIO, contested };
  }

  // A flip needs quorum and a clear lead; a tie keeps the current owner.
  const wins = topScore >= rules.quorum && topScore >= rules.marginRatio * runnerUp;
  if (wins) {
    return { kind: 'flip', faction: top, score: topScore, contested };
  }
  return {
    kind: 'hold',
    confirmed: false,
    contested,
    pending: { faction: top, progress: Math.min(1, topScore / rules.quorum) },
  };
}
