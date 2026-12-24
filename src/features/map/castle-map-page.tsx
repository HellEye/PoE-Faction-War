import { useMemo } from 'react';
import type { MultiPolygon } from 'polygon-clipping';
import { SiteHeader } from '../../components/site-header';
import { FactionMark } from '../../components/faction-mark';
import { getFactionIcon } from '../../lib/factions';
import { CastleMap } from './castle-map';
import { UNCLAIMED_COLOR, influenceRadiusBlocks } from './map-config';
import type { MapConnection, MapLayer, MapMarker } from './map-types';
import { formatFlags, formatTimestamp, isBloodMoon, isUnderAttack } from './castle-status';
import { colorForFaction, UNKNOWN_COLOR, useLeagueData } from './use-league-data';
import { landscapeBounds, resolveLandscape } from './landscape';
import { computeInfluenceRegions, unionRegions, type Bounds, type InfluenceRegion } from './geometry';
import { useMapStore } from './store';
import { FactionStrengthCompact } from '../factions/faction-strength-compact';
import { castlesForStrengthView, computeFactionStrength } from '../factions/faction-strength';
import { useStrengthViewStore } from '../factions/strength-view-store';

const MAP_PADDING = 100;
// The API gives small block coordinates; scale them to the landscape's map units.
const BLOCK_SCALE = 50;
const ATLAS_ANGLE = Math.PI / 4;

// The game's y axis points the opposite way to the screen's. Flip it, then rotate
// 45° counter-clockwise (on screen) so the map matches the isometric atlas view.
function toAtlasSpace(blockX: number, blockY: number): { x: number; y: number } {
  const x = blockX * BLOCK_SCALE;
  const y = -blockY * BLOCK_SCALE;
  const cos = Math.cos(ATLAS_ANGLE);
  const sin = Math.sin(ATLAS_ANGLE);
  return { x: x * cos + y * sin, y: -x * sin + y * cos };
}

