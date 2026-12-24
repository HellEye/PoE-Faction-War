import { Application, Container, Point } from 'pixi.js';
import { Viewport } from 'pixi-viewport';
import type { Bounds } from '../geometry';
import type { ResolvedLandscapeFeature } from '../landscape';
import type { DisplaySettings } from '../map-types';
import type { MapConnection, MapLayer, MapMarker } from '../map-types';
import { BordersLayer } from './borders-layer';
import { ConnectionsLayer } from './connections-layer';
import { LandscapeLayer } from './landscape-layer';
import { MarkersLayer } from './markers-layer';
import { readThemeColors, type ThemeColors } from './theme';

const MIN_SCALE_MULTIPLIER = 1;
const MAX_SCALE_MULTIPLIER = 8;
// Screen-pixel hit target around a marker, converted to map units at the current zoom.
const MARKER_HIT_RADIUS_PX = 12;
const RESET_DURATION_MS = 400;
// Zoom (relative to fit) and duration when centering on a castle from a link.
const FOCUS_SCALE_MULTIPLIER = 3;
const FOCUS_DURATION_MS = 600;
// Button zoom steps are asymmetric so zooming in and back out lands on the same level.
const ZOOM_IN_PERCENT = 0.25;
const ZOOM_OUT_PERCENT = -0.2;
// Fraction of the visible screen that one pan button press moves the view.
const PAN_STEP_FRACTION = 0.25;

export type SelectHandler = (id: number | null) => void;

/**
 * Owns the Pixi application, the pan/zoom viewport and the render layers.
 * React drives it through the setter methods; it reports selection via onSelect.
 */
export class MapScene {
  private bounds: Bounds | null = null;
  private fitScale = 1;
  private fitted = false;
  // A castle to center on, in map (atlas) space. Kept until the first fit has run.
  private focusTarget: { x: number; y: number } | null = null;
  private size = { width: 0, height: 0 };
  private theme: ThemeColors | null = null;
  private hoveredId: number | null = null;
  private dragging = false;
  // Set on every zoom event; the redraw happens once per frame in the ticker.
  private scaleDirty = false;
  private readonly abort = new AbortController();

  // Map coordinates start at (minX, minY), so the world is offset to start at the viewport origin.
  private readonly world = new Container();
  private readonly landscape = new LandscapeLayer();
  private readonly borders = new BordersLayer();
  private readonly connections = new ConnectionsLayer();
  private readonly markers = new MarkersLayer();

  private constructor(
    private readonly app: Application,
    private readonly viewport: Viewport,
    private onSelect: SelectHandler
  ) {
    this.world.addChild(
      this.landscape.container,
      this.borders.container,
      this.connections.container,
      this.markers.container
    );
    viewport.addChild(this.world);
    app.ticker.add(() => {
      if (this.scaleDirty) {
        this.scaleDirty = false;
        this.syncScale();
      }
      this.markers.animate(performance.now());
    });
    // Touchpads emit many zoom events per frame, so the layer redraw is coalesced into the ticker.
    viewport.on('zoomed', () => {
      this.scaleDirty = true;
    });
    viewport.on('drag-start', () => {
      this.dragging = true;
      this.updateCursor();
    });
    viewport.on('drag-end', () => {
      this.dragging = false;
      this.updateCursor();
    });
    viewport.on('clicked', event => {
      this.onSelect(this.hitTest(event.world.x, event.world.y));
    });

    const canvas = app.canvas;
    const { signal } = this.abort;
    canvas.addEventListener(
      'pointermove',
      event => {
        const rect = canvas.getBoundingClientRect();
        const world = this.viewport.toWorld(event.clientX - rect.left, event.clientY - rect.top);
        this.hoveredId = this.hitTest(world.x, world.y);
        this.updateCursor();
      },
      { signal }
    );
    canvas.addEventListener('pointerleave', () => {
      this.hoveredId = null;
      this.updateCursor();
    }, { signal });
    window.addEventListener('pointerup', () => {
      this.dragging = false;
      this.updateCursor();
    }, { signal });
    this.updateCursor();
  }

  static async create(host: HTMLElement, onSelect: SelectHandler): Promise<MapScene> {
    const app = new Application();
    await app.init({ backgroundAlpha: 0, antialias: true, autoDensity: true });
    app.canvas.style.display = 'block';
    app.canvas.style.touchAction = 'none';
    host.appendChild(app.canvas);

    const viewport = new Viewport({
      events: app.renderer.events,
      screenWidth: 1,
      screenHeight: 1,
      worldWidth: 1,
      worldHeight: 1,
      passiveWheel: false,
    })
      .drag()
      .pinch()
      .wheel()
      .decelerate();
    app.stage.addChild(viewport);

    return new MapScene(app, viewport, onSelect);
  }

  setOnSelect(onSelect: SelectHandler) {
    this.onSelect = onSelect;
  }

  resize(width: number, height: number) {
    if (width === this.size.width && height === this.size.height) return;
    this.size = { width, height };
    this.app.renderer.resize(width, height);
    this.applyFit();
  }

