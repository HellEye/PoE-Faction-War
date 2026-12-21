import { useMemo } from 'react';
import type { MultiPolygon } from 'polygon-clipping';
import { SiteHeader } from '../../components/site-header';
import { FactionMark } from '../../components/faction-mark';
import { getFactionIcon } from '../../lib/factions';
import { CastleMap, type MapLayer, type MapMarker } from './castle-map';
import { formatFlags, formatTimestamp, isBloodMoon, isUnderAttack } from './castle-status';
import { colorForFaction, UNKNOWN_COLOR, useLeagueData } from './use-league-data';
import { landscapeBounds, resolveLandscape } from './landscape';
import {
  computeInfluenceRegions,
  multiPolygonToPath,
  unionRegions,
  type Bounds,
} from './geometry';
import { useMapStore } from './store';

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

  // Geometry depends only on castle positions, not on ownership.
  const regionsByIndex = useMemo(() => {
    if (!bounds) return new Map<number, MultiPolygon>();
    return computeInfluenceRegions(
      castles.map(c => ({ id: c.index, ...toAtlasSpace(c.blockX, c.blockY) })),
      bounds
    );
  }, [castles, bounds]);

  const layers = useMemo<MapLayer[]>(() => {
    const groups = new Map<string, { color: string; unknown: boolean; regions: MultiPolygon[] }>();
    for (const castle of castles) {
      const owner = stateByIndex.get(castle.index)?.faction;
      const key = owner !== undefined ? `faction-${owner}` : 'unknown';
      let group = groups.get(key);
      if (!group) {
        group = {
          color: colorForFaction(owner, factionByName),
          unknown: owner === undefined,
          regions: [],
        };
        groups.set(key, group);
      }
      const region = regionsByIndex.get(castle.index);
      if (region) group.regions.push(region);
    }
    return [...groups.entries()].map(([key, group]) => ({
      key,
      color: group.color,
      unknown: group.unknown,
      path: multiPolygonToPath(unionRegions(group.regions)),
    }));
  }, [castles, stateByIndex, factionByName, regionsByIndex]);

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
        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[1fr_280px]">
          <div className="h-[55svh] min-h-[320px] lg:h-auto lg:min-h-[400px]">
            <CastleMap
              bounds={bounds}
              landscape={landscape}
              layers={layers}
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

            <section className="rounded-lg border p-4 max-lg:hidden">
              <h2 className="mb-3 font-semibold">Legend</h2>
              <ul className="flex flex-col gap-2">
                {factions.map(faction => (
                  <li key={faction.name} className="flex items-center gap-2">
                    <FactionMark name={faction.name} color={faction.color} />
                    {faction.name}
                  </li>
                ))}
                <li className="flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{ backgroundColor: UNKNOWN_COLOR }} />
                  Unknown
                </li>
              </ul>
              <ul className="mt-4 flex flex-col gap-1 text-muted-foreground">
                <li>Amber triangle: under attack</li>
                <li>Red drop: blood moon</li>
              </ul>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
