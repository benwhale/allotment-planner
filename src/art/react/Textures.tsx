import { paintCss } from '../style';
import { type Ground, TEXTURE_KEYS, type TextureKey, textures } from '../textures';
import { ArtLayers } from './ArtLayers';

/** The id of a texture's pattern: `art-soil-dry`. */
export function textureId(key: TextureKey): string {
  return `art-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** A texture as a fill: `url(#art-soil-dry)`. Its pattern must be in the same SVG. */
export function textureFill(key: TextureKey): string {
  return `url(#${textureId(key)})`;
}

/**
 * One texture as a pattern, in world centimetres. The browser draws the tile once and repeats
 * it, however many shapes wear it. Give `image` to use a picture of the tile instead of its paths.
 */
export function TexturePattern({ texture: key, image }: { texture: TextureKey; image?: string }) {
  const { sizeCm: size, art } = textures[key];
  return (
    <pattern id={textureId(key)} patternUnits="userSpaceOnUse" width={size} height={size}>
      {image ? (
        <image href={image} width={size} height={size} preserveAspectRatio="none" />
      ) : (
        <ArtLayers art={art} />
      )}
    </pattern>
  );
}

/** The patterns of every texture, or of the ones named. Render it once inside the map's `<defs>`. */
export function TextureDefs({ only = TEXTURE_KEYS }: { only?: readonly TextureKey[] }) {
  return (
    <>
      {only.map((key) => (
        <TexturePattern key={key} texture={key} />
      ))}
    </>
  );
}

/**
 * A piece of ground: one outline filled with its flat colour and then with the marks of each of
 * its textures. `d` is path data in the same space as the patterns. Leave the marks out with
 * `plain`, which is the "textures off" setting.
 */
export function GroundPaths({ d, ground, plain }: { d: string; ground: Ground; plain?: boolean }) {
  return (
    <>
      <path d={d} fill={paintCss(ground.base)} />
      {plain ? null : ground.marks.map((key) => <path key={key} d={d} fill={textureFill(key)} />)}
    </>
  );
}
