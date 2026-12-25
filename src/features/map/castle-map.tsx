import { useEffect, useRef, useState } from 'react';
import type { Bounds } from './geometry';
import type { ResolvedLandscapeFeature } from './landscape';
import type { DisplaySettings, MapConnection, MapLayer, MapMarker } from './map-types';
import { MapScene } from './render/map-scene';
import { MapControls } from './map-controls';

type CastleMapProps = {
  bounds: Bounds;
  landscape: ResolvedLandscapeFeature[];
  layers: MapLayer[];
  connections: MapConnection[];
  markers: MapMarker[];
  selectedId: number | null;
  displaySettings: DisplaySettings;
  // Castle to center on. The camera moves once per distinct id, so later data updates don't re-center the map.
  focusId: number | null;
  onSelect: (id: number | null) => void;
};

export function CastleMap({
  bounds,
  landscape,
  layers,
  connections,
  markers,
  selectedId,
  displaySettings,
  focusId,
  onSelect,
}: CastleMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<MapScene | null>(null);
  const focusedRef = useRef<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let created: MapScene | null = null;
    MapScene.create(container, () => undefined).then(next => {
      if (cancelled) {
        next.destroy();
        return;
      }
      created = next;
      setScene(next);
    });
    return () => {
      cancelled = true;
      created?.destroy();
      setScene(null);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!scene || !container) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      scene.resize(width, height);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [scene]);

  // Theme is set before the data layers so their labels use the current colors.
  useEffect(() => {
    if (scene && containerRef.current) scene.setTheme(containerRef.current);
  }, [scene]);

  useEffect(() => {
    scene?.setOnSelect(id => {
      // A click already put the castle under the pointer, so don't re-center on it when the URL catches up.
      focusedRef.current = id;
      onSelect(id);
    });
  }, [scene, onSelect]);

  useEffect(() => {
    scene?.setBounds(bounds);
  }, [scene, bounds]);

  useEffect(() => {
    scene?.setLandscape(landscape);
  }, [scene, landscape]);

  useEffect(() => {
    scene?.setLayers(layers);
  }, [scene, layers]);

  useEffect(() => {
    scene?.setDisplaySettings(displaySettings);
  }, [scene, displaySettings]);

  useEffect(() => {
    scene?.setConnections(connections);
  }, [scene, connections]);

  useEffect(() => {
    scene?.setMarkers(markers);
  }, [scene, markers]);

  useEffect(() => {
    scene?.setSelected(selectedId);
  }, [scene, selectedId]);

  useEffect(() => {
    if (focusId === null) {
      focusedRef.current = null;
      return;
    }
    if (!scene || focusedRef.current === focusId) return;
    const marker = markers.find(m => m.id === focusId);
    if (!marker) return;
    focusedRef.current = focusId;
    scene.focusPoint(marker.x, marker.y);
  }, [scene, focusId, markers]);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-muted/30">
      <MapControls
        onZoomIn={() => scene?.zoomIn()}
        onZoomOut={() => scene?.zoomOut()}
        onReset={() => scene?.resetView()}
        onPan={direction => scene?.pan(direction)}
      />
    </div>
  );
}
