import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { Droplet } from 'lucide-react';
import type { VisibilityMode } from '../../settings/settings-store';
import type { MapMarker } from '../map-types';
import { cssColorToNumber, type ThemeColors } from './theme';
import { loadImageTexture, lucideTexture } from './textures';

const MARKER_RADIUS = 6;
const HALO_RADIUS = MARKER_RADIUS + 4;
// Strength arc around the pin, in marker-local units. The gap to the dot keeps it readable when zoomed out.
const STRENGTH_RING_RADIUS = MARKER_RADIUS + 6;
const STRENGTH_RING_WIDTH = 2.5;
// Thin amber ring outside the strength arc. Its radius pulses between the base and base + amplitude.
const ATTACK_RING_RADIUS = STRENGTH_RING_RADIUS + 3.5;
const ATTACK_RING_WIDTH = 1.5;
const ATTACK_PULSE_AMPLITUDE = 1.5;
const ATTACK_PULSE_PERIOD_MS = 1200;
const ATTACK_COLOR = 0xf59e0b;
const WEAPON_COLOR = 0xa855f7;
const WEAPON_RING_WIDTH = 1.5;
const FLAG_SIZE = 7;
const PIXEL_STROKE = 2;
// On-screen marker radius at fit zoom, and how much it grows as you zoom in.
// The exponent is below 1, so markers stay large when zoomed out and don't balloon when zoomed in.
const BASE_SCREEN_RADIUS = 6.5;
const RADIUS_ZOOM_EXPONENT = 0.4;
const LABEL_GAP_PX = 4;
const LABEL_SIZE_PX = 11;
// Names are hidden below this zoom (relative to fit) to keep the map uncluttered.
const LABEL_MIN_ZOOM = 2;
const LABEL_RESOLUTION = Math.max(2, window.devicePixelRatio * 2);
const FALLBACK_COLOR = 0x64748b;

type Placed = { id: number; x: number; y: number };

/** Track plus progress arc (clockwise from 12 o'clock) showing castle strength. */
function strengthRing(strength: number | null, color: number): Graphics {
  const ring = new Graphics();
  const width = STRENGTH_RING_WIDTH;
  ring.circle(0, 0, STRENGTH_RING_RADIUS).stroke({ width, color, alpha: 0.25 });
  if (strength === null || strength <= 0) return ring;
  const start = -Math.PI / 2;
  if (strength >= 1) {
    ring.circle(0, 0, STRENGTH_RING_RADIUS).stroke({ width, color });
  } else {
    ring
      .arc(0, 0, STRENGTH_RING_RADIUS, start, start + strength * Math.PI * 2)
      .stroke({ width, color });
  }
  return ring;
}

/** Outer edge of the under-attack ring at its widest point of the pulse, in marker-local units. */
const ATTACK_RING_MAX_OUTER = ATTACK_RING_RADIUS + ATTACK_PULSE_AMPLITUDE + ATTACK_RING_WIDTH / 2;
// The weapon ring sits outside the attack pulse's widest point, so the two never overlap.
const WEAPON_RING_RADIUS = ATTACK_RING_MAX_OUTER + 1 + WEAPON_RING_WIDTH / 2;
const WEAPON_RING_OUTER = WEAPON_RING_RADIUS + WEAPON_RING_WIDTH / 2;

/** Thin ring marking an under-attack castle. The pulse is applied by scaling it in `MarkersLayer.animate`. */
function attackRing(): Graphics {
  return new Graphics().circle(0, 0, ATTACK_RING_RADIUS).stroke({ width: ATTACK_RING_WIDTH, color: ATTACK_COLOR });
}

