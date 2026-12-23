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
- **Made to be seen on soil.** A pale leaf vanishes on a pale card and a shadow there is a grey
  smudge, so a picture away from the map brings its own tile of soil.

## Plants

There is one glyph for each `GlyphKey` in the data model, in `glyphs/`. Each has five stages:
0 seed, 1 seedling, 2 young, 3 mature, and a fifth that depends on the plant (see "The last
stage").

```tsx
import { Glyph, GlyphSymbols, glyphVariant, groundId, variantId, drawGlyph } from '@/art';

// A picture on its own, in a list or on a crop page. `size` is in CSS pixels. It stands on a
// rounded tile of soil; say ground="none" where there is soil behind it already.
<Glyph glyph={crop.glyph} accent={crop.colour} size={28} label={crop.name} />;

// On the map: a few symbols for each planting, then two <use>s for each plant, with the ground
// under every plant before any plant.
const symbol = (item) => variantId(id, glyphVariant(item.turnDeg));
const place = (item) => ({
  x: item.x - look.plantCm / 2,
  y: item.y - look.plantCm / 2,
  width: look.plantCm,
  height: look.plantCm,
});
<defs>
  <GlyphSymbols
    id={id}
    glyph={look.glyph}
    stage={look.stage}
    sizeCm={look.plantCm}
    seed={look.seed}
    accent={look.colour}
  />
</defs>;
<g>
  {items.map((item) => (
    <use href={`#${groundId(symbol(item))}`} {...place(item)} />
  ))}
  {items.map((item) => (
    <use href={`#${symbol(item)}`} {...place(item)} />
  ))}
</g>;

// Or the drawing itself.
const art = drawGlyph('leek', 3, 20, planting.seed, crop.colour);
```

Things to know:

- **The box is the grown plant, at every stage.** A glyph is drawn in a box 100 units across,
  centred on the plant, and the box is the plant's full spread when it is grown. `sizeCm` is that
  spread, so it is the same for a seedling and for a mature plant: the stage does the growing, and
  a seedling is drawn small in the middle of the same box. Swapping one stage for the next then
  reads as growth, and nothing jumps. A caller that shrank `sizeCm` for young plants as well would
  shrink them twice. The symbol lets its shadow fall outside the box.
- **Ground first.** Plants often stand closer than they spread: potatoes are 30 cm apart and
  50 cm across. `GlyphSymbols` therefore makes two symbols for each variant. `groundId(id)` holds
  what lies on the soil (the shadow, a potato's ridge, a patch of disturbed earth, the carpet of a
  green manure) and `id` holds the plant. Draw the ground symbol of every plant in a planting,
  then the plant symbols. Mounds then join into one ridge, and no shadow lands on a neighbour's
  leaves. `splitArt(art)` gives the same two parts of a drawing for a canvas.
- **Never rotate a glyph.** Its shadow and its lit side would turn with it, and the map has one
  sun. `GlyphSymbols` makes four variants of a planting, each turned its own way with the light
  kept right; `glyphVariant(turnDeg)` shares them out. Scaling a `<use>` is fine.
- **Size changes the drawing.** A plant under 25 cm across gets fewer, bolder marks, so that a row
  of carrots still reads when it is a few pixels high. A large plant gets finer lines and more
  leaves. `draw` works this out from `sizeCm`; `Glyph` works it out from `size`, and either takes
  a `weight` to override it.
- **`accent` is the crop's colour** (`Crop.colour`), as it looks in daylight, and each glyph puts
  it where that crop is recognised. In the dark theme it is dimmed with the rest of the art: on a
  page by `color-mix()` and the `--art-dim` property, so any CSS colour will do, and on a canvas
  by `paintHex`, which can only dim a hex colour.
- **Nothing is told by colour alone.** Fruit, pods, cobs, roots and herb flowers have a pale edge,
  so they show even when the crop is as green as its own leaves, as a courgette, a gooseberry and
  a cooking apple are. A browser test compares the last stage of every glyph with its mature stage
  at 16 px, in the colours of `gallery/sample-crops.ts` and in leaf green.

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

### The last stage

Stage 4 does not mean the same thing for every crop, so each glyph says which it draws in
`lastStage`, and `stageName(stage, glyph.lastStage)` gives the word for a caption.

- **`ready`**: the crop at its best, to pick now. Fruit has coloured, pods hang, cobs show, a bulb
  has swollen and its tops have fallen, a root's shoulder stands proud, potato haulm is dying
  back. Draw stage 4 from the first harvest to the last. This is every glyph but the four below.
- **`over`**: past its best. A lettuce has bolted (`salad`), a herb is in flower (`herb`),
  rhubarb has thrown a flower spike (`rhubarb`), the asparagus fern has yellowed (`asparagus`).
  These are picked while they are mature, so stay at stage 3 through the harvest and use stage 4
  only once it has ended or the plant has run to seed.

### Crops that are sown broadcast

A green manure has no rows and no plants to place (`rowCm` is 0). Its glyph is a patch for lists
and icons, drawn so that patches set close together join into one even cover: the gallery's bed
is made that way. A whole area sown broadcast is better filled with one texture than with
hundreds of patches; that texture comes with the ground textures.

## Adding a glyph

Add one file to `glyphs/` that exports `glyph = defineGlyph({ … })`. It is found by name; there is
no list to edit. `glyphs.test.ts` then checks it without being told: five different stages, the
same drawing for the same seed, only the shared style, under the command budget, a dark tone and a
light one so that it reads on wet soil and on dry, its ground layers first, and the crop's colour
at the last stage. Add a crop or two to `gallery/sample-crops.ts` in the colours the crop data
gives them, and `e2e/art.spec.ts` will hold its last stage to being told from a mature plant at
16 px. Look at it in `#/dev/art` at 16 px and at 120 px, and in a bed, before you believe it.

Paint anything that lies flat on the soil with `brush.ground(…)` and paint it first; shadows that
come first count as ground too.

Leaves that share a base cost one path command each (`Pen` does not lift when it is already
there), a wide dashed stroke draws a whole row of bars for two, and a dot is a round-capped stroke
of almost no length. That is how the drawings stay small.
