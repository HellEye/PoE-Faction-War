import { useMemo, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bomb,
  ChevronRight,
  Calculator,
  Droplet,
  Flag,
  History,
  Shield,
  Sword,
  Swords,
  Timer,
  TriangleAlert,
  Users,
} from 'lucide-react';
import { FactionMark } from '../../components/faction-mark';
import type { CastleState, Faction } from '../../module_bindings/types';
import { pct } from '../factions/strength-bar';
import { CastleLink, CopyCastleLinkButton, castleMapLink } from './castle-link';
import { estimateArmyPower } from './army-power';
import { expectedHourlyBreakdown, FALLOFF_PER_HOUR, type FalloffBreakdown } from './strength-falloff';
import { formatTimeAgo, formatTimestamp, flagLabel, hasWeapon, isBloodMoon, isUnderAttack, readyAtMs } from './castle-status';
import { WeaponCountdown } from './weapon-countdown';
import { STRENGTH_TREND } from './map-config';
import { useNow } from './use-now';
import { colorForFaction, type LeagueCastle } from './use-league-data';
import { formatDuration, type StrengthPoint, type Trend } from './strength-trend';
import { castleTrend } from './castle-trend';
import { microsUntilArmyPower } from './army-eta';
import { useArmyStrengthStore } from '../settings/army-strength-store';
import { useFactionSelectionStore } from '../settings/faction-selection-store';

type CastleDetailProps = {
  castle: LeagueCastle;
  state: CastleState | undefined;
  castleByIndex: Map<number, LeagueCastle>;
  stateByIndex: Map<number, CastleState>;
  factionByName: Map<string, Faction>;
  samples: readonly StrengthPoint[];
};