/** Static purple ring marking a castle holding the weapon. */
function weaponRing(): Graphics {
  return new Graphics().circle(0, 0, WEAPON_RING_RADIUS).stroke({ width: WEAPON_RING_WIDTH, color: WEAPON_COLOR });
}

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
  private nodes: { node: Container; label: Text; underAttack: boolean; weapon: boolean }[] = [];
  private rings: { ring: Graphics; frontline: boolean }[] = [];
  private attackRings: Graphics[] = [];
  private attackVisible = true;
  private ringMode: VisibilityMode = 'frontline';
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

  setRingMode(mode: VisibilityMode) {
    this.ringMode = mode;
    for (const entry of this.rings) entry.ring.visible = this.ringVisible(entry.frontline);
  }

  private ringVisible(frontline: boolean) {
    return this.ringMode === 'always' || (this.ringMode === 'frontline' && frontline);
  }

  setUnderAttackVisible(visible: boolean) {
    this.attackVisible = visible;
    for (const ring of this.attackRings) ring.visible = visible;
    this.applyZoom();
  }

  /** Pulses the under-attack rings. `now` is a timestamp in milliseconds. */
  animate(now: number) {
    if (this.attackRings.length === 0 || !this.attackVisible) return;
    const phase = (now % ATTACK_PULSE_PERIOD_MS) / ATTACK_PULSE_PERIOD_MS;
    const radius = ATTACK_RING_RADIUS + ATTACK_PULSE_AMPLITUDE * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    const scale = radius / ATTACK_RING_RADIUS;
    for (const ring of this.attackRings) ring.scale.set(scale);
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
    const underAttack = this.markerData.some(m => m.id === selected.id && m.underAttack);
    const weapon = this.markerData.some(m => m.id === selected.id && m.weapon);
    const radius = (this.outerRingScreenRadius(underAttack, weapon) + 3) / this.viewportScale;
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

  /** Screen radius of the outer edge of the outermost visible ring around a marker. */
  private outerRingScreenRadius(underAttack = false, weapon = false) {
    const showAttack = underAttack && this.attackVisible;
    let outer = showAttack ? ATTACK_RING_MAX_OUTER : STRENGTH_RING_RADIUS + STRENGTH_RING_WIDTH / 2;
    if (weapon) outer = WEAPON_RING_OUTER;
    return (this.screenRadius() * outer) / MARKER_RADIUS;
  }

  /** Scales each marker to its screen radius and keeps labels a constant size on screen. */
  private applyZoom() {
    const radius = this.screenRadius();
    const showLabels = this.zoom() >= LABEL_MIN_ZOOM;
    for (const { node, label, underAttack, weapon } of this.nodes) {
      const labelOffset = this.outerRingScreenRadius(underAttack, weapon) + LABEL_GAP_PX;
      node.scale.set(radius / (MARKER_RADIUS * this.viewportScale));
      label.scale.set(1 / this.viewportScale);
      label.position.set(node.position.x, node.position.y + labelOffset / this.viewportScale);
      label.visible = showLabels;
    }
    this.drawSelectionRing();
  }

  private rebuild() {
    const generation = ++this.generation;
    this.markers.removeChildren().forEach(child => child.destroy({ children: true }));
    this.labels.removeChildren().forEach(child => child.destroy({ children: true }));
    this.nodes = [];
    this.rings = [];
    this.attackRings = [];
    const theme = this.theme;
    if (!theme) return;

    const textColor = theme.foreground;
    const background = theme.background;


    for (const marker of this.markerData) {
      const node = new Container();
      node.position.set(marker.x, marker.y);
      this.markers.addChild(node);

      const fallback = cssColorToNumber(marker.color, FALLBACK_COLOR);
      const halo = new Graphics().circle(0, 0, HALO_RADIUS).fill({ color: fallback, alpha: 0.25 });
      node.addChild(halo);
      if (marker.underAttack) {
        const attack = attackRing();
        attack.visible = this.attackVisible;
        this.attackRings.push(attack);
        node.addChild(attack);
      }
      if (marker.weapon) node.addChild(weaponRing());
      const ring = strengthRing(marker.strength, fallback);
      ring.visible = this.ringVisible(marker.frontline);
      this.rings.push({ ring, frontline: marker.frontline });
      node.addChild(ring);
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

      if (marker.bloodMoon) {
        lucideTexture(Droplet, '#ef4444').then(texture => {
          if (generation !== this.generation) return;
          const sprite = new Sprite(texture);
          sprite.setSize(FLAG_SIZE, FLAG_SIZE);
          sprite.position.set(MARKER_RADIUS + 3, -MARKER_RADIUS - FLAG_SIZE - 2);
          node.addChild(sprite);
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
      this.nodes.push({ node, label, underAttack: marker.underAttack, weapon: marker.weapon });
    }
    this.applyZoom();
  }
}
