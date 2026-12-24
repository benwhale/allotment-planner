/** Turns a drawing into SVG, as attributes for React or as markup. */
import { KEY_CLASS, KEY_PX, paintCss, paintHex, type Theme } from '../style';
import type { Art, Layer } from './art';

export interface PathAttrs {
  d: string;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  strokeLinecap?: 'round';
  strokeLinejoin?: 'round' | 'miter';
  strokeDasharray?: string;
  opacity?: number;
  vectorEffect?: 'non-scaling-stroke';
  className?: string;
}

/**
 * The attributes of one layer's `<path>`. Colours are custom properties, so they follow the page's
 * theme; name a `theme` to get plain colours instead, for an image or a canvas.
 */
export function pathAttrs(layer: Layer, art: Art, theme?: Theme): PathAttrs {
  const colour = (paint: NonNullable<Layer['fill']>) =>
    theme
      ? paintHex(paint, theme, art.accent, art.accentFallback)
      : paintCss(paint, art.accent, art.accentFallback);
  if (layer.key) {
    return {
      d: layer.d,
      fill: 'none',
      stroke: colour('key'),
      // Bright sun draws every line half as thick again. On a page the class says so.
      strokeWidth: theme === 'sun' ? Math.round(KEY_PX * 15) / 10 : KEY_PX,
      strokeLinejoin: 'miter',
      vectorEffect: 'non-scaling-stroke',
      ...(theme ? {} : { className: KEY_CLASS }),
    };
  }
  return {
    d: layer.d,
    fill: layer.fill ? colour(layer.fill) : 'none',
    ...(layer.stroke
      ? {
          stroke: colour(layer.stroke),
          strokeWidth: layer.width ?? 0,
          ...(layer.dash
            ? { strokeDasharray: layer.dash.join(' ') }
            : { strokeLinecap: 'round', strokeLinejoin: 'round' }),
        }
      : {}),
    ...(layer.alpha === undefined ? {} : { opacity: layer.alpha }),
  };
}

const ATTRIBUTE_NAMES: Record<keyof PathAttrs, string> = {
  d: 'd',
  fill: 'fill',
  stroke: 'stroke',
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  opacity: 'opacity',
  vectorEffect: 'vector-effect',
  className: 'class',
};

/** The drawing as `<path>` elements: the content of a `<symbol>`, `<g>` or `<pattern>`. */
export function artMarkup(art: Art, theme?: Theme): string {
  return art.layers
    .map((layer) => {
      const attrs = Object.entries(pathAttrs(layer, art, theme))
        .map(([key, value]) => `${ATTRIBUTE_NAMES[key as keyof PathAttrs]}="${value}"`)
        .join(' ');
      return `<path ${attrs}/>`;
    })
    .join('');
}

/** A whole SVG document with plain colours, for use as an image. */
export function artDocument(art: Art, theme: Theme, size?: { width: number; height: number }) {
  const [x, y, w, h] = art.box;
  const { width, height } = size ?? { width: w, height: h };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${w} ${h}">${artMarkup(art, theme)}</svg>`;
}

/** The same document as a `data:` address, for `<image href>` or a CSS background. */
export function artDataUrl(art: Art, theme: Theme, size?: { width: number; height: number }) {
  return `data:image/svg+xml,${encodeURIComponent(artDocument(art, theme, size))}`;
}
