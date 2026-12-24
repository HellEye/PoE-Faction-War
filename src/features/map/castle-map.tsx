import { useEffect, useRef, useState } from 'react';
import type { Bounds } from './geometry';
import type { ResolvedLandscapeFeature } from './landscape';
import type { MapConnection, MapLayer, MapMarker } from './map-types';
import { MapScene } from './render/map-scene';

type CastleMapProps = {
  bounds: Bounds;
  landscape: ResolvedLandscapeFeature[];
  layers: MapLayer[];
  connections: MapConnection[];
  markers: MapMarker[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
};

export function CastleMap({
  bounds,
  landscape,
  layers,
  connections,
  markers,
  selectedId,
  onSelect,
}: CastleMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<MapScene | null>(null);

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
    scene?.setOnSelect(onSelect);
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
    scene?.setConnections(connections);
  }, [scene, connections]);

  useEffect(() => {
    scene?.setMarkers(markers);
  }, [scene, markers]);

  useEffect(() => {
    scene?.setSelected(selectedId);
  }, [scene, selectedId]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full cursor-grab overflow-hidden rounded-lg border bg-muted/30 active:cursor-grabbing"
    >
      <button
        type="button"
        onClick={() => scene?.resetView()}
        className="absolute right-3 top-3 z-10 rounded-md border bg-background/90 px-3 py-1 text-sm shadow-sm hover:bg-background"
      >
        Reset view
      </button>
    </div>
  );
}
