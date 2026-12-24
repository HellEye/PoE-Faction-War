import { Container, Graphics, Sprite, Text, type TextStyleOptions } from 'pixi.js';
import type { ResolvedLandscapeFeature } from '../landscape';
import { dashRegion } from './strokes';
import { cssColorToNumber, type ThemeColors } from './theme';
import { lucideTexture } from './textures';

const PIXEL_STROKE = 1.5;
const LABEL_SIZE = 10;
const LABEL_RESOLUTION = Math.max(2, window.devicePixelRatio * 2);
const POLYGON_DASH = { dash: 6, gap: 4 };
const FALLBACK_COLOR = 0x94a3b8;

/** Non-castle map features: rectangles, polygons, lucide icons and their labels. */
export class LandscapeLayer {
  readonly container = new Container();
  private readonly shapes = new Graphics();
  private readonly content = new Container();
  private features: ResolvedLandscapeFeature[] = [];
  private theme: ThemeColors | null = null;
  private scale = 1;
  private generation = 0;

  constructor() {
    this.container.eventMode = 'none';
    this.container.addChild(this.shapes, this.content);
  }

  setFeatures(features: ResolvedLandscapeFeature[]) {
    this.features = features;
    this.rebuildContent();
    this.drawShapes();
  }

  setTheme(theme: ThemeColors) {
    this.theme = theme;
    this.rebuildContent();
  }

  setScale(scale: number) {
    if (scale === this.scale) return;
    this.scale = scale;
    this.drawShapes();
  }

  private drawShapes() {
    const g = this.shapes;
    g.clear();
    const width = PIXEL_STROKE / this.scale;

    for (const feature of this.features) {
      const color = cssColorToNumber(feature.color, FALLBACK_COLOR);
      if (feature.kind === 'rect') {
        g.rect(feature.x, feature.y, feature.width, feature.height)
          .fill({ color, alpha: 0.25 })
          .stroke({ width, color });
      } else if (feature.kind === 'polygon') {
        g.poly(feature.points.flatMap(p => [p.x, p.y])).fill({ color, alpha: 0.2 });
        const ring = feature.points.map(p => [p.x, p.y] as [number, number]);
        dashRegion(g, [[ring]], POLYGON_DASH, { width, color, join: 'round' });
      }
    }
  }

  private rebuildContent() {
    const generation = ++this.generation;
    this.content.removeChildren().forEach(child => child.destroy({ children: true }));
    const theme = this.theme;
    if (!theme) return;

    for (const feature of this.features) {
      const color = cssColorToNumber(feature.color, FALLBACK_COLOR);

      if (feature.kind === 'icon') {
        lucideTexture(feature.icon, feature.color).then(texture => {
          if (generation !== this.generation) return;
          const sprite = new Sprite(texture);
          sprite.anchor.set(0.5);
          sprite.position.set(feature.x, feature.y);
          sprite.setSize(feature.size, feature.size);
          this.content.addChild(sprite);
        });
      }

      if (feature.label) {
        const label = new Text({
          text: feature.label,
          style: labelStyle(theme, color),
          resolution: LABEL_RESOLUTION,
        });
        label.anchor.set(0.5);
        label.position.set(feature.labelAt.x, feature.labelAt.y);
        this.content.addChild(label);
      }
    }
  }
}

function labelStyle(theme: ThemeColors, color: number): TextStyleOptions {
  return {
    fontFamily: theme.fontFamily,
    fontSize: LABEL_SIZE,
    fill: color,
    stroke: { color: theme.background, width: 2.5 },
  };
}
