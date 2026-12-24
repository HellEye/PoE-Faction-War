import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { Droplet, TriangleAlert } from 'lucide-react';
import type { MapMarker } from '../map-types';
import { cssColorToNumber, type ThemeColors } from './theme';
import { loadImageTexture, lucideTexture } from './textures';

const MARKER_RADIUS = 6;
const HALO_RADIUS = MARKER_RADIUS + 3;
const FLAG_SIZE = 7;
const PIXEL_STROKE = 2;
// On-screen marker radius at fit zoom, and how much it grows as you zoom in.
// The exponent is below 1, so markers stay large when zoomed out and don't balloon when zoomed in.
const BASE_SCREEN_RADIUS = 8;
const RADIUS_ZOOM_EXPONENT = 0.4;
const LABEL_GAP_PX = 4;
const LABEL_SIZE_PX = 11;
// Names are hidden below this zoom (relative to fit) to keep the map uncluttered.
const LABEL_MIN_ZOOM = 2;
const LABEL_RESOLUTION = Math.max(2, window.devicePixelRatio * 2);
const FALLBACK_COLOR = 0x64748b;

type Placed = { id: number; x: number; y: number };

/** Castle markers: icon or dot, status flags, name labels and the selection ring. */
export class MarkersLayer {
  readonly container = new Container();
  private readonly markers = new Container();
  private readonly labels = new Container();
  private readonly selectionRing = new Graphics();
  private placed: Placed[] = [];
  private theme: ThemeColors | null = null;
  private selectedId: number | null = null;
  private markerData: MapMarker[] = [];
  private nodes: { node: Container; label: Text }[] = [];
  private viewportScale = 1;
  private fitScale = 1;
  private generation = 0;

  constructor() {
    this.container.eventMode = 'none';
    this.labels.eventMode = 'none';
    this.container.addChild(this.markers, this.labels, this.selectionRing);
  }

  setMarkers(markers: MapMarker[]) {
    this.markerData = markers;
    this.placed = markers.map(m => ({ id: m.id, x: m.x, y: m.y }));
    this.rebuild();
  }

  setTheme(theme: ThemeColors) {
    this.theme = theme;
    this.rebuild();
  }

  setSelected(id: number | null) {
    this.selectedId = id;
    this.drawSelectionRing();
  }

  /** Marker and label sizes depend on zoom; `fitScale` is the zoom that fits the whole map. */
  setZoom(viewportScale: number, fitScale: number) {
    if (viewportScale === this.viewportScale && fitScale === this.fitScale) return;
    this.viewportScale = viewportScale;
    this.fitScale = fitScale;
    this.applyZoom();
  }

  /** Returns the castle whose marker is within `radius` map units of the point, nearest first. */
  findNearest(x: number, y: number, radius: number): number | null {
    let best: number | null = null;
    let bestDistance = radius;
    for (const p of this.placed) {
      const distance = Math.hypot(p.x - x, p.y - y);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = p.id;
      }
    }
    return best;
  }

  private drawSelectionRing() {
    this.selectionRing.clear();
    const selected = this.placed.find(p => p.id === this.selectedId);
    if (!selected) return;
    const radius = (this.screenRadius() + 4) / this.viewportScale;
    this.selectionRing
      .circle(selected.x, selected.y, radius)
      .stroke({ width: PIXEL_STROKE / this.viewportScale, color: 0xffffff });
  }

  private zoom() {
    return this.viewportScale / this.fitScale;
  }

  private screenRadius() {
    return BASE_SCREEN_RADIUS * Math.pow(this.zoom(), RADIUS_ZOOM_EXPONENT);
  }

  /** Scales each marker to its screen radius and keeps labels a constant size on screen. */
  private applyZoom() {
    const radius = this.screenRadius();
    const showLabels = this.zoom() >= LABEL_MIN_ZOOM;
    for (const { node, label } of this.nodes) {
      node.scale.set(radius / (MARKER_RADIUS * this.viewportScale));
      label.scale.set(1 / this.viewportScale);
      label.position.set(node.position.x, node.position.y + (radius + LABEL_GAP_PX) / this.viewportScale);
      label.visible = showLabels;
    }
    this.drawSelectionRing();
  }

  private rebuild() {
    const generation = ++this.generation;
    this.markers.removeChildren().forEach(child => child.destroy({ children: true }));
    this.labels.removeChildren().forEach(child => child.destroy({ children: true }));
    this.nodes = [];
    const theme = this.theme;
    if (!theme) return;

    const textColor = theme.foreground;
    const background = theme.background;

    const flagTextures = Promise.all([
      lucideTexture(TriangleAlert, '#f59e0b'),
      lucideTexture(Droplet, '#ef4444'),
    ]);

    for (const marker of this.markerData) {
      const node = new Container();
      node.position.set(marker.x, marker.y);
      this.markers.addChild(node);

      const fallback = cssColorToNumber(marker.color, FALLBACK_COLOR);
      const halo = new Graphics().circle(0, 0, HALO_RADIUS).fill({ color: fallback, alpha: 0.25 });
      node.addChild(halo);
      const dot = new Graphics()
        .circle(0, 0, MARKER_RADIUS)
        .fill({ color: fallback })
        .stroke({ width: 1.5, color: 0xffffff });
      dot.visible = !marker.icon;
      node.addChild(dot);

      if (marker.icon) {
        loadImageTexture(marker.icon)
          .then(texture => {
            if (generation !== this.generation) return;
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.setSize(MARKER_RADIUS * 2, MARKER_RADIUS * 2);
            node.addChild(sprite);
            dot.visible = false;
          })
          .catch(() => {
            // Keep the colored dot when the icon fails to load.
          });
      }

      if (marker.underAttack || marker.bloodMoon) {
        flagTextures.then(([attack, blood]) => {
          if (generation !== this.generation) return;
          const flags: Texture[] = [];
          if (marker.underAttack) flags.push(attack);
          if (marker.bloodMoon) flags.push(blood);
          flags.forEach((texture, index) => {
            const sprite = new Sprite(texture);
            sprite.setSize(FLAG_SIZE, FLAG_SIZE);
            sprite.position.set(MARKER_RADIUS + 3 + index * (FLAG_SIZE + 2), -MARKER_RADIUS - FLAG_SIZE - 2);
            node.addChild(sprite);
          });
        });
      }

      const label = new Text({
        text: marker.name,
        style: {
          fontFamily: theme.fontFamily,
          fontSize: LABEL_SIZE_PX,
          fill: textColor,
          stroke: { color: background, width: 3 },
        },
        resolution: LABEL_RESOLUTION,
      });
      label.anchor.set(0.5, 0);
      this.labels.addChild(label);
      this.nodes.push({ node, label });
    }
    this.applyZoom();
  }
}
