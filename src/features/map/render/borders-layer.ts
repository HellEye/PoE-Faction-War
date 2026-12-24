import { Container, Graphics } from 'pixi.js';
import type { MapLayer } from '../map-types';
import { dashRegion, fillRegion, strokeRegion } from './strokes';
import { cssColorToNumber } from './theme';

const PIXEL_STROKE = 2;
const FILL_ALPHA = 0.3;
const UNKNOWN_FILL_ALPHA = 0.08;
const UNKNOWN_DASH = { dash: 6, gap: 4 };
const FALLBACK_COLOR = 0x64748b;

/** Faction territories: translucent fills with outlines, unknown areas dashed. */
export class BordersLayer {
  readonly container = new Container();
  private readonly fills = new Graphics();
  private readonly strokes = new Graphics();
  private layers: MapLayer[] = [];
  private scale = 1;

  constructor() {
    this.container.eventMode = 'none';
    this.container.addChild(this.fills, this.strokes);
  }

  setLayers(layers: MapLayer[]) {
    this.layers = layers;
    this.draw();
  }

  /** Strokes are sized in screen pixels, so they are redrawn when the zoom changes. */
  setScale(scale: number) {
    if (scale === this.scale) return;
    this.scale = scale;
    this.draw();
  }

  private draw() {
    this.fills.clear();
    this.strokes.clear();
    const width = PIXEL_STROKE / this.scale;

    for (const layer of this.layers) {
      const color = cssColorToNumber(layer.color, FALLBACK_COLOR);
      fillRegion(this.fills, layer.region, color, layer.unknown ? UNKNOWN_FILL_ALPHA : FILL_ALPHA);

      const style = { width, color, join: 'round' as const };
      if (layer.unknown) {
        dashRegion(this.strokes, layer.region, UNKNOWN_DASH, style);
      } else {
        strokeRegion(this.strokes, layer.region, style);
      }
    }
  }
}
