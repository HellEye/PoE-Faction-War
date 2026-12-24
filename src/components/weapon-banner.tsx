import { useMemo } from 'react';
import { Bomb } from 'lucide-react';
import { useLeagueDataStore } from '../features/data/league-data-store';
import { nextWeaponState, readyAtMs } from '../features/map/castle-status';
import { CastleLink } from '../features/map/castle-link';
import { WeaponCountdown } from '../features/map/weapon-countdown';

/** Header banner counting down to the soonest weapon. Renders nothing when no castle has a weapon. */
export function WeaponBanner() {
  const states = useLeagueDataStore(s => s.states);
  const castles = useLeagueDataStore(s => s.castles);

  const weapon = useMemo(() => nextWeaponState(states), [states]);
  const castleName = useMemo(
    () => castles.find(c => c.index === weapon?.index)?.name,
    [castles, weapon]
  );
  if (!weapon) return null;

  return (
    <div className="flex basis-full flex-wrap items-center gap-2 rounded-md bg-purple-500/15 px-3 py-2 text-sm text-purple-700 dark:text-purple-300">
      <Bomb aria-hidden className="size-4" />
      <span className="font-medium">Weapon</span>
      <CastleLink castleId={weapon.index} className="underline-offset-2 hover:underline">
        {castleName ?? `Castle ${weapon.index}`}
      </CastleLink>
      <span className="text-muted-foreground">·</span>
      <WeaponCountdown readyAtMs={readyAtMs(weapon.weaponReadyAt)} />
    </div>
  );
}
