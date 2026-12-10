import { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import { useSpacetimeDB, useTable } from 'spacetimedb/react';
import type { MultiPolygon } from 'polygon-clipping';
import { tables } from '../../module_bindings';
import { FactionMark } from '../../components/faction-mark';
import { ThemeToggle } from '../../components/theme-toggle';
import { UserMenu } from '../auth/user-menu';
import { getFactionIcon } from '../../lib/factions';
import { CastleMap, type MapLayer, type MapMarker } from './castle-map';
import { CastleReport } from './castle-report';
import { CastleDetails, useCastleDetails } from './castle-details';
import { formatTimestamp, isStale, useNowMicros } from './castle-status';
import { landscapeBounds, resolveLandscape } from './landscape';
import {
  computeInfluenceRegions,
  multiPolygonToPath,
  unionRegions,
  type Bounds,
} from './geometry';
import { useMapStore } from './store';

const MAP_PADDING = 60;
const UNKNOWN_COLOR = '#64748b';

export function CastleMapPage() {
  const { isActive } = useSpacetimeDB();
  const [factions, factionsReady] = useTable(tables.faction);
  const [castles, castlesReady] = useTable(tables.castle);
  const [states] = useTable(tables.castleState);
  const { infoById, mapsById } = useCastleDetails();
  const nowMicros = useNowMicros();
  const selectedId = useMapStore(s => s.selectedCastleId);
  const selectCastle = useMapStore(s => s.selectCastle);

  const factionById = useMemo(() => new Map(factions.map(f => [f.id, f])), [factions]);
  const stateById = useMemo(() => new Map(states.map(s => [s.castleId, s])), [states]);
  const castleById = useMemo(() => new Map(castles.map(c => [c.id, c])), [castles]);

  const landscape = useMemo(() => resolveLandscape(), []);

  // Include landscape features so they can be panned to, not only castles.
  const bounds = useMemo<Bounds | null>(() => {
    if (castles.length === 0) return null;
    const castleBounds = {
      minX: Math.min(...castles.map(c => c.x)) - MAP_PADDING,
      minY: Math.min(...castles.map(c => c.y)) - MAP_PADDING,
      maxX: Math.max(...castles.map(c => c.x)) + MAP_PADDING,
      maxY: Math.max(...castles.map(c => c.y)) + MAP_PADDING,
    };
    const extra = landscapeBounds(landscape);
    if (!extra) return castleBounds;
    return {
      minX: Math.min(castleBounds.minX, extra.minX - MAP_PADDING),
      minY: Math.min(castleBounds.minY, extra.minY - MAP_PADDING),
      maxX: Math.max(castleBounds.maxX, extra.maxX + MAP_PADDING),
      maxY: Math.max(castleBounds.maxY, extra.maxY + MAP_PADDING),
    };
  }, [castles, landscape]);

  // Geometry depends only on castle positions and radii, not on ownership.
  const regionsById = useMemo(() => {
    if (!bounds) return new Map();
    return computeInfluenceRegions(
      castles.map(c => ({ id: c.id, x: c.x, y: c.y, radius: c.influenceRadius })),
      bounds
    );
  }, [castles, bounds]);

  const layers = useMemo<MapLayer[]>(() => {
    const groups = new Map<string, { color: string; unknown: boolean; regions: MultiPolygon[] }>();
    for (const castle of castles) {
      const ownerId = stateById.get(castle.id)?.ownerFaction;
      const faction = ownerId !== undefined ? factionById.get(ownerId) : undefined;
      const key = faction ? `faction-${faction.id}` : 'unknown';
      let group = groups.get(key);
      if (!group) {
        group = {
          color: faction?.color ?? UNKNOWN_COLOR,
          unknown: !faction,
          regions: [],
        };
        groups.set(key, group);
      }
      const region = regionsById.get(castle.id);
      if (region) group.regions.push(region);
    }
    return [...groups.entries()].map(([key, group]) => ({
      key,
      color: group.color,
      unknown: group.unknown,
      path: multiPolygonToPath(unionRegions(group.regions)),
    }));
  }, [castles, stateById, factionById, regionsById]);

  const markers = useMemo<MapMarker[]>(() => {
    return castles.map(castle => {
      const state = stateById.get(castle.id);
      const owner = state?.ownerFaction !== undefined ? factionById.get(state.ownerFaction) : undefined;
      const pendingFaction =
        state?.pendingFaction !== undefined ? factionById.get(state.pendingFaction) : undefined;
      return {
        id: castle.id,
        name: castle.name,
        x: castle.x,
        y: castle.y,
        color: owner?.color ?? UNKNOWN_COLOR,
        icon: owner ? getFactionIcon(owner.name) : undefined,
        contested: state?.contested ?? false,
        locked: state?.locked ?? false,
        stale: isStale(state?.lastConfirmedAt, nowMicros),
        pending: pendingFaction
          ? { color: pendingFaction.color, progress: state?.pendingProgress ?? 0 }
          : undefined,
      };
    });
  }, [castles, stateById, factionById, nowMicros]);

  const selectedCastle = selectedId !== null ? castleById.get(selectedId) : undefined;
  const selectedState = selectedId !== null ? stateById.get(selectedId) : undefined;
  const selectedOwner =
    selectedState?.ownerFaction !== undefined ? factionById.get(selectedState.ownerFaction) : undefined;
  const selectedPendingFaction =
    selectedState?.pendingFaction !== undefined ? factionById.get(selectedState.pendingFaction) : undefined;
  const selectedStale = isStale(selectedState?.lastConfirmedAt, nowMicros);

  const ready = castlesReady && factionsReady;

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 p-6 lg:h-screen">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        <div className="flex items-baseline gap-6">
          <h1 className="text-2xl font-semibold">PoE 2 Faction War</h1>
          <nav className="flex gap-4 text-sm">
            <Link to="/" className="font-medium">Map</Link>
            <Link to="/castles" className="text-muted-foreground hover:text-foreground">Castles</Link>
            <Link to="/activity" className="text-muted-foreground hover:text-foreground">Activity</Link>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <span className={isActive ? 'text-sm text-green-600' : 'text-sm text-red-600'}>
            {isActive ? 'Live' : 'Offline'}
          </span>
          <UserMenu />
          <ThemeToggle />
        </div>
      </header>

      {!ready ? (
        <p className="text-muted-foreground">Loading map…</p>
      ) : !bounds ? (
        <p className="text-muted-foreground">No castles yet.</p>
      ) : (
        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[1fr_280px]">
          <div className="h-[55svh] min-h-[320px] lg:h-auto lg:min-h-[400px]">
            <CastleMap
              bounds={bounds}
              landscape={landscape}
              layers={layers}
              markers={markers}
              selectedId={selectedId}
              onSelect={selectCastle}
            />
          </div>

          {/* Below lg the selected castle becomes a bottom sheet, hidden until a castle is picked. */}
          <aside
            className={`flex flex-col gap-6 overflow-y-auto text-sm lg:min-h-0 ${
              selectedCastle
                ? 'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:max-h-[50svh] max-lg:rounded-t-2xl max-lg:border-t max-lg:bg-background max-lg:p-4 max-lg:shadow-2xl'
                : 'max-lg:hidden'
            }`}
          >
            <section className="rounded-lg border p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold">Selected castle</h2>
                {selectedCastle && (
                  <button
                    type="button"
                    onClick={() => selectCastle(null)}
                    className="text-xs text-muted-foreground underline hover:text-foreground lg:hidden"
                  >
                    Close
                  </button>
                )}
              </div>
              {selectedCastle ? (
                <>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
                    <dt className="text-muted-foreground">Name</dt>
                    <dd>{selectedCastle.name}</dd>
                    <dt className="text-muted-foreground">Owner</dt>
                    <dd>
                      {selectedOwner ? (
                        <span className="inline-flex items-center gap-2">
                          <FactionMark name={selectedOwner.name} color={selectedOwner.color} />
                          {selectedOwner.name}
                        </span>
                      ) : (
                        'Unknown'
                      )}
                    </dd>
                    <dt className="text-muted-foreground">Confidence</dt>
                    <dd className="capitalize">{selectedState?.confidence || '—'}</dd>
                    <dt className="text-muted-foreground">Since</dt>
                    <dd>{formatTimestamp(selectedState?.since)}</dd>
                    <dt className="text-muted-foreground">Confirmed</dt>
                    <dd>
                      {formatTimestamp(selectedState?.lastConfirmedAt)}
                      {selectedStale && <span className="ml-2 text-red-600">Stale (7+ days)</span>}
                    </dd>
                    <dt className="text-muted-foreground">Flags</dt>
                    <dd>
                      {[
                        selectedState?.contested && 'Contested',
                        selectedState?.locked && 'Locked',
                      ].filter(Boolean).join(', ') || '—'}
                    </dd>
                    {selectedCastle.notes && (
                      <>
                        <dt className="text-muted-foreground">Notes</dt>
                        <dd>{selectedCastle.notes}</dd>
                      </>
                    )}
                  </dl>
                  <CastleDetails
                    info={infoById.get(selectedCastle.id)}
                    maps={mapsById.get(selectedCastle.id) ?? []}
                  />
                  <CastleReport
                    castleId={selectedCastle.id}
                    factions={factions}
                    pendingFaction={selectedPendingFaction}
                    pendingProgress={selectedState?.pendingProgress ?? 0}
                  />
                </>
              ) : (
                <p className="text-muted-foreground">Select a castle on the map.</p>
              )}
            </section>

            <section className="rounded-lg border p-4 max-lg:hidden">
              <h2 className="mb-3 font-semibold">Legend</h2>
              <ul className="flex flex-col gap-2">
                {factions.map(faction => (
                  <li key={faction.id} className="flex items-center gap-2">
                    <FactionMark name={faction.name} color={faction.color} />
                    {faction.name}
                  </li>
                ))}
                <li className="flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{ backgroundColor: UNKNOWN_COLOR }} />
                  Unknown (dashed border)
                </li>
              </ul>
              <ul className="mt-4 flex flex-col gap-1 text-muted-foreground">
                <li>Amber triangle: contested</li>
                <li>Lock: locked</li>
                <li>Red clock: not confirmed in 7+ days</li>
                <li>Ring around marker: pending flip progress</li>
              </ul>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
