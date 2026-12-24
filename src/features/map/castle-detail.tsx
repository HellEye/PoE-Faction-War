import { useMemo } from 'react';
import { FactionMark } from '../../components/faction-mark';
import type { CastleState, Faction } from '../../module_bindings/types';
import { pct } from '../factions/strength-bar';
import { CastleLink } from './castle-link';
import { formatFlags, formatTimeAgo, formatTimestamp } from './castle-status';
import { STRENGTH_TREND } from './map-config';
import { useNow } from './use-now';
import { colorForFaction, type LeagueCastle } from './use-league-data';
import {
  computeTrend,
  DEFAULT_TREND_OPTIONS,
  formatDuration,
  type StrengthPoint,
  type Trend,
  type TrendOptions,
} from './strength-trend';

const MICROS_PER_MINUTE = 60_000_000;

const TREND_OPTIONS: TrendOptions = {
  ...DEFAULT_TREND_OPTIONS,
  lookbackMicros: STRENGTH_TREND.lookbackMinutes * MICROS_PER_MINUTE,
  halfLifeMicros: STRENGTH_TREND.recencyHalfLifeMinutes * MICROS_PER_MINUTE,
  steadyPerHour: STRENGTH_TREND.steadyPercentPerHour / 100,
  thresholdStepPercent: STRENGTH_TREND.thresholdStepPercent,
};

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

  const trend = useMemo(
    () =>
      state
        ? computeTrend(
            {
              points: samples,
              current: state.relativeStrength,
              nowMicros,
              capturedAtMicros: Number(state.capturedAt.microsSinceUnixEpoch),
            },
            TREND_OPTIONS
          )
        : null,
    [samples, state, nowMicros]
  );

  const neighbours = useMemo(() => {
    const allied: LeagueCastle[] = [];
    const enemies: { castle: LeagueCastle; state: CastleState }[] = [];
    let unowned = 0;
    for (const index of castle.adjacentIndices) {
      const neighbour = castleByIndex.get(index);
      if (!neighbour) continue;
      const neighbourState = stateByIndex.get(index);
      if (!neighbourState?.faction) {
        unowned += 1;
      } else if (owner && neighbourState.faction === owner) {
        allied.push(neighbour);
      } else {
        enemies.push({ castle: neighbour, state: neighbourState });
      }
    }
    return { allied, enemies, unowned };
  }, [castle, castleByIndex, stateByIndex, owner]);

  return (
    <div className="flex flex-col gap-4 text-sm">
      <header className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{castle.name}</h2>
        <div className="flex items-center gap-2">
          {state ? (
            <>
              <FactionMark name={state.faction} color={ownerColor} />
              <span>{state.faction}</span>
              {state.account && <span className="text-muted-foreground">· {state.account}</span>}
            </>
          ) : (
            <span className="text-muted-foreground">Unowned</span>
          )}
        </div>
      </header>

      {state && trend && (
        <section className="flex flex-col gap-2" aria-label="Strength">
          <div className="flex items-baseline justify-between">
            <span className="text-muted-foreground">Strength</span>
            <span className="font-mono text-base">{pct(state.relativeStrength)}</span>
          </div>
          <StrengthGauge strength={state.relativeStrength} color={ownerColor} target={trend.targetPercent} />
          <TrendSummary trend={trend} />
        </section>
      )}

      {state && (
        <section className="flex flex-col gap-1" aria-label="Capture">
          <span className="text-muted-foreground">Captured</span>
          <time title={formatTimestamp(state.capturedAt)}>{formatTimeAgo(state.capturedAt, now)}</time>
        </section>
      )}

      <section className="flex flex-col gap-2" aria-label="Connections">
        <span className="text-muted-foreground">Connections</span>
        {castle.adjacentIndices.length === 0 ? (
          <span>No connected castles.</span>
        ) : (
          <>
            {owner && (
              <span>
                {neighbours.allied.length} allied {neighbours.allied.length === 1 ? 'castle' : 'castles'}
              </span>
            )}
            {neighbours.enemies.length > 0 && (
              <ul className="flex flex-col gap-1">
                {neighbours.enemies.map(({ castle: enemy, state: enemyState }) => (
                  <li key={enemy.index}>
                    <CastleLink castleId={enemy.index} className="flex items-center gap-2 rounded px-1 py-0.5 hover:bg-muted">
                      <FactionMark name={enemyState.faction} color={colorForFaction(enemyState.faction, factionByName)} />
                      <span className="flex-1 truncate">{enemy.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">{pct(enemyState.relativeStrength)}</span>
                    </CastleLink>
                  </li>
                ))}
              </ul>
            )}
            {neighbours.unowned > 0 && (
              <span className="text-muted-foreground">
                {neighbours.unowned} unowned {neighbours.unowned === 1 ? 'castle' : 'castles'}
              </span>
            )}
          </>
        )}
      </section>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
        <dt className="text-muted-foreground">Commanders</dt>
        <dd>{state?.commanders ?? '—'}</dd>
        <dt className="text-muted-foreground">Flags</dt>
        <dd>{formatFlags(state?.flags ?? [])}</dd>
      </dl>
    </div>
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

function TrendSummary({ trend }: { trend: Trend }) {
  const hasDelta = trend.deltaLookback !== null;
  const deltaPoints = hasDelta ? trend.deltaLookback! * 100 : 0;
  const deltaTone =
    !hasDelta || Math.abs(deltaPoints) < 0.05
      ? 'text-muted-foreground'
      : deltaPoints < 0
        ? 'text-red-400'
        : 'text-emerald-400';
  const directionLabel = {
    falling: 'Falling',
    rising: 'Rising',
    steady: 'Steady',
    unknown: 'Unknown',
  }[trend.direction];
  const rateLabel =
    trend.ratePerHour !== null && trend.direction !== 'unknown'
      ? `${trend.ratePerHour > 0 ? '+' : ''}${(trend.ratePerHour * 100).toFixed(1)} pts/h`
      : null;

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col rounded border border-border p-2">
          <span className="text-xs text-muted-foreground">Last {STRENGTH_TREND.lookbackMinutes} min</span>
          <span className={`font-mono ${deltaTone}`}>
            {hasDelta ? `${deltaPoints > 0 ? '+' : ''}${deltaPoints.toFixed(1)} pts` : '—'}
          </span>
        </div>
        <div className="flex flex-col rounded border border-border p-2">
          <span className="text-xs text-muted-foreground">Trend</span>
          <span>{directionLabel}</span>
          {rateLabel && <span className="font-mono text-xs text-muted-foreground">{rateLabel}</span>}
        </div>
      </div>
      <p className="text-muted-foreground">
        {trend.direction === 'unknown' && 'Not enough history yet.'}
        {trend.direction === 'steady' && 'Holding steady.'}
        {trend.targetPercent !== null && trend.etaMicros !== null && (
          <>
            Reaches <span className="text-foreground">{trend.targetPercent}%</span> in about{' '}
            <span className="text-foreground">{formatDuration(trend.etaMicros)}</span>.
          </>
        )}
      </p>
    </>
  );
}