export function CastleMapPage() {
  const { factions, castles, castleByIndex, stateByIndex, factionByName, ready } = useLeagueData();
  const selectedIndex = useMapStore(s => s.selectedCastleId);
  const selectCastle = useMapStore(s => s.selectCastle);

  const landscape = useMemo(() => resolveLandscape(), []);

  // Include landscape features so they can be panned to, not only castles.
  const bounds = useMemo<Bounds | null>(() => {
    if (castles.length === 0) return null;
    const positions = castles.map(c => toAtlasSpace(c.blockX, c.blockY));
    const xs = positions.map(p => p.x);
    const ys = positions.map(p => p.y);
    const castleBounds = {
      minX: Math.min(...xs) - MAP_PADDING,
      minY: Math.min(...ys) - MAP_PADDING,
      maxX: Math.max(...xs) + MAP_PADDING,
      maxY: Math.max(...ys) + MAP_PADDING,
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

  // Geometry depends only on castle positions and influence radii, not on ownership.
  const regionsByIndex = useMemo(() => {
    if (!bounds) return new Map<number, InfluenceRegion>();
    return computeInfluenceRegions(
      castles.map(c => ({
        id: c.index,
        ...toAtlasSpace(c.blockX, c.blockY),
        radius: influenceRadiusBlocks(c.index) * BLOCK_SCALE,
      })),
      bounds
    );
  }, [castles, bounds]);

  const layers = useMemo<MapLayer[]>(() => {
    const groups = new Map<string, { color: string; style: 'owned' | 'unknown'; regions: MultiPolygon[] }>();
    const unclaimed: MultiPolygon[] = [];
    for (const castle of castles) {
      const owner = stateByIndex.get(castle.index)?.faction;
      const key = owner !== undefined ? `faction-${owner}` : 'unknown';
      let group = groups.get(key);
      if (!group) {
        group = {
          color: colorForFaction(owner, factionByName),
          style: owner === undefined ? 'unknown' : 'owned',
          regions: [],
        };
        groups.set(key, group);
      }
      const region = regionsByIndex.get(castle.index);
      if (!region) continue;
      group.regions.push(region.claimed);
      unclaimed.push(region.unclaimed);
    }
    const ownedLayers = [...groups.entries()].map(([key, group]) => ({
      key,
      color: group.color,
      style: group.style,
      region: unionRegions(group.regions),
    }));
    // Drawn first so faction areas sit on top of the gray.
    return [
      { key: 'unclaimed', color: UNCLAIMED_COLOR, style: 'unclaimed', region: unionRegions(unclaimed) },
      ...ownedLayers,
    ];
  }, [castles, stateByIndex, factionByName, regionsByIndex]);

  // Each adjacent pair appears twice in the API, once per castle, so keep one line per pair.
  const connections = useMemo<MapConnection[]>(() => {
    const seen = new Set<string>();
    const result: MapConnection[] = [];
    for (const castle of castles) {
      for (const otherIndex of castle.adjacentIndices) {
        const key = castle.index < otherIndex ? `${castle.index}-${otherIndex}` : `${otherIndex}-${castle.index}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const other = castleByIndex.get(otherIndex);
        if (!other) continue;
        const owner = stateByIndex.get(castle.index)?.faction;
        const otherOwner = stateByIndex.get(otherIndex)?.faction;
        result.push({
          from: toAtlasSpace(castle.blockX, castle.blockY),
          to: toAtlasSpace(other.blockX, other.blockY),
          sameFaction: owner !== undefined && owner === otherOwner,
          color: colorForFaction(owner, factionByName),
        });
      }
    }
    return result;
  }, [castles, castleByIndex, stateByIndex, factionByName]);

  const markers = useMemo<MapMarker[]>(() => {
    return castles.map(castle => {
      const state = stateByIndex.get(castle.index);
      const flags = state?.flags ?? [];
      const owner = state?.faction;
      const position = toAtlasSpace(castle.blockX, castle.blockY);
      return {
        id: castle.index,
        name: castle.name,
        x: position.x,
        y: position.y,
        color: colorForFaction(owner, factionByName),
        icon: owner !== undefined ? getFactionIcon(owner) : undefined,
        underAttack: isUnderAttack(flags),
        bloodMoon: isBloodMoon(flags),
      };
    });
  }, [castles, stateByIndex, factionByName]);

  const selectedCastle = selectedIndex !== null ? castleByIndex.get(selectedIndex) : undefined;
  const selectedState = selectedIndex !== null ? stateByIndex.get(selectedIndex) : undefined;
  const frontlineOnly = useStrengthViewStore(s => s.frontlineOnly);
  const strengthOverview = useMemo(
    () => computeFactionStrength(castlesForStrengthView(castles, frontlineOnly), stateByIndex, factions),
    [castles, stateByIndex, factions, frontlineOnly]
  );
  const selectedOwner = selectedState !== undefined ? factionByName.get(selectedState.faction) : undefined;

  const castleNameByIndex = (index: number) => castleByIndex.get(index)?.name ?? `Castle ${index}`;

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 p-6 lg:h-screen">
      <SiteHeader current="map" />

      {!ready ? (
        <p className="text-muted-foreground">Loading map…</p>
      ) : !bounds ? (
        <p className="text-muted-foreground">No castles yet.</p>
      ) : (
        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="h-[55svh] min-h-[320px] lg:h-auto lg:min-h-[400px]">
            <CastleMap
              bounds={bounds}
              landscape={landscape}
              layers={layers}
              connections={connections}
              markers={markers}
              selectedId={selectedIndex}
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
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
                  <dt className="text-muted-foreground">Name</dt>
                  <dd>{selectedCastle.name}</dd>
                  <dt className="text-muted-foreground">Owner</dt>
                  <dd>
                    {selectedState ? (
                      <span className="inline-flex items-center gap-2">
                        <FactionMark
                          name={selectedState.faction}
                          color={selectedOwner?.color ?? UNKNOWN_COLOR}
                        />
                        {selectedState.faction}
                      </span>
                    ) : (
                      'Unknown'
                    )}
                  </dd>
                  <dt className="text-muted-foreground">Account</dt>
                  <dd>{selectedState?.account || '—'}</dd>
                  <dt className="text-muted-foreground">Captured</dt>
                  <dd>{formatTimestamp(selectedState?.capturedAt)}</dd>
                  <dt className="text-muted-foreground">Strength</dt>
                  <dd>{selectedState ? `${(selectedState.relativeStrength * 100).toFixed(1)}%` : '—'}</dd>
                  <dt className="text-muted-foreground">Commanders</dt>
                  <dd>{selectedState?.commanders ?? '—'}</dd>
                  <dt className="text-muted-foreground">Flags</dt>
                  <dd>{formatFlags(selectedState?.flags ?? [])}</dd>
                  <dt className="text-muted-foreground">Adjacent</dt>
                  <dd>
                    {selectedCastle.adjacentIndices.length > 0
                      ? selectedCastle.adjacentIndices.map(castleNameByIndex).join(', ')
                      : '—'}
                  </dd>
                </dl>
              ) : (
                <p className="text-muted-foreground">Select a castle on the map.</p>
              )}
            </section>

            <FactionStrengthCompact overview={strengthOverview} frontlineOnly={frontlineOnly} />

            <section className="rounded-lg border p-4 max-lg:hidden">
              <h2 className="mb-3 font-semibold">Key</h2>
              <ul className="flex flex-col gap-1 text-muted-foreground">
                <li>Amber triangle: under attack</li>
                <li>Red drop: blood moon</li>
                <li>Gray area: beyond the castle's influence</li>
                <li>Solid line: adjacent castles, same faction</li>
                <li>Dashed line: adjacent castles, different faction</li>
              </ul>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
