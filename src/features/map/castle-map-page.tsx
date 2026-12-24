import { useEffect, useMemo } from 'react';
import { BookOpen, Castle, Swords } from 'lucide-react';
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
import {
  claimedTerritory,
  computeInfluenceRegions,
  unclaimedTerritory,
  type Bounds,
  type InfluenceRegion,
} from './geometry';
import { useMapStore } from './store';
import { FactionStrengthCompact } from '../factions/faction-strength-compact';
import { castlesForStrengthView, clampFraction, computeFactionStrength } from '../factions/faction-strength';
import { useStrengthViewStore } from '../factions/strength-view-store';
import { FloatingPanels, type FloatingPanel } from './floating-panels';
import { usePanelStore } from './panel-store';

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

export function CastleMapPage({ focusCastleId }: { focusCastleId: number | null }) {
  const { factions, castles, castleByIndex, stateByIndex, factionByName, ready } = useLeagueData();
  const selectedIndex = useMapStore(s => s.selectedCastleId);
  const selectCastle = useMapStore(s => s.selectCastle);
  useEffect(() => {
    if (focusCastleId !== null) selectCastle(focusCastleId);
  }, [focusCastleId, selectCastle]);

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
    const groups = new Map<
      string,
      { color: string; style: 'owned' | 'unknown'; cells: MultiPolygon[]; discs: MultiPolygon[] }
    >();
    const allCells: MultiPolygon[] = [];
    const allDiscs: MultiPolygon[] = [];
    for (const castle of castles) {
      const owner = stateByIndex.get(castle.index)?.faction;
      const key = owner !== undefined ? `faction-${owner}` : 'unknown';
      let group = groups.get(key);
      if (!group) {
        group = {
          color: colorForFaction(owner, factionByName),
          style: owner === undefined ? 'unknown' : 'owned',
          cells: [],
          discs: [],
        };
        groups.set(key, group);
      }
      const region = regionsByIndex.get(castle.index);
      if (!region) continue;
      group.cells.push(region.cell);
      group.discs.push(region.disc);
      allCells.push(region.cell);
      allDiscs.push(region.disc);
    }
    const ownedLayers = [...groups.entries()].map(([key, group]) => ({
      key,
      color: group.color,
      style: group.style,
      region: claimedTerritory(group.cells, group.discs),
    }));
    // Drawn first so faction areas sit on top of the gray.
    return [
      { key: 'unclaimed', color: UNCLAIMED_COLOR, style: 'unclaimed', region: unclaimedTerritory(allCells, allDiscs) },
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
        strength: state ? clampFraction(state.relativeStrength) : null,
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

  // Selecting a castle always shows its details. Closing the panel is left to the user until the next pick.
  const setPanelOpen = usePanelStore(s => s.setPanelOpen);
  useEffect(() => {
    if (selectedIndex !== null) setPanelOpen('castle', true);
  }, [selectedIndex, setPanelOpen]);

  const panels: FloatingPanel[] = [
    {
      id: 'castle',
      label: 'Selected castle',
      icon: Castle,
      content: selectedCastle ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
          <dt className="text-muted-foreground">Name</dt>
          <dd>{selectedCastle.name}</dd>
          <dt className="text-muted-foreground">Owner</dt>
          <dd>
            {selectedState ? (
              <span className="inline-flex items-center gap-2">
                <FactionMark name={selectedState.faction} color={selectedOwner?.color ?? UNKNOWN_COLOR} />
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
      ),
    },
    {
      id: 'strength',
      label: 'Faction strength',
      icon: Swords,
      content: <FactionStrengthCompact overview={strengthOverview} frontlineOnly={frontlineOnly} />,
    },
    {
      id: 'key',
      label: 'Key',
      icon: BookOpen,
      content: (
        <ul className="flex flex-col gap-1 text-muted-foreground">
          <li>Amber triangle: under attack</li>
          <li>Red drop: blood moon</li>
          <li>Gray area: beyond the castle's influence</li>
          <li>Solid line: adjacent castles, same faction</li>
          <li>Dashed line: adjacent castles, different faction</li>
        </ul>
      ),
    },
  ];

  return (
    <main className="flex h-svh flex-col">
      <div className="mx-auto w-full max-w-7xl px-6 pt-6">
        <SiteHeader current="map" className="mb-4" />
      </div>

      {!ready ? (
        <p className="px-6 text-muted-foreground">Loading map…</p>
      ) : !bounds ? (
        <p className="px-6 text-muted-foreground">No castles yet.</p>
      ) : (
        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0">
            <CastleMap
              bounds={bounds}
              landscape={landscape}
              layers={layers}
              connections={connections}
              markers={markers}
              selectedId={selectedIndex}
              focusId={focusCastleId}
              onSelect={selectCastle}
            />
          </div>
          <FloatingPanels panels={panels} />
        </div>
      )}
    </main>
  );
}
