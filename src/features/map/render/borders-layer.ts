import { Container, Graphics } from "pixi.js";
import type { MapLayer } from "../map-types";
import { dashRegion, fillRegion, strokeRegion } from "./strokes";
import { cssColorToNumber } from "./theme";

const PIXEL_STROKE = 1.5;
const PIXEL_GLOW = 8;
const OWNED_FILL_ALPHA = 0.15;
const GLOW_ALPHA = 0.15;
const BORDER_ALPHA = 0.75;
const UNKNOWN_FILL_ALPHA = 0.05;
const UNCLAIMED_FILL_ALPHA = 0.1;
const UNKNOWN_DASH = { dash: 6, gap: 4 };
const FALLBACK_COLOR = 0x64748b;

/** Faction territories: translucent fills with glowing outlines, unknown areas dashed, unclaimed gray. */
export class BordersLayer {
  readonly container = new Container();
  private readonly fills = new Graphics();
  private readonly glow = new Graphics();
  private readonly strokes = new Graphics();
  private layers: MapLayer[] = [];
  private scale = 1;

  constructor() {
    this.container.eventMode = "none";
    this.container.addChild(this.fills, this.glow, this.strokes);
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
    this.glow.clear();
    this.strokes.clear();
    const width = PIXEL_STROKE / this.scale;

    for (const layer of this.layers) {
      const color = cssColorToNumber(layer.color, FALLBACK_COLOR);

      if (layer.style === "unclaimed") {
        fillRegion(this.fills, layer.region, color, UNCLAIMED_FILL_ALPHA);
        continue;
      }

      if (layer.style === "unknown") {
        fillRegion(this.fills, layer.region, color, UNKNOWN_FILL_ALPHA);
        dashRegion(this.strokes, layer.region, UNKNOWN_DASH, {
          width,
          color,
          alpha: BORDER_ALPHA,
          join: "round",
        });
        continue;
      }

      fillRegion(this.fills, layer.region, color, OWNED_FILL_ALPHA);
      strokeRegion(this.glow, layer.region, {
        width: PIXEL_GLOW / this.scale,
        color,
        alpha: GLOW_ALPHA,
        join: "round",
      });
      strokeRegion(this.strokes, layer.region, { width, color, alpha: BORDER_ALPHA, join: "round" });
    }
  }
}
