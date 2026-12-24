import { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import { FactionMark } from '../../components/faction-mark';
import type { CastleState, Faction } from '../../module_bindings/types';
import { pct } from '../factions/strength-bar';
import { useFactionSelectionStore } from '../settings/faction-selection-store';
import { CastleLink } from './castle-link';
import { isUnderAttack } from './castle-status';
import { computeEnemyFrontlineTargets } from './frontline-targets';
import { colorForFaction, type LeagueCastle } from './use-league-data';

const compactNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

function formatPower(power: number | null): string {
  return power === null ? '—' : compactNumber.format(power);
}

type Props = {
  castles: readonly LeagueCastle[];
  stateByIndex: ReadonlyMap<number, CastleState>;
  factionByName: ReadonlyMap<string, Faction>;
};

// Weakest enemy castles bordering the user's faction, ranked by estimated army power.
export function FrontlineTargetsPanel({ castles, stateByIndex, factionByName }: Props) {
  const ownFaction = useFactionSelectionStore(s => s.ownFaction);
  const targets = useMemo(
    () => (ownFaction === null ? [] : computeEnemyFrontlineTargets(castles, stateByIndex, ownFaction)),
    [castles, stateByIndex, ownFaction]
  );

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
      {targets.map((target, rank) => (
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
              <div className="text-xs text-muted-foreground">{pct(target.strength)}</div>
            </div>
          </CastleLink>
        </li>
      ))}
    </ol>
  );
}