  setBounds(bounds: Bounds) {
    this.bounds = bounds;
    this.world.position.set(-bounds.minX, -bounds.minY);
    this.applyFit();
  }

  setTheme(element: HTMLElement) {
    this.theme = readThemeColors(element);
    this.landscape.setTheme(this.theme);
    this.markers.setTheme(this.theme);
  }

  setLandscape(features: ResolvedLandscapeFeature[]) {
    this.landscape.setFeatures(features);
  }

  setLayers(layers: MapLayer[]) {
    this.borders.setLayers(layers);
  }

  setConnections(connections: MapConnection[]) {
    this.connections.setConnections(connections);
  }

  setMarkers(markers: MapMarker[]) {
    this.markers.setMarkers(markers);
  }

  setSelected(id: number | null) {
    this.markers.setSelected(id);
  }

  setDisplaySettings(settings: DisplaySettings) {
    this.markers.setRingMode(settings.strengthRings);
    this.connections.setLinkMode(settings.links);
    this.markers.setUnderAttackVisible(settings.underAttackRings === 'always');
  }

  zoomIn() {
    this.viewport.zoomPercent(ZOOM_IN_PERCENT, true);
  }

  zoomOut() {
    this.viewport.zoomPercent(ZOOM_OUT_PERCENT, true);
  }

  /** Moves the view by a fixed share of the screen. Positive x pans right, positive y pans down. */
  pan(direction: 'up' | 'down' | 'left' | 'right') {
    const { width, height } = this.size;
    const scale = this.viewport.scale.x;
    const stepX = (width * PAN_STEP_FRACTION) / scale;
    const stepY = (height * PAN_STEP_FRACTION) / scale;
    const dx = direction === 'left' ? -stepX : direction === 'right' ? stepX : 0;
    const dy = direction === 'up' ? -stepY : direction === 'down' ? stepY : 0;
    const center = this.viewport.center;
    this.viewport.moveCenter(center.x + dx, center.y + dy);
  }

  resetView() {
    if (!this.bounds) return;
    const center = this.center(this.bounds);
    this.viewport.animate({
      position: new Point(center.x, center.y),
      scale: this.fitScale,
      time: RESET_DURATION_MS,
      ease: 'easeInOutSine',
    });
  }

  /** Zooms in on a point in map (atlas) space. The viewport clamp keeps it as centered as the map edges allow. */
  focusPoint(mapX: number, mapY: number) {
    this.focusTarget = { x: mapX, y: mapY };
    if (this.fitted) this.applyFocus();
  }

  private applyFocus() {
    const target = this.focusTarget;
    if (!target || !this.bounds) return;
    this.focusTarget = null;
    this.viewport.animate({
      position: new Point(target.x - this.bounds.minX, target.y - this.bounds.minY),
      scale: this.fitScale * FOCUS_SCALE_MULTIPLIER,
      time: FOCUS_DURATION_MS,
      ease: 'easeInOutSine',
    });
  }

  destroy() {
    this.abort.abort();
    this.viewport.destroy({ children: true });
    this.app.destroy({ removeView: true }, { children: true });
  }

  private applyFit() {
    const { bounds } = this;
    const { width, height } = this.size;
    if (!bounds || width === 0 || height === 0) return;

    const mapWidth = bounds.maxX - bounds.minX;
    const mapHeight = bounds.maxY - bounds.minY;
    this.fitScale = Math.min(width / mapWidth, height / mapHeight);
    const center = this.center(bounds);

    this.viewport.resize(width, height, mapWidth, mapHeight);
    this.viewport.clampZoom({
      minScale: this.fitScale * MIN_SCALE_MULTIPLIER,
      maxScale: this.fitScale * MAX_SCALE_MULTIPLIER,
    });
    this.viewport.clamp({
      left: 0,
      right: mapWidth,
      top: 0,
      bottom: mapHeight,
      direction: 'all',
      underflow: 'center',
    });
    this.viewport.setZoom(this.fitScale, true);
    this.viewport.moveCenter(center.x, center.y);
    this.syncScale();
    this.fitted = true;
    this.applyFocus();
  }

  private hitTest(mapWorldX: number, mapWorldY: number): number | null {
    const mapX = mapWorldX - this.world.x;
    const mapY = mapWorldY - this.world.y;
    const radius = MARKER_HIT_RADIUS_PX / this.viewport.scale.x;
    return this.markers.findNearest(mapX, mapY, radius);
  }

  private updateCursor() {
    const cursor = this.dragging ? 'grabbing' : this.hoveredId !== null ? 'pointer' : 'grab';
    this.app.canvas.style.cursor = cursor;
  }

  /** Center of the map in viewport (world-container) coordinates. */
  private center(bounds: Bounds) {
    return { x: (bounds.maxX - bounds.minX) / 2, y: (bounds.maxY - bounds.minY) / 2 };
  }

  /** Keeps screen-sized strokes and markers at a constant pixel size as the zoom changes. */
  private syncScale() {
    const scale = this.viewport.scale.x;
    this.borders.setScale(scale);
    this.connections.setScale(scale);
    this.landscape.setScale(scale);
    this.markers.setZoom(scale, this.fitScale);
  }
}
