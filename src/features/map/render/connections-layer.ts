import { Container, Graphics } from 'pixi.js';
import { CONNECTION_STYLES, type LineStyle } from '../map-config';
import type { MapConnection } from '../map-types';
import { dashPolyline } from './strokes';
import { cssColorToNumber } from './theme';

const FALLBACK_COLOR = 0x64748b;

/** Lines between adjacent castles, styled by whether both castles share a faction. */
export class ConnectionsLayer {
  readonly container = new Container();
  private readonly lines = new Graphics();
  private connections: MapConnection[] = [];
  private scale = 1;

  constructor() {
    this.container.eventMode = 'none';
    this.container.addChild(this.lines);
  }

  setConnections(connections: MapConnection[]) {
    this.connections = connections;
    this.draw();
  }

  /** Widths and dashes are sized in screen pixels, so they are redrawn when the zoom changes. */
  setScale(scale: number) {
    if (scale === this.scale) return;
    this.scale = scale;
    this.draw();
  }

  private draw() {
    this.lines.clear();
    for (const connection of this.connections) {
      const style = connection.sameFaction
        ? CONNECTION_STYLES.sameFaction
        : CONNECTION_STYLES.differentFaction;
      this.drawConnection(connection, style);
    }
  }

  private drawConnection(connection: MapConnection, style: LineStyle) {
    const color =
      style.color === 'owner'
        ? cssColorToNumber(connection.color, FALLBACK_COLOR)
        : cssColorToNumber(style.color, FALLBACK_COLOR);
    const strokeStyle = { width: style.width / this.scale, color, alpha: style.alpha };
    const points: [number, number][] = [
      [connection.from.x, connection.from.y],
      [connection.to.x, connection.to.y],
    ];

    if (style.dash) {
      const dash = { dash: style.dash.dash / this.scale, gap: style.dash.gap / this.scale };
      dashPolyline(this.lines, points, dash, false);
    } else {
      this.lines.moveTo(points[0][0], points[0][1]).lineTo(points[1][0], points[1][1]);
    }
    this.lines.stroke(strokeStyle);
  }
}
