import type { Art } from '../core/art';
import { pathAttrs } from '../core/svg';
import { artCss } from '../style';

const css = artCss();

/**
 * Defines the art's colours for the page. Every component here renders it, and React keeps a
 * single copy in the document head however many do.
 */
export function ArtStyle() {
  return (
    <style href="allotment-art" precedence="low">
      {css}
    </style>
  );
}

/** A drawing's paths, for inside an `<svg>`, `<g>`, `<symbol>` or `<pattern>`. */
export function ArtLayers({ art }: { art: Art }) {
  return (
    <>
      {art.layers.map((layer, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a drawing's layers never reorder
        <path key={i} {...pathAttrs(layer, art)} />
      ))}
    </>
  );
}
