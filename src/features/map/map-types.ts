import type { MultiPolygon } from 'polygon-clipping';

export type MapLayer = {
  key: string;
  color: string;
  unknown: boolean;
  region: MultiPolygon;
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
};
