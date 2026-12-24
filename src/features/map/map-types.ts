import type { MultiPolygon } from 'polygon-clipping';
import type { VisibilityMode } from '../settings/settings-store';

export type MapLayer = {
  key: string;
  color: string;
  // owned: a faction's castles. unknown: castles without a known owner. unclaimed: outside every radius.
  style: 'owned' | 'unknown' | 'unclaimed';
  region: MultiPolygon;
};

export type MapConnection = {
  from: { x: number; y: number };
  to: { x: number; y: number };
  sameFaction: boolean;
  // The owning faction's color, used by styles that ask for it.
  color: string;
  // True when both castles are on the frontline.
  frontline: boolean;
};

export type DisplaySettings = {
  strengthRings: VisibilityMode;
  links: VisibilityMode;
  underAttackRings: 'hidden' | 'always';
};

export type MapMarker = {
  // The castle's API index.
  id: number;
  name: string;
  x: number;
  y: number;
  color: string;
  icon?: string;
  underAttack: boolean;
  bloodMoon: boolean;
  weapon: boolean;
  // Castle strength as a fraction clamped to [0, 1], or null when unknown.
  strength: number | null;
  frontline: boolean;
};
