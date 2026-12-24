/** Paints a drawing on a canvas: for pre-rendered tiles, pictures and measuring. */
import type { Theme } from '../style';
import type { Art } from './art';
import { pathAttrs } from './svg';

/** The part of a 2D canvas context that painting needs. */
export type ArtContext = Pick<
  CanvasRenderingContext2D,
  | 'fill'
  | 'stroke'
  | 'setLineDash'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'lineCap'
  | 'lineJoin'
  | 'globalAlpha'
>;

/**
 * Paints every layer in the drawing's own units, so scale and move the context first: to fill a
 * canvas `size` pixels square, `ctx.scale(size / w, size / h)` then `ctx.translate(-x, -y)` for a
 * box of `[x, y, w, h]`. A canvas cannot read custom properties, so the colours are those of the
 * theme named. Say how many pixels one unit of the drawing is, and key lines keep their width.
 */
export function paintArt(ctx: ArtContext, art: Art, theme: Theme, pxPerUnit = 1): void {
  for (const layer of art.layers) {
    const attrs = pathAttrs(layer, art, theme);
    const path = new Path2D(attrs.d);
    ctx.globalAlpha = attrs.opacity ?? 1;
    if (layer.fill) {
      ctx.fillStyle = attrs.fill;
      ctx.fill(path);
    }
    if (attrs.stroke) {
      ctx.strokeStyle = attrs.stroke;
      ctx.lineWidth = (attrs.strokeWidth ?? 1) / (layer.key ? pxPerUnit : 1);
      ctx.lineCap = attrs.strokeLinecap ?? 'butt';
      ctx.lineJoin = attrs.strokeLinejoin ?? 'round';
      ctx.setLineDash(layer.dash ? [...layer.dash] : []);
      ctx.stroke(path);
    }
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}
