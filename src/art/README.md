# Art

Every picture of a plant, and of the ground and the things that stand on the plot, is drawn here, by code, in one style (`docs/02-design.md` §5.2,
"Living Plot"): seen from above, flat shapes, flat shadows, one sun. Open `#/dev/art` to see all of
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
- **Made to be seen on soil.** A pale leaf vanishes on white and a shadow there is a grey smudge,
  so a picture away from the map brings its own square of soil.

## Plants

There is one glyph for each `GlyphKey` in the data model, in `glyphs/`. Each has five stages:
0 seed, 1 seedling, 2 young, 3 mature, and a fifth that depends on the plant (see "The last
stage").

```tsx
import { CropTile, Glyph, GlyphSymbols, glyphVariant, groundId, variantId, drawGlyph } from '@/art';

// The crop tile of docs/02-design.md §5.3, in a list or on a crop page: the crop as it looks when it
// is ready to pick, on a square of soil. `size` is in CSS pixels, 48 unless set. Beside the crop's
// name it needs no label.
<CropTile crop={crop} />;

// Where there is soil behind it already, or the picture stands without a name beside it.
<Glyph glyph={crop.glyph} accent={crop.colour} size={28} ground="none" label={crop.name} />;

// A few plants in an SVG: a few symbols for each planting, then two <use>s for each plant, with the
// ground under every plant before any plant. The map draws a thousand plants, so it goes one step
// further and joins the drawings of a planting into one path for each paint (`src/map/plants.ts`).
// `grownCm` is how wide a plant is when it is grown, the same
// at every stage (see "The box is the grown plant"), and `stage` comes from `stageToDraw` (see
// "The last stage").
const symbol = (item) => variantId(id, glyphVariant(item.turnDeg));
const place = (item) => ({
  x: item.x - grownCm / 2,
  y: item.y - grownCm / 2,
  width: grownCm,
  height: grownCm,
});
<defs>
  <GlyphSymbols
    id={id}
    glyph={look.glyph}
    stage={stage}
    sizeCm={grownCm}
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
  reads as growth, and nothing jumps. The symbol lets its shadow fall outside the box.
- **So `sizeCm` is not `PlantLook.plantCm`.** That is how wide the plant is on the day. Given as
  `sizeCm` it would shrink a seedling twice. The size to give is `PlantLook.spreadCm`: for an annual
  the crop's `spreadCm`, and for a perennial the `sizeCm` of `growthOn`, which is its grown width at
  the age it has reached.
- **Ground first.** Plants often stand closer than they spread: potatoes are 30 cm apart and
  50 cm across. `GlyphSymbols` therefore makes two symbols for each variant. `groundId(id)` holds
  what lies on the soil (the shadow, a potato's ridge, a patch of disturbed earth, the carpet of a
  green manure) and `id` holds the plant. Draw the ground symbol of every plant in a planting,
  then the plant symbols. Mounds then join into one ridge, and no shadow lands on a neighbour's
  leaves. Clip the ground to the bed, or the ridge at the end of a row lies over the boards.
  `splitArt(art)` gives the same two parts of a drawing for a canvas.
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
  a cooking apple are. The head of a brassica sits among pale leaves, so its edge is a deep one. A
  browser test compares the last stage with the mature stage at 16 px, for every crop in
  `src/data/crops` in its own colour and for every glyph in leaf green.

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
  back. This is every glyph but the four below.
- **`over`**: past its best. A lettuce has bolted (`salad`), a herb is in flower (`herb`),
  rhubarb has thrown a flower spike (`rhubarb`), the asparagus fern has yellowed (`asparagus`).

The schedule engine's `growthOn` gives stage 4 for as long as a crop is being picked, and not every
crop looks like its last stage then. So wherever a planting is drawn, on the map, in a sheet or in
a list, take the stage from

```ts
const stage = stageToDraw(crop, growth.stage);
```

It keeps the stages before 4 as they are. For 4 it gives what the plant looks like while it is
picked, which the glyph says in `picked`:

- Most crops with a `ready` glyph: stage 4.
- Lettuces and other salads, herbs and rhubarb: stage 3, because they are cut before they go over.
- Asparagus: stage 2, the spears. The fern opens once the cutting stops.
- Swiss chard and perpetual spinach: stage 3. They share `beet` with beetroot, but they are cut leaf
  by leaf (`harvest.style` is `cut-and-come-again`) and have no root to show.
- Spring onions: stage 3. They share `allium` with onions, but they are pulled green
  (`pick-over`), before any tops fall.

That a plant has run to seed or is dying back is nothing `growthOn` can say. A caller that knows it
draws stage 4 of an `over` glyph itself.

### Crops that are sown broadcast

A green manure has no rows (`rowCm` is 0), so its glyph is a patch and not a plant: round, with an
uneven edge. Patches set about 0.7 of their width apart join into one even cover, and the plantings
source scatters a broadcast sowing that far apart, so the map can draw it like any other planting.
The source stops at 240 patches, which on a large bed leaves them further apart. For a broadcast
sowing `sizeCm` is therefore the crop's spread, or the gap between patches divided by 0.7,
whichever is larger. One texture across the sown area may take their place once the ground
textures are drawn.

## Ground

A texture is a tile of a few printed marks in a second tone, in centimetres, which repeats without
a join (`textures/`). It holds the marks only. The colour beneath is one flat fill, so a bed's tone
can change with its water without another tile, and "textures off" is leaving the marks out.

```tsx
import { bedGround, coverTexture, paintCss, surfaceGround, TextureDefs, textureFill } from '@/art';

// Once, inside the map's <defs>: one <pattern> for each texture, in world centimetres.
<TextureDefs turnDeg={mapTurnDeg} />;

// A path, a lawn or the plot itself: { base: 'grass', marks: ['grass'] }.
const ground = surfaceGround(area.surface);
// A bed, from its look on the day: { base: 'soilWet', marks: ['mulchStraw', 'weedy'] }.
const soil = bedGround({ moisture, manured, weedy, mulch });

// The flat colour first, then the same outline again for each texture.
<path d={d} fill={paintCss(soil.base)} />;
{
  soil.marks.map((key) => <path key={key} d={d} fill={textureFill(key)} />);
}

// A cover is a hatch in the plate colour, laid over the crops.
const cover = coverTexture(look.cover ?? bed.cover);
{
  cover && <path d={d} fill={textureFill(cover)} />;
}
```

- **Tone is water, marks are condition.** `bedGround` gives one of three tones (`soilWet`, `soil`,
  `soilDry`) from the moisture and from nothing else, so a dark bed is always a wet one. The map
  may mix a fourth of its own for "water soon". The marks are the mulch if there is one, or else
  manure, or else the soil's own: crumbs, a sheen when wet, cracks when it needs water. Weeds come
  up through all of them.
- **`hedgeGround` and `pondGround`** are the scallops of a hedge and the ripples of a pond.
- **A tile has an up.** Grass grows up the screen, and glints and ripples lie level. So when the
  map is turned, give `<TextureDefs turnDeg={mapTurnDeg} />` and each tile is turned back, as the
  plants are. Paving alone goes round with the plot.
- **Leave the marks out when the map is zoomed far out.** The map does, below a fifth of a pixel to
  the centimetre (`MARKS_MIN_ZOOM`). That is a little under the zoom at which a whole plot fills a
  small phone, so the marks show when the plot opens.
- `<TexturePattern image={…}>` takes a picture of the tile in place of its paths, should a browser
  prove slow with them. `artDataUrl(textures.soil.art, theme)` makes one.

## Structures

```tsx
import { ArtLayers, drawStructure, placingOf } from '@/art';

const { x, y, rotationDeg } = placingOf(structure.shape);
const art = drawStructure(structure, mapTurnDeg);
<g transform={`translate(${x} ${y}) rotate(${rotationDeg})`}>
  <ArtLayers art={art} />
</g>;
```

- **Centred on the footprint, in centimetres, and it turns with it.** This is the one kind of
  drawing that is rotated. `mapTurnDeg` is how far the map itself is turned; with the shape's own
  rotation it decides which pitch of a roof is the lit one, and it keeps a butt's gauge starting at
  the top of the screen. Draw again when the map is turned.
- **No shadow.** The map casts one flat shadow for everything that stands on the plot.
- **The key line** is a layer with `key: true`. It has no width in centimetres: `ArtLayers` draws
  it 1.2 px wide at every zoom with the class `art-key`, which makes it half as thick again in
  Bright sun. `<ArtStyle />` must be on the page for that.
- **Walk-in structures** (`WALK_IN_KINDS`: greenhouse, polytunnel, fruit cage) are frames and nets
  in the plate colour with nothing filled in, to be drawn above the beds and plants inside them.
- **A water butt** shows its level as a ring that fills clockwise, so the level is read from how
  far the blue goes. Without a `butt` record it has no gauge.
- A kind drawn on a footprint that it has no drawing for, such as a shed that is a polygon, gets a
  plain fill and the key line.

## Supports

`drawSupport(kind, piece, { turnDeg, seed, isPlanned })` in `supports/` draws what holds a crop up.
A `piece` comes from `supportPieces` in `domain/spacing`: one wigwam, one net, one pair of rows. The
drawing is centred on it, in centimetres, with its length along x. It lies over the plants, so it is
lines and no fills, each a pale one on a wider dark one, which shows on soil and on leaves. `turnDeg`
is the turn of the rows, the bed and the map together, and only the shadow goes by it. What is only
planned is dashes and open rings, without a shadow.

## Trees through the year

`drawCanopy(state, seed, accent)` draws the canopy of a `Tree` on the map in one of
`CANOPY_STATES`: bare, blossom, leaf, fruit, autumn. It is in the same box as the `tree` glyph and
has no shadow, because the map shows a canopy see-through. The same seed gives the same outline in
every state. `canopyStateOn(date, { evergreen, bears })` says about which state a tree is in. Give
`bears: false` for a tree with no `cropId`, which then has neither blossom nor fruit.

## Adding a glyph

Add one file to `glyphs/` that exports `glyph = defineGlyph({ … })`. It is found by name; there is
no list to edit. `glyphs.test.ts` then checks it without being told: five different stages, the
same drawing for the same seed, only the shared style, under the command budget, a dark tone and a
light one so that it reads on wet soil and on dry, its ground layers first, and the crop's colour
at the last stage. `e2e/art.spec.ts` holds the last stage of every crop that uses it to being told
from a mature plant at 16 px. If a crop is picked before it looks like the last stage, say in
`picked` what it looks like then; an `over` glyph always needs it. Add a crop or two to
`gallery/sample-crops.ts` in the colours the crop data gives them. Look at it in `#/dev/art` at
16 px and at 120 px, and in a bed, before you believe it.

Paint anything that lies flat on the soil with `brush.ground(…)` and paint it first; shadows that
come first count as ground too.

Leaves that share a base cost one path command each (`Pen` does not lift when it is already
there), a wide dashed stroke draws a whole row of bars for two, and a dot is a round-capped stroke
of almost no length. That is how the drawings stay small.