export function CastleDetail({ castle, state, castleByIndex, stateByIndex, factionByName, samples }: CastleDetailProps) {
  const now = useNow();
  const nowMicros = now * 1000;
  const owner = state?.faction;
  const ownerColor = colorForFaction(owner, factionByName);

  const trend = useMemo(() => (state ? castleTrend(state, samples, nowMicros) : null), [samples, state, nowMicros]);

  // Enemies first, since they are what threatens the castle.
  const neighbours = useMemo(() => {
    const rank = { enemy: 0, unowned: 1, allied: 2 };
    return castle.adjacentIndices
      .flatMap(index => {
        const neighbour = castleByIndex.get(index);
        if (!neighbour) return [];
        const neighbourState = stateByIndex.get(index);
        const relation: keyof typeof rank = !neighbourState?.faction
          ? 'unowned'
          : neighbourState.faction === owner
            ? 'allied'
            : 'enemy';
        return [{ castle: neighbour, state: neighbourState, relation }];
      })
      .sort((a, b) => rank[a.relation] - rank[b.relation]);
  }, [castle, castleByIndex, stateByIndex, owner]);

  const enemyCount = neighbours.filter(n => n.relation === 'enemy').length;
  const alliedCount = neighbours.filter(n => n.relation === 'allied').length;

  const enemyCastles = useMemo<CommanderEnemy[]>(
    () =>
      neighbours
        .filter(n => n.relation === 'enemy')
        .map(n => ({
          castle: n.castle,
          commanders: n.state?.commanders ?? 0,
          color: colorForFaction(n.state?.faction, factionByName),
        }))
        .sort((a, b) => b.commanders - a.commanders),
    [neighbours, factionByName]
  );

  const expectedBreakdown = useMemo(
    () => (state && owner ? expectedHourlyBreakdown(state.commanders, enemyCastles) : null),
    [state, owner, enemyCastles]
  );
  const expectedRate = expectedBreakdown?.total ?? null;

  const held = useMemo(() => {
    if (!owner) return 0;
    let count = 0;
    for (const s of stateByIndex.values()) if (s.faction === owner) count += 1;
    return count;
  }, [owner, stateByIndex]);

  const armyPower = useMemo(() => (state && owner ? estimateArmyPower(held, state.relativeStrength) : null), [state, owner, held]);

  const userArmy = useArmyStrengthStore(s => s.armyStrength);
  const ownFaction = useFactionSelectionStore(s => s.ownFaction);
  // Hidden for the user's own castles, since their army does not threaten them.
  const armyEtaMicros = useMemo(
    () =>
      state && trend && owner && owner !== ownFaction && userArmy !== null
        ? microsUntilArmyPower({ castles: held, strength: state.relativeStrength, trend, armyPower: userArmy })
        : null,
    [state, trend, owner, ownFaction, held, userArmy]
  );

  return (
    <div className="flex flex-col gap-3 text-sm">
      <header className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 text-base font-semibold">{castle.name}</h2>
          <CopyCastleLinkButton castleId={castle.index} />
        </div>
        <div className="flex items-center gap-2">
          {state ? (
            <>
              <FactionMark name={state.faction} color={ownerColor} />
              <span>{state.faction}</span>
              {state.account && <span className="truncate text-muted-foreground">· {state.account}</span>}
            </>
          ) : (
            <span className="text-muted-foreground">Unowned</span>
          )}
        </div>
        {state && state.flags.length > 0 && <FlagChips flags={state.flags} />}
        {state && hasWeapon(state.flags) && (
          <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300">
            <Bomb aria-hidden className="size-3.5" />
            <span>Weapon</span>
            <WeaponCountdown readyAtMs={readyAtMs(state.weaponReadyAt)} />
          </div>
        )}
      </header>

      {state && trend && (
        <section className="flex flex-col gap-2" aria-label="Strength">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-2xl leading-none">{pct(state.relativeStrength)}</span>
            <TrendRate trend={trend} expectedRate={expectedRate} />
          </div>
          <StrengthGauge strength={state.relativeStrength} color={ownerColor} target={trend.targetPercent} />
          <TrendDetails trend={trend} />
          {(expectedBreakdown || trend.deltaLookback !== null) && (
            <StrengthBreakdown
              trend={trend}
              breakdown={expectedBreakdown}
              enemyCount={enemyCount}
              strength={state.relativeStrength}
            />
          )}
        </section>
      )}

      {state && (
        <dl className="grid grid-cols-2 gap-2">
          <Stat icon={<Flag className="size-4" />} label="Captured" title={formatTimestamp(state.capturedAt)}>
            {formatTimeAgo(state.capturedAt, now)}
          </Stat>
          <Stat icon={<Users className="size-4" />} label="Commanders">
            {state.commanders}
          </Stat>
          {armyPower !== null && (
            <Stat
              icon={<Sword className="size-4" />}
              label="Estimated army power"
              className="col-span-2"
              title="Estimate from an unofficial formula, rounded to the nearest 1,000"
            >
              {armyPower.power.toLocaleString()}
              {!armyPower.exact && <span className="ml-1 text-xs text-muted-foreground">(estimate)</span>}
              {armyEtaMicros !== null && userArmy !== null && (
                <span
                  className="block text-xs text-muted-foreground"
                  title="Time until this castle's army falls to yours, at its current rate (estimate)"
                >
                  Reaches {userArmy.toLocaleString()} in {formatDuration(armyEtaMicros)}
                </span>
              )}
            </Stat>
          )}
        </dl>
      )}

      {state && owner && (
        <CommanderBreakdown commanders={state.commanders} enemies={enemyCastles} ownerColor={ownerColor} />
      )}

      {neighbours.length > 0 && (
        <details className="group border-t pt-2">
          <summary className="flex cursor-pointer list-none items-center justify-between rounded py-1 text-xs text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-1">
              <ChevronRight aria-hidden className="size-3.5 transition-transform group-open:rotate-90" />
              Connections
            </span>
            {owner ? (
              <span className="flex gap-3 tabular-nums">
                <Count icon={<Swords className="size-3.5" />} value={enemyCount} label="Enemy castles" />
                <Count icon={<Shield className="size-3.5" />} value={alliedCount} label="Allied castles" />
              </span>
            ) : (
              <span className="tabular-nums">{neighbours.length}</span>
            )}
          </summary>
          <ul className="mt-1 flex flex-col">
            {neighbours.map(({ castle: neighbour, state: neighbourState, relation }) => {
              const color = colorForFaction(neighbourState?.faction, factionByName);
              return (
                <li key={neighbour.index}>
                  <CastleLink castleId={neighbour.index} className="flex items-center gap-2 rounded px-1 py-1 hover:bg-muted">
                    <FactionMark name={neighbourState?.faction ?? 'Unowned'} color={color} />
                    <span className="sr-only">
                      {neighbourState?.faction ?? 'Unowned'}, {relation}
                    </span>
                    <span className="flex-1 truncate">{neighbour.name}</span>
                    {relation === 'enemy' && owner && <Swords aria-hidden className="size-3.5 text-muted-foreground" />}
                    {neighbourState && (
                      <>
                        <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full"
                            style={{ width: pct(neighbourState.relativeStrength), backgroundColor: color }}
                          />
                        </span>
                        <span className="w-12 text-right font-mono text-xs text-muted-foreground">
                          {pct(neighbourState.relativeStrength)}
                        </span>
                      </>
                    )}
                  </CastleLink>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}

type CommanderEnemy = {
  castle: LeagueCastle;
  commanders: number;
  color: string;
};

function formatNet(net: number): string {
  return net > 0 ? `+${net}` : `${net}`;
}

function CommanderBreakdown({
  commanders,
  enemies,
  ownerColor,
}: {
  commanders: number;
  enemies: readonly CommanderEnemy[];
  ownerColor: string;
}) {
  const enemyTotal = enemies.reduce((sum, enemy) => sum + enemy.commanders, 0);
  // Both bars share one scale, so their lengths can be compared directly.
  const scale = Math.max(commanders, enemyTotal);
  const share = (value: number) => (scale > 0 ? (value / scale) * 100 : 0);
  const net = commanders - enemyTotal;
  const bonus = FALLOFF_PER_HOUR.perCommanderAdvantage * Math.max(0, net);

  const summary =
    net > 0
      ? `${net} ahead, ${formatSigned(bonus, 2)}/h. Enemies need ${net} more commanders to remove the bonus.`
      : net < 0
        ? `${-net} behind, no bonus. This castle needs ${-net} more commanders to gain one.`
        : 'Level, no bonus. Adding commanders to either side would change it.';

  return (
    <details className="group border-t pt-2">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded py-1 text-xs text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-1">
          <ChevronRight aria-hidden className="size-3.5 transition-transform group-open:rotate-90" />
          Commander balance
        </span>
        <span className="flex items-center gap-1 font-mono tabular-nums" title="Commanders here minus adjacent enemy commanders">
          <Users aria-hidden className="size-3.5" />
          {formatNet(net)}
        </span>
      </summary>
      <div className="mt-1 flex flex-col gap-2 text-xs">
        <div className="grid grid-cols-[6rem_1fr_3rem] items-center gap-2">
          <span className="truncate">This castle</span>
          <span aria-hidden className="h-3 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full rounded-full"
              style={{ width: `${share(commanders)}%`, backgroundColor: ownerColor }}
            />
          </span>
          <span className="text-right font-mono tabular-nums" title="Commanders stationed here">
            {commanders}
          </span>
        </div>

        <div className="grid grid-cols-[6rem_1fr_3rem] items-center gap-2">
          <span className="truncate">Adjacent enemies ({enemies.length})</span>
          <span aria-hidden className="h-3 overflow-hidden rounded-full bg-muted">
            <span className="flex h-full rounded-full" style={{ width: `${share(enemyTotal)}%` }}>
              {enemies.map(enemy =>
                enemy.commanders > 0 ? (
                  <Link
                    key={enemy.castle.index}
                    {...castleMapLink(enemy.castle.index)}
                    aria-label={`${enemy.castle.name}: ${enemy.commanders} commanders`}
                    title={`${enemy.castle.name}: ${enemy.commanders} commanders (${Math.round((enemy.commanders / enemyTotal) * 100)}% of enemy total)`}
                    className="h-full hover:brightness-125"
                    style={{ flex: `${enemy.commanders} 1 0%`, backgroundColor: enemy.color }}
                  />
                ) : null
              )}
            </span>
          </span>
          <span className="text-right font-mono tabular-nums" title="Commanders in adjacent enemy castles">
            {enemyTotal}
          </span>
        </div>

        {enemies.length > 0 ? (
          <ul className="flex flex-col">
            {enemies.map(enemy => (
              <li key={enemy.castle.index}>
                <CastleLink castleId={enemy.castle.index} className="flex items-center gap-2 rounded px-1 py-0.5 hover:bg-muted">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: enemy.color }} />
                  <span className="flex-1 truncate">{enemy.castle.name}</span>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    {enemy.commanders}
                    {enemyTotal > 0 && <span className="ml-1">({Math.round((enemy.commanders / enemyTotal) * 100)}%)</span>}
                  </span>
                </CastleLink>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No adjacent enemy castles.</p>
        )}

        <p className="text-muted-foreground">{summary}</p>
      </div>
    </details>
  );
}

function FlagChips({ flags }: { flags: readonly string[] }) {
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Flags">
      {flags.map(flag => {
        const attack = isUnderAttack([flag]);
        const blood = isBloodMoon([flag]);
        const weapon = hasWeapon([flag]);
        const tone = attack
          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
          : blood
            ? 'bg-red-500/15 text-red-600 dark:text-red-400'
            : weapon
              ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
              : 'bg-muted text-muted-foreground';
        return (
          <li key={flag} className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
            {attack && <TriangleAlert aria-hidden className="size-3.5" />}
            {blood && <Droplet aria-hidden className="size-3.5" />}
            {weapon && <Bomb aria-hidden className="size-3.5" />}
            {flagLabel(flag)}
          </li>
        );
      })}
    </ul>
  );
}

function Stat({
  icon,
  label,
  title,
  className,
  children,
}: {
  icon: ReactNode;
  label: string;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-md bg-muted/50 px-2 py-1.5 ${className ?? ''}`}
      title={title ? `${label}: ${title}` : label}
    >
      <dt className="text-muted-foreground">
        <span aria-hidden>{icon}</span>
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}

function Count({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <span className="flex items-center gap-1" title={label}>
      <span aria-hidden>{icon}</span>
      <span className="sr-only">{label}:</span>
      {value}
    </span>
  );
}

function StrengthGauge({ strength, color, target }: { strength: number; color: string; target: number | null }) {
  const width = pct(strength);
  return (
    <div
      role="meter"
      aria-label="Castle strength"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(strength * 100)}
      className="relative h-3 overflow-hidden rounded-full bg-muted"
    >
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width, backgroundColor: color }} />
      {Array.from({ length: 9 }, (_, i) => (i + 1) * 10).map(tick => (
        <div
          key={tick}
          className="absolute inset-y-0 w-px bg-background/60"
          style={{ left: `${tick}%` }}
        />
      ))}
      {target !== null && (
        <div
          title={`Target ${target}%`}
          className="absolute -inset-y-0.5 w-0.5 bg-foreground"
          style={{ left: `${target}%` }}
        />
      )}
    </div>
  );
}

const TREND_DISPLAY: Record<'rising' | 'falling', { icon: typeof ArrowUp; label: string; tone: string }> = {
  rising: { icon: ArrowUp, label: 'Rising', tone: 'text-emerald-600 dark:text-emerald-400' },
  falling: { icon: ArrowDown, label: 'Falling', tone: 'text-red-600 dark:text-red-400' },
};

const EXPECTED_TITLE = 'Expected change per hour from the unofficial formula (estimate)';

// Signed percentage points. Rounds first so a tiny negative does not show as "-0.0%".
function formatSigned(fraction: number, decimals = 1): string {
  const value = Number((fraction * 100).toFixed(decimals));
  return `${value > 0 ? '+' : ''}${value.toFixed(decimals)}%`;
}

// Changes below this rate (0.05% per hour) are shown as flat.
const FLAT_RATE_PER_HOUR = 0.0005;

// Signed percentage points, or null when the change is too small to show.
function formatChange(fraction: number | null): string | null {
  if (fraction === null || Math.abs(fraction) < FLAT_RATE_PER_HOUR) return null;
  return formatSigned(fraction);
}

function TrendRate({ trend, expectedRate }: { trend: Trend; expectedRate: number | null }) {
  if (trend.direction === 'rising' || trend.direction === 'falling') {
    const { icon: Icon, label, tone } = TREND_DISPLAY[trend.direction];
    return (
      <span className={`flex items-center gap-1 ${tone}`} title={label}>
        <Icon aria-hidden className="size-6" />
        <span className="sr-only">{label}</span>
        <span className="font-mono">{formatChange(trend.ratePerHour)}/h</span>
      </span>
    );
  }
  // No usable live average, so fall back to the calculated change.
  if (expectedRate === null) return null;
  const Icon = expectedRate < 0 ? ArrowDown : expectedRate > 0 ? ArrowUp : ArrowRight;
  return (
    <span className="flex items-center gap-1 text-muted-foreground" title={EXPECTED_TITLE}>
      <Icon aria-hidden className="size-6" />
      <span className="sr-only">{EXPECTED_TITLE}</span>
      <span className="font-mono">{formatSigned(expectedRate)}/h</span>
    </span>
  );
}

function TrendDetails({ trend }: { trend: Trend }) {
  if (trend.targetPercent === null || trend.etaMicros === null) return null;
  return (
    <div className="flex justify-end font-mono text-xs text-muted-foreground">
      <span className="flex items-center gap-1" title="Estimated time to the marker">
        <Timer aria-hidden className="size-3.5" />
        {trend.targetPercent}% in {formatDuration(trend.etaMicros)}
      </span>
    </div>
  );
}

function StrengthBreakdown({
  trend,
  breakdown,
  enemyCount,
  strength,
}: {
  trend: Trend;
  breakdown: FalloffBreakdown | null;
  enemyCount: number;
  strength: number;
}) {
  const delta = formatChange(trend.deltaLookback);
  const lookback = `Change in the last ${STRENGTH_TREND.lookbackMinutes} min`;
  // Only defined once a live rate exists, so the difference is meaningful. Hidden at full strength or when
  // the observed change is flat, since any gap there is not a real extra source.
  const showOther = trend.ratePerHour !== null && strength < 1 && formatChange(trend.ratePerHour) !== null;
  const other = breakdown && trend.ratePerHour !== null && showOther ? trend.ratePerHour - breakdown.total : null;

  return (
    <details className="group border-t pt-2">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded py-1 text-xs text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-1">
          <ChevronRight aria-hidden className="size-3.5 transition-transform group-open:rotate-90" />
          Strength breakdown
        </span>
        <span className="flex gap-3 font-mono tabular-nums">
          {delta && (
            <span className="flex items-center gap-1" title={lookback}>
              <History aria-hidden className="size-3.5" />
              <span className="sr-only">{lookback}:</span>
              {delta}
            </span>
          )}
          {breakdown && (
            <span className="flex items-center gap-1" title={EXPECTED_TITLE}>
              <Calculator aria-hidden className="size-3.5" />
              <span className="sr-only">{EXPECTED_TITLE}:</span>
              {formatSigned(breakdown.total)}/h
            </span>
          )}
        </span>
      </summary>
      {breakdown ? (
        <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
          <dt title="Gained by the castle itself each hour">Baseline</dt>
          <dd>{formatSigned(breakdown.baseline, 2)}</dd>
          <dt title="Gained for each commander more than all adjacent enemy castles combined have">Commanders</dt>
          <dd>{formatSigned(breakdown.commanders, 2)}</dd>
          <dt title="Lost to each adjacent enemy castle">Sieging ({enemyCount} adjacent)</dt>
          <dd>{formatSigned(breakdown.sieges, 2)}</dd>
          {other !== null && (
            <>
              <dt title="Likely comes from capturing adjacent maps">Other sources</dt>
              <dd>{formatSigned(other, 2)}</dd>
            </>
          )}
        </dl>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">Unowned castles have no formula.</p>
      )}
    </details>
  );
}
