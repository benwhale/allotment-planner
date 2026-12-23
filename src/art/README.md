# Art

Every picture of a plant in the app is drawn here, by code, in one style (`docs/02-design.md` §5.2,
"Living Plot"): seen from above, flat shapes, soft shadows, one sun. Open `#/dev/art` to see all of
it.

## The rules

- **One style.** Colours, line weights, dashes, opacities and the sun's direction come from
  `style.ts` and nowhere else. A test fails if a drawing uses anything different.
- **A drawing is data.** `draw` returns an `Art`: a box and a short list of painted paths. The same
  drawing can become a `<symbol>`, an icon, markup, an image or a canvas path
  (`new Path2D(layer.d)`).
- **Same seed, same drawing.** Nothing here reads the clock or `Math.random`.
- **Small.** A glyph stays under 40 path commands at every stage and size, and uses no SVG
  filters.
- **Colours follow the theme.** Paths are painted with custom properties (`var(--art-leaf)`, or a
  map token such as `var(--map-soil)`), so switching theme restyles the map without redrawing it.
  `<ArtStyle />` defines them; the `Glyph` component renders it for you.

## Plants

There is one glyph for each `GlyphKey` in the data model, in `glyphs/`. Each has five stages:
0 seed, 1 seedling, 2 young, 3 mature, 4 cropping (fruiting, flowering or bolting).

```tsx
import { Glyph, GlyphSymbols, glyphVariant, variantId, drawGlyph } from '@/art';

// A picture on its own, in a list or on a crop page. `size` is in CSS pixels.
<Glyph glyph={crop.glyph} accent={crop.colour} size={28} label={crop.name} />

// On the map: a few symbols for each planting, then one <use> for each plant.
<defs>
  <GlyphSymbols id={id} glyph={look.glyph} stage={look.stage} sizeCm={look.plantCm}
    seed={look.seed} accent={look.colour} />
</defs>
<use href={`#${variantId(id, glyphVariant(item.turnDeg))}`}
  x={item.x - item.sizeCm / 2} y={item.y - item.sizeCm / 2}
  width={item.sizeCm} height={item.sizeCm} />

// Or the drawing itself.
const art = drawGlyph('leek', 3, 20, planting.seed, crop.colour);
```

Things to know:

- **The box is the plant.** A glyph is drawn in a box 100 units across, centred on the plant, and
  the box is the plant's full spread. So a `<use>` that is `sizeCm` wide is to scale. Young stages
  are drawn small inside the same box. The symbol lets its shadow fall outside the box.
- **Never rotate a glyph.** Its shadow and its lit side would turn with it, and the map has one
  sun. `GlyphSymbols` makes four variants of a planting, each turned its own way with the light
  kept right; `glyphVariant(turnDeg)` shares them out. Scaling a `<use>` is fine.
- **Size changes the drawing.** A plant under 25 cm across gets fewer, bolder marks, so that a row
  of carrots still reads when it is a few pixels high. A large plant gets finer lines and more
  leaves. `draw` works this out from `sizeCm`; `Glyph` works it out from `size`, and either takes
  a `weight` to override it.
- **`accent` is the crop's colour** (`Crop.colour`), and each glyph puts it where that crop is
  recognised. Any CSS colour will do, including `var(--…)`.

| Glyph                                                      | Where the crop's colour goes                    |
| ---------------------------------------------------------- | ----------------------------------------------- |
| `allium`                                                   | The bulb                                        |
| `artichoke`                                                | The bud                                         |
| `asparagus`                                                | The berries on the autumn fern                  |
| `beet`                                                     | The leaf midribs, then the shoulder of the root |
| `brassica`                                                 | The head or sprouting centre                    |
| `cane-fruit`, `soft-fruit`, `strawberry`, `tomato`, `tree` | The fruit                                       |
| `cucurbit`                                                 | The fruit                                       |
| `flower`, `herb`, `green-manure`                           | The flowers                                     |
| `leek`                                                     | The leaves                                      |
| `legume-bush`                                              | The pods                                        |
| `legume-climbing`                                          | The flowers                                     |
| `potato`                                                   | The tubers at lifting time                      |
| `rhubarb`                                                  | The stalks                                      |
| `root`                                                     | The shoulder of the root                        |
| `salad`                                                    | The outer leaves                                |
| `sweetcorn`                                                | The cobs                                        |

## Adding a glyph

Add one file to `glyphs/` that exports `glyph = defineGlyph({ … })`. It is found by name; there is
no list to edit. `glyphs.test.ts` then checks it without being told: five different stages, the
same drawing for the same seed, only the shared style, under the command budget, a dark tone and a
light one so that it reads on wet soil and on dry, and the crop's colour at the last stage. Look at
it in `#/dev/art` at 16 px and at 120 px before you believe it.

Leaves that share a base cost one path command each (`Pen` does not lift when it is already
there), a wide dashed stroke draws a whole row of bars for two, and a dot is a round-capped stroke
of almost no length. That is how the drawings stay small.
