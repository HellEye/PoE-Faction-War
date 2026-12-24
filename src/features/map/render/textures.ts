import { Texture } from 'pixi.js';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { LucideProps } from 'lucide-react';

const imageTextures = new Map<string, Promise<Texture>>();

/** Loads an image URL once and caches the resulting texture. */
export function loadImageTexture(url: string): Promise<Texture> {
  let cached = imageTextures.get(url);
  if (!cached) {
    cached = (async () => {
      const img = new Image();
      img.src = url;
      await img.decode();
      return Texture.from(img);
    })();
    // Drop failed loads so a later attempt can retry.
    cached.catch(() => imageTextures.delete(url));
    imageTextures.set(url, cached);
  }
  return cached;
}

/** Rasterizes a lucide icon to a texture by serializing its SVG markup. */
export function lucideTexture(Icon: ComponentType<LucideProps>, color: string, size = 64): Promise<Texture> {
  const markup = renderToStaticMarkup(createElement(Icon, { size, color, strokeWidth: 2 }));
  return loadImageTexture(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);
}
