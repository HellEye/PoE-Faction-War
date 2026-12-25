import { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import { Timer } from 'lucide-react';
import { FactionMark } from '../../components/faction-mark';
import type { CastleState, Faction } from '../../module_bindings/types';
import { pct } from '../factions/strength-bar';
import { useFactionSelectionStore } from '../settings/faction-selection-store';
import { CastleLink } from './castle-link';
import { isUnderAttack } from './castle-status';
import { computeEnemyFrontlineTargets } from './frontline-targets';
import { colorForFaction, type LeagueCastle } from './use-league-data';
import { useArmyStrengthStore } from '../settings/army-strength-store';
import { microsUntilArmyPower } from './army-eta';
import { castleTrend } from './castle-trend';
import { formatDuration, type StrengthPoint } from './strength-trend';
import { useNow } from './use-now';

const compactNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

function formatPower(power: number | null): string {
  return power === null ? '—' : compactNumber.format(power);
}

type Props = {
  castles: readonly LeagueCastle[];
  stateByIndex: ReadonlyMap<number, CastleState>;
  samplesByIndex: ReadonlyMap<number, readonly StrengthPoint[]>;
  factionByName: ReadonlyMap<string, Faction>;
};

// Weakest enemy castles bordering the user's faction, ranked by estimated army power.
export function FrontlineTargetsPanel({ castles, stateByIndex, samplesByIndex, factionByName }: Props) {
  const ownFaction = useFactionSelectionStore(s => s.ownFaction);
  const userArmy = useArmyStrengthStore(s => s.armyStrength);
  const nowMicros = useNow() * 1000;
  const targets = useMemo(
    () => (ownFaction === null ? [] : computeEnemyFrontlineTargets(castles, stateByIndex, ownFaction)),
    [castles, stateByIndex, ownFaction]
  );
  // Time until each target's army falls to the user's. Null when there is no army set or no falling trend.
  const etaByIndex = useMemo(() => {
    const etas = new Map<number, number | null>();
    if (userArmy === null) return etas;
    for (const target of targets) {
      const state = stateByIndex.get(target.index);
      etas.set(
        target.index,
        state
          ? microsUntilArmyPower({
              castles: target.held,
              strength: state.relativeStrength,
              trend: castleTrend(state, samplesByIndex.get(target.index) ?? [], nowMicros),
              armyPower: userArmy,
            })
          : null
      );
    }
    return etas;
  }, [targets, stateByIndex, samplesByIndex, nowMicros, userArmy]);

  if (ownFaction === null) {
    return (
      <p className="text-muted-foreground">
        Select a faction in the{' '}
        <Link to="/settings" className="underline underline-offset-4 hover:text-foreground">
          settings
        </Link>{' '}
        to see your weakest enemy frontline castles.
      </p>
    );
  }

  if (targets.length === 0) {
    return <p className="text-muted-foreground">No enemy castles border {ownFaction} right now.</p>;
  }

  return (
    <ol className="flex flex-col gap-1">
      {targets.map((target, rank) => {
        const eta = etaByIndex.get(target.index) ?? null;
        return (
        <li key={target.index}>
          <CastleLink castleId={target.index} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted">
            <span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{rank + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{target.name}</span>
                {isUnderAttack(target.flags) && (
                  <span className="shrink-0 rounded bg-red-600/15 px-1.5 text-[10px] font-medium text-red-600">
                    Under attack
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <FactionMark name={target.faction} color={colorForFaction(target.faction, factionByName)} />
                <span className="truncate">{target.faction}</span>
              </div>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <div className="text-sm">{formatPower(target.power)}</div>
              {eta !== null ? (
                <div className="text-xs text-muted-foreground" title="Time until its army falls to yours (estimate)">
                  <Timer aria-hidden className="mr-1 inline size-3" />
                  {formatDuration(eta)}
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">{pct(target.strength)}</div>
              )}
            </div>
          </CastleLink>
        </li>
        );
      })}
    </ol>
  );
}
