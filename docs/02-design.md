# 02. Experience and visual design

Read with [`research/04-ux-and-visual-design.md`](research/04-ux-and-visual-design.md), which holds the evidence and the sources for the flows, and [`research/13-visual-identity.md`](research/13-visual-identity.md), which holds them for the look. This document is the decision. A living visual reference is in [`design/concept.html`](design/concept.html), drawn with the owner's real layout.

## 1. Design goals

1. A grower standing at the plot can answer "what needs doing today?" in five seconds and record having done it in two taps.
2. A grower on the sofa in January can lay out the year without reading a manual.
3. The plot on screen looks like their plot, and looks lovely.

## 2. Information architecture

Four tabs in a bottom bar. Settings sit behind a cog on every tab.

| Tab | Job | Key content |
|---|---|---|
| **Today** | Operate | Weather strip, frost banner, "Needs water" card, jobs (overdue, today, this week), ready to harvest, suggestions |
| **Plot** | See and arrange | The map, View and Edit modes, layer switcher, season scrubber, bed sheet |
| **Plan** | Plan the year | Crop timeline by bed or crop, sowing calendar, rotation table, seed box |
| **Journal** | Remember | Harvest log and totals, notes, photos, problems, bed histories |

- Default tab: Plan from November to February, Today from March to October. The user can pin either.
- Desktop (at least 1024 px wide): the tab bar becomes a left rail, and the bed sheet becomes a right-hand panel beside the map. Same components, different container.
- Routes (hash-based): `#/today`, `#/plot`, `#/plot/bed/:id`, `#/planting/:id`, `#/plan`, `#/plan/rotation`, `#/journal`, `#/crops`, `#/crops/:id`, `#/settings`. A sheet's open action is in the address too, and so is what it starts with: `#/plot/bed/:id?do=plant&crop=leek&variety=musselburgh` opens the planting form filled in, which is how suggestions and the seed box plant something.

## 3. The Plot tab

### 3.1 View mode (default)

- One-finger drag pans, pinch zooms about the midpoint, double-tap zooms to the bed or back to fit. Zoom and fit buttons are always present for one-handed use.
- **Beds never move in View mode.**
- **The plot lies the way round that fills the screen.** On a phone held upright, a plot that is wider than it is tall is turned a quarter, if that draws it at least 15% larger. It lies level again when the phone is held sideways. The north point says how it lies, and pressing it turns the map a quarter, which is remembered on that phone. Names, plants, shadows and drops stay upright whichever way the plot lies.
- The controls (north point, scale bar, whole plot, out, in) stand in a row under the plot on a phone held upright, and at its left and right on a wide screen. At rest they cover nothing, and they ride on the sheet when it opens.
- Tap a bed, tree or structure: it is marked out with a string line and the bottom sheet opens at its peek height. The map pans so the selection stays visible above the sheet. The plot keeps its size: one that shrank and grew with every tap would never sit still.
- Long-press a bed: quick actions (Watered, Log harvest, Add note, Report problem).
- Labels: each bed's name on a plate inside the bed (§5.2). A name that does not fit across its bed is turned to run along it, then shortened (Bed 12 to 12, Rhubarb bed to Rhubarb), and one that fits no way is hidden until the map is zoomed in, leaving the bed's state square. A plate never covers a neighbouring bed. (The owner's previous tool fails at exactly this.)
- Level of detail: individual plant glyphs when a plant is at least about 12 px across; otherwise the bed's rows are drawn as drills (§5.2).

### 3.2 Edit mode

Entered from the "Edit layout" button in the title bar, or from "Move or resize" in the sheet and the long-press menu of the thing that is in the wrong place. The title bar turns to ink and says "Edit layout", a grid of one metre appears, and Undo, Redo, Add and "Done" take the place of the tab bar. The sheet rests on those four buttons, so they stay in reach while it is open.

- Select first, then drag. Dragging an unselected object pans the map. A path or grass lies under everything else, so a tap selects it only when nothing is selected, and a drag that starts on a bed standing on it pans.
- **The map comes closer by itself** when something small is selected, until its handles stand on its corners with room for a thumb between them. From further off they stand 96 px apart, on a dashed frame around it. Once someone moves the map themselves it stays as they left it, because whoever zooms out to carry a bed further has a reason. While a finger holds something, nothing but that finger moves the map, which goes along when it reaches the edge.
- Handles have a hit area of at least 48 px regardless of zoom. The rotate handle sits outside the box, on the side that is seen at the top. A live label floats above the finger: the size ("1.2 × 3 m"), the angle, or the place ("2.4 m from the left").
- Snapping: neighbour edges and centres, the plot boundary, equal gaps along a row, and the size or angle of a neighbour of the same kind, within 8 px and never more than 15 cm. Otherwise a 10 cm grid (5 cm when zoomed in). Guides are solid lines, unlike the string line round what is selected, and equal gaps show their length. Rotation snaps to 15° with a strong detent at 0° and 90°.
- **Numeric entry** for position, width, length and rotation in the sheet. People measure beds with a tape. A number that is longer than the plot is read as centimetres, so 282 is 2.82 m. "Across", "down", "left" and "top" are always as seen on the screen, whichever way the plot lies.
- Add palette: bed (rectangle, L-shape, polygon, circle), path, tree, hedge, and structures (§3.4). New objects appear in the centre of the view.
- Duplicate, "repeat as grid" (for runs of identical beds), lock, delete.
- Undo and redo buttons are always visible; history persists for at least 50 steps. Presses of an arrow or a stepper that follow each other within about half a second are one step. Deleting shows an "Undo" toast for 6 seconds instead of a confirmation dialog.
- Every gesture has a button equivalent. The arrows (10 cm a press) and the quarter turn are at the sheet's lowest height, in reach of the thumb that holds the phone, and the arrow keys do the same.
- Objects marked `needsConfirm` in the starter layout show a small "Check me" mark, a yellow square with a question mark, until the user edits or confirms them.

### 3.3 Layers and time

- **Layer strip** (one at a time): Natural, Moisture, Rotation, Soil, Sun, Harvest, Gaps. Turning a layer on replaces each bed's soil with one flat colour for its state. Crops are left out, or drawn as plain drills on a layer that is about the crops themselves, and nothing is faded (§5.2). A legend strip is always visible while a layer is on.
- Nothing is encoded by colour alone. Moisture pairs a blue ramp with a droplet gauge and a word. Rotation pairs colour-blind-safe colours with a family letter and pattern.
- Influence zones (root zone, hedge strip, rain shadow) are drawn as dashed lines or open hatches (§5.2) when a tree or an affected bed is selected, and always in the Moisture and Sun layers. A tree or a hedge shows how far its own roots reach. A bed shows the reach of everything that drinks from it. The sheet has the same dashed line beside the words, and lists the beds or the trees with their share of the water, so that the map is never the only place that says it. The rain shadow behind a wall comes with the shade of the Sun layer (package U8).
- **Season scrubber** above the tab bar: a twelve-month ruler with week snapping, frost-risk bands and a flag for the date. Dragging redraws every bed for that date with crops at the right growth stage. Past dates show what was logged; future dates show the plan, and the flag says so ("Plan, 12 Sep"). A year switcher sits at its left end, and "ghost last year" prints last year's family letter faintly in each bed.

### 3.4 Structures

In the Add palette the user sees one list; in the data model they split three ways. **Structures:** shed, greenhouse, polytunnel, cold frame, compost bay, water butt, tap or trough (kind `tap`), fruit cage, gate, bench, stump. **Areas:** path, grass, hedge, fence, pond. **Bed covers** (a property of a bed, not an object): fleece, mesh, cloche, cold frame. Each has a footprint, an optional height (for shade) and type-specific properties. A water butt has capacity, the roof it collects from and a current level.

### 3.5 The bottom sheet

Three heights: peek (about 96 px), half and full. Never stacked. It has a visible close button and responds to Back.

**Bed sheet**

- Peek: name, size, crop chips, water state badge with "days until water needed", condition badges.
- Half: primary actions as large buttons (Watered, Plant, Log, Condition), then what is growing with the next job for each.
- Full: sections, collapsed by default except the first.
  - **Growing now and next**: plantings with their mini timelines; add planting.
  - **Water**: 14-day chart of rain, watering and soil water; the reason line; soil check ("I checked: wet / moist / dry"); rain-gauge entry.
  - **Condition**: the ledger (§4.3) and current badges.
  - **Rotation**: the last five years of families with any warnings.
  - **Problems and notes**: per-bed log.
  - **Bed settings**: name, soil type and depth, raised or open, cover, mulch, slope, exposure.

**Tree sheet**: type, rootstock or size, canopy radius (also draggable on the map), height, the beds it affects and by how much, pruning and feeding jobs.

## 4. Key flows

### 4.1 Watering (two taps)

- Today → "Needs water" card lists thirsty beds as chips with litres or cans needed. Tap **Water all** or one bed's chip, and it is logged as a good soak. A toast offers "Undo" and "Change amount" (light, good soak, number of cans).
- If rain is forecast: "Hold off: about 9 mm expected Thursday (80% likely)". Seedlings, new transplants and covered beds ignore the hold-off and are listed separately.
- The same action is on the bed sheet and on long-press.

### 4.2 Adding a planting

1. From a bed ("Plant"), or from the Plan tab ("Add crop").
2. Pick a crop. What is good to start now comes first, then the rest by when their time comes, each with that time ("Sow outdoors now, until mid Jul"). A crop that was in the bed too recently says so with a stamp and the reason. One search finds crops, other names and varieties. Kinds of crop become filters once the library is too long to scroll.
3. One screen then has everything filled in: variety (optional), how to start it (for example "sow indoors, plant out"), when, where in the bed (the free part, or a rectangle that the user draws), rows or a block, and how many plants. It opens with the plan in a sentence ("80 leeks. Sow in a seedbed from 6 to 20 Mar, and lift from about late Sep."), with the dated chain below it. The map shows the plants in the bed at their true spacing while the user changes things. Warnings on rotation, condition and room stand there as stamps with their reasons, and never stop anyone.
4. If the bed is full, the plan starts when ground comes free, and says what has to be out by when. "Growing now" is for a crop that was there before the app. It opens with a guess, and the day that the user gives decides which way of growing it was: beans sown in November are for early summer. A day that cannot be right is refused at its field.
5. Optional: "Repeat sowings" (every so many days, how many, and no more than the season has time for).
6. Save, with undo. Jobs appear on Today when they are due.

**A planting has a screen of its own.** It says how the crop is doing in a sentence, then lists its steps from sowing to clearing. A tick means "done today", and a tap on the date opens it: to say on which day it was done, or to move the plan. The dialog says what the change does to the harvest before it is saved. Each date that is logged re-flows the later ones. A step that nobody noted, before one that was done, has no box to tick, since it was not done today: a tap says when it was. A crop that is picked every year shows its next season, is never late for one that is over, and stays until the user clears it or plans to. Once no season is left before that day, clearing it is the only step that is left. Repeat sowings are linked: a new date can be for this one or for this and the later ones, the variety for one or for all, and any one of them or all can be deleted.

In the bed's sheet, "Growing now and next" lists the same plantings, each with the job that is due within two weeks as a tick box under it. What is over is folded away.

Status of a planting moves through planned → sown → (pricked out) → hardening → planted out → harvesting → cleared.

### 4.3 Bed condition

"Condition" on the bed sheet opens a row of large chips: Manured, Composted, Mulched, Limed, Green manure sown, Dug, Weeded, Covered, Uncovered, Fed, pH tested. One tap logs it today; a second line allows amount, material and date. The ledger shows as a dated list, and derived badges show on the bed ("Manured Nov '26", "Limed Feb '26", "Covered"). Rules warn at the right moment, for example choosing carrots for a bed manured this winter, or liming within three months of manure.

### 4.4 Logging at the plot

- Harvest: tap the crop on Today or the bed sheet → preset amounts (handful, bowl, trug, or count, or grams by stepper) → done.
- Problem: camera or pick from likely problems for that crop and season → bed is pre-filled → optional note. Logged problems with soil persistence (clubroot, white rot) create a long rotation exclusion for that bed.
- Note: free text or dictation via the keyboard, optional photo.

### 4.5 First run

1. "Where is your plot?" Search a place name, use device location, or type coordinates. Skippable. This sets weather and frost dates.
2. "Start from": the owner's starter layout (default in this build), a half plot, a full plot, or blank.
3. Land on the Plot with one coach mark: "Tap a bed to see it. Use Edit layout to change the map."
4. A dismissible checklist card on Today: confirm the layout, set soil type, add what is growing now, install to the home screen, make a first backup.

### 4.6 Suggestions and gaps

- **"What could go here?"** is an action on any bed with free space (and on a free region when adding a planting). It opens a list of up to eight crops, best first. Each row shows the crop glyph and name, the dated summary ("Sow direct now, harvest from late Sep") and one or two reason chips ("3 years since brassicas", "Limed in Feb", "Seeds in your box"). Cautions show in amber ("Thirsty crop beside the apple tree"). Tapping a row opens the normal planting summary card pre-filled; Save plants it.
- **Gaps** is a view in the Plan tab: a list of free bed-windows of three weeks or more through the year ("Bed 9: free 8 Jul to spring"), each with its top two fillers and a "Plant" button.
- Today shows at most two suggestion cards, and only when a bed is empty now or about to be.

### 4.7 Problems and alerts

- **Alert card** on Today: an icon and title ("Blight weather Thursday and Friday"), which plantings it affects, what to do, and when it stops applying, with Done, Snooze and Dismiss. Frost tonight is the only alert promoted to a banner.
- **Problem picker** (from "Log" or long-press): first the camera button, then "Likely now" (problems for that bed's crops that are active this month), then search of the full catalogue, then "Something else" with free text. Severity is three chips: a few, some, bad.
- Each catalogue problem has a page: signs, what to do, prevention, which of your beds have had it.
- A logged soil-persistent problem shows as a red corner flag on the bed in the Rotation layer with "Avoid alliums here until 2041".

### 4.8 Crops and the seed box

The Plan tab has a segmented control: Timeline, Calendar, Rotation, Gaps, Crops. **Crops** is the catalogue (`#/crops`) with a "Seed box" filter and an "Add to seed box" action on each variety. The crop picker in "Add planting" is the same catalogue component.

## 5. Visual design: "Living Plot"

The evidence, the audit of the first design and the typeface tests are in [`research/13-visual-identity.md`](research/13-visual-identity.md).

An allotment already has a graphic language, and it is a printed one: the cropping plan, the seed packet, the plant label and the job list in the shed. All four are flat ink on a plain ground, and all four were made to be read outdoors with soil on your hands. Living Plot is those four things made live. It borrows their structure and none of their age: no faded paper, no worn textures, no ornaments.

The app is used in full sun, in one hand. Sunlight squeezes every pair of colours towards the same small contrast, so what survives is what is furthest apart in lightness and is drawn large and thick. The rules below follow from that as much as from the look.

**Seven rules.** Every screen is judged against them (§7).

1. **Print, not glass.** Flat opaque inks on a white ground. No gradients, blur, glow, translucent panels or soft shadows. A tree's canopy is the one thing drawn see-through, because the beds under it matter.
2. **One ink for words.** Text is `--ink`. A softer second ink, `--ink-muted`, is allowed for supporting sentences and a test holds it above 7 to 1. There is no grey text. Rank comes from size, weight and position.
3. **Ruled, not boxed.** A section starts under an ink rule with its heading. Rows are divided by a line. Nothing sits in a rounded card. Outlines are kept for things that can be pressed and for labels.
4. **Shape says what a thing is.** A fact is written on a pointed plant **label**. A state is a **stamp**: a small square that holds the state's mark, with its word beside it in ink. An action is a **block**, with its word inside it. A quiet stamp is outlined and one that asks for action is solid. A stamp's word is never inside a fill, so a state cannot be taken for a button, even with all colour removed.
5. **Colour means something.** Green is "do this": primary actions, the active tab, done. Blue is water. Yellow is "soon". Red is "today" or a problem. The thing that is chosen is ink reversed out to white. Colour is never decoration and never the only signal.
6. **The plot is the picture.** The map is where the colour and the drawing are, and the only place boldness is spent. Everything around it is plain, sturdy and quiet. A crop is always shown by its own drawing on a square of soil, never by an emoji or a stock icon.
7. **Words do the work.** Whole short sentences ("3 mm of rain in 9 days against 31 mm lost"), not facts joined by dots. No capitals for labels, no label above a heading, no emoji.

### 5.1 Tokens

`src/ui/tokens.css` holds the values, and `tokens.test.ts` holds them to the rules and keeps the concept page's values equal to them. The light theme is shown. Every theme defines the same names.

| Token | Light | Use |
|---|---|---|
| `--ground` | `#FFFFFF` | The page. `--surface` (sheets and dialogs) is the same white: one paper. `--parchment` is the old name of `--ground`, kept until nothing uses it |
| `--wash` | `#EEF1EC` | Pressed and resting fills behind controls. Never the only sign of a state |
| `--ink` | `#0E1A14` | Words, rules, outlines |
| `--ink-muted` | `#3B4A41` | Supporting sentences. 9 to 1 on white |
| `--leaf` | `#1F5A3A` | "Do this": primary blocks, the active tab, ticked boxes. Text on it is `--on-leaf` |
| `--water` | `#1259B5` | Water: watering actions, rain, the drop. `--water-deep` is water text on `--water-soft` |
| `--caution` | `#F2A100` | "Soon": the solid square of a Water soon stamp, with its mark in `--on-caution`. It always keeps an ink outline, because yellow has no edge on white |
| `--amber` | `#7A4400` | The same warning as text or an icon on white |
| `--alert` | `#C0221A` | "Today", problems, frost tonight. Text on it is `--on-alert` |
| `--rule`, `--control-line` | `#0E1A14` | Section rules and the outlines of controls, drawn at `--stroke` |
| `--line` | `#8A958E` | The line between rows that spacing already separates. It never carries meaning |
| `--stroke` | `2px` | The thickness of every rule and outline that carries meaning. 3 px in Bright sun |
| `--weight-text` | `400` | The weight of running text. 500 in Bright sun |
| `--shadow-card` | `none` | There are no soft shadows. `--shadow-sheet` is a hard ink rule along the top of a sheet |
| `--leaf-soft`, `--water-soft`, `--amber-soft`, `--alert-soft` | pale tints | No longer used by the kit. They go, with `--parchment`, once the shell has stopped using them. A tint is never how a state is told |

Dark theme: ground `#0F1512`, ink `#EEF3EE`, leaf `#8FD9A8`, water `#8FBCFF`, caution `#FFC24A`, alert `#FF8F80`, with dark text on the solid colours. **Bright sun**: pure white and pure black, a darker green, blue and red, `--stroke` at 3 px and running text at weight 500. Bright sun is a light theme and stays one, because light grounds read better in glare.

Map fills, as tokens `--map-<name>`: `soil` `#6B4A33`, `soil-wet` `#4A3223`, `soil-dry` `#A07D5E`, `soil-manured` `#553726`, `grass` `#9DBF7A`, `grass-shade` `#86AC66`, `woodchip` `#C9A46B`, `gravel` `#B9B5A9`, `paving` `#C8C2B4`, `timber` `#8A6A45`, `hedge` `#3E6B3A`, `canopy` `#5E9A55` at 70% opacity, and `shadow`, one flat tone. New with this design: `key` `#0E1A14`, the line round built things; `plate` `#FFFFFF` with `plate-ink` `#0E1A14`, for names on the map; `plate-water` `#1259B5`, the blue of a drop or a root-zone ring drawn on the plate colour; and `selection` `#0E1A14`, the ink of the line round what is chosen, which is drawn over a casing in the plate colour. A plate is light in every theme, so in the dark theme `plate-water` is a dark blue where `--water` is a pale one, and a test holds it, the key line and the selection line to 4.5 to 1 on the plate. Nothing is drawn with `label` and `label-halo` since names have plates, and they go in the next pull request for the tokens. Moisture: `--moist-wet` `#0A2E63`, `--moist-fine` `#3F86BB`, `--moist-soon` `#F2A100`, `--moist-today` `#C0221A`.

Rotation groups use the Okabe–Ito set, each with a letter and a token:

| `rotationGroup` | Letter | Token | Hex |
|---|---|---|---|
| brassica | B | `--rot-brassica` | `#0072B2` |
| legume | L | `--rot-legume` | `#009E73` |
| allium | A | `--rot-allium` | `#CC79A7` |
| solanaceae | S | `--rot-solanaceae` | `#D55E00` |
| umbellifer | R | `--rot-umbellifer` | `#E69F00` |
| cucurbit | C | `--rot-cucurbit` | `#F0E442` (dark outline) |
| chenopod | O | `--rot-chenopod` | `#56B4E9` |
| perennial | P | `--rot-perennial` | `#555555` |
| flexible | F | `--rot-flexible` | `#8A8F87` (hatched) |
| green-manure | G | `--rot-green-manure` | `#7A9A3A` (stippled; mustard counts as brassica, clover and tares as legume) |

**Type.** Two faces, both open-licence and self-hosted.

- **Besley**, bold, is the voice: screen titles, section headings, the name at the top of a sheet and large figures. It is a Clarendon, the sturdy slab serif of seed packets and show posters. Never smaller than 20 px, never italic, never in capitals. It always uses its own proportional figures: the font draws its bold tabular zero at the wrong weight, so `index.css` turns tabular figures off for headings and for the `font-display` class.
- **Fira Sans** is the workhorse: everything else. 400 for sentences, 700 for names, labels and buttons, italic only for botanical names. Its zero cannot be read as a letter, its I, l and 1 all differ, and it has tabular figures, which `index.css` turns on for the whole app so that columns line up.

| Class | Size / line, px | Use |
|---|---|---|
| `text-label` | 14 / 18 | Bold only: tab labels and names on map plates. The smallest type in the app |
| `text-small` | 15 / 21 | Supporting sentences. Bold on labels, beside stamps and on small blocks |
| `text-body` | 17 / 24 | Running text and list rows |
| `text-lead` | 20 / 26 | The one sentence a screen opens with |
| `text-heading` | 24 / 30 | Section headings, in Besley |
| `text-title` | 30 / 36 | Screen titles, in Besley |
| `text-numeral` | 40 / 44 | Large figures, in Besley |

Text is left-aligned. No capitals, no letter-spacing, no centred paragraphs. A fact that must be read at a glance, such as a state or an amount to water, is bold beside a stamp or is a figure of 24 px or more. "Semibold" is set to 700, because Fira Sans has no 600 and Besley is drawn at 700.

**Shape.** Corners go by role, not one radius everywhere: `rounded-control` and `rounded-card` are 6 px (blocks, fields, dialogs), `rounded-tag` is 3 px (tick boxes), a stamp's square has square corners like the plate it comes from, `rounded-sheet` is 0 because a sheet is a sheet of paper, and `rounded-full` is only for things that are round, such as a radio button or a water butt. Nothing is pill-shaped. A rule or outline that carries meaning is `--stroke` thick. Spacing is on a 4 px grid.

**Motion.** Interface transitions 150 to 250 ms ease-out, growth morphs 400 ms. Motion only answers an action or shows time passing on the scrubber: no entrance animations, no hover lifts, no pulsing. Everything respects `prefers-reduced-motion` and an in-app "Calm" switch.

**Icons.** The app's own actions and tabs (water, plant, log, condition, the four tabs, frost, the weather, the drop that empties) get our own icons, in `src/ui/icons`: drawn for 24 px, with solid parts so that they hold in glare. Lucide is kept for ordinary utility icons (close, back, search, settings). Every icon's line is 2.5 px on screen at any size, ours and Lucide's alike: `main.tsx` sets it once for the whole app, because a stock icon's line is 2 px and thins further when the icon is drawn small. The drop is drawn smallest of all, in a stamp or on a plate, and its line is 2 px on screen at any size. No emoji anywhere. Plants and map objects are our own procedural art (§5.2).

### 5.2 Map art

The map is drawn as a printed plan that happens to be alive.

- **Two kinds of thing, drawn two ways.** Built things (the boards of a bed, a shed, a butt, a paved path) have square corners and an ink key line in `--map-key`, about 1.2 px on screen at any zoom and half as thick again in Bright sun. Living things (plants, trees, hedges, grass) are flat cut shapes in two or three tones with no outline.
- **Flat.** No gradients, grain, blur or filters. Texture is a few printed marks in a second tone (tufts on grass, flecks on woodchip, scallops on a hedge, joints in slabs), sparse enough to stay quiet at fit zoom. Textures are small pre-rendered tiles scaled in world units. There is a "textures off" setting.
- **Shadows** are flat, hard-edged and offset to a single sun direction. Everything that stands on the plot casts one tone, `--map-shadow`, except the plants. They cast a lighter one, the art's own shadow colour at 22%, or 12% under an open plant such as sweetcorn or a carrot (`src/art/style.ts`). Plants stand close together on dark soil, and in the full tone a young plant stands on a dark disc and a full bed turns muddy. A canopy casts none: it is already see-through, and a shadow seen through it only muddies the picture. Things of about one height, such as two beds, never shade each other, and a shadow stops where the plot does.
- **Beds**: a timber edge with the key line, then soil. Soil tone carries moisture (darker when wet, paler when dry) and texture carries condition (manured has darker flecks, mulched has straw dashes, covered has an open mesh hatch in the plate colour, weedy has scattered tufts). Tone is never the only signal, because the bed's plate carries the state. A bed's edge always comes from its boards and key line, never from its fill: dry soil and woodchip are close in lightness.
- **Names sit on plates.** A bed's name is on a white plate (`--map-plate` with the key line, text in `--map-plate-ink` at `text-label`, 20 px high at any zoom) at the top left of the bed, like a label pushed into the soil. There is never text on soil, grass or leaves, and never a halo. Plates draw above canopies.
- **A plate never leaves its bed.** It is one line, and it is fitted in the order the map core uses for names: across the bed; if the name is too long for that and the bed is taller than it is wide, turned to read up the bed; then the bed's short name, if it has one, which is the number its name ends in or the name without the word "bed"; and if nothing fits, the state square alone at the top left. The name is still in the sheet and in the spoken label, and returns as the map is zoomed in. At the zoom that fits a whole plot on a phone, many beds will show a short name or the square alone. That is intended: the picture and the squares are the overview.
- **The state square.** A square joined to the end of the plate carries the bed's water state as a drop that empties: full for Wet, two thirds for Fine, one third for Water soon, empty for Water today. Wet and Fine are a blue drop (`--map-plate-water`) on the plate colour. Water soon is a drop in `--on-caution` on solid `--caution`. Water today is a drop in `--on-alert` on solid `--alert`. Fill, level and colour all change, so the state reads without colour. It is the stamp of §5.3, the same square as in the lists, and it stays upright when its plate is turned. It is always drawn whole, with its drop: on a bed smaller than the square it is centred on the bed, and where two squares would overlap, the one that asks for water sooner is drawn on top. A bed's state is therefore never told by soil tone alone at any zoom.
- **Plants**: a glyph grammar per family, drawn top-down at true spacing, in five growth stages (seed dot, seedling, juvenile, mature, fruiting or bolting). Variation comes from a random seed fixed per planting so rows look organic but never flicker.

| Family | Glyph archetype |
|---|---|
| Brassicas | Overlapping rounded rosette; purple flecks for sprouting broccoli, tight white centre for cauliflower |
| Alliums | Thin radiating strokes; leeks as a fan |
| Legumes | Paired leaflets around a cane dot; wigwam or row of canes for climbers |
| Potato family | Compound leaf cluster; potatoes as a ridged mound with tufts; fruit dots for tomatoes |
| Roots and umbellifers | Feathery top with a coloured shoulder ring (orange, cream, purple) |
| Beet family | Upright glossy leaves with coloured midribs |
| Cucurbits | Large lobed leaves on a trailing vine with fruit |
| Salads | Frilly rosette |
| Sweetcorn | Starburst of strap leaves |
| Strawberries, rhubarb | Trifoliate clump with red dots; large crinkled leaves on red stalks |
| Soft fruit | Scalloped bush with berry dots |
| Trees | Seasonal canopy (bare, blossom, leaf, fruit, autumn) drawn at 70% so that the beds under it show; a solid trunk dot in the key colour, ringed in the plate colour, so the tree can be found under its own leaves; a dashed root-zone ring. Until the second part of the artwork (A1) brings the seasons, every tree is in leaf all year |
| Green manure | Even fine stipple across the area |

- **Level of detail.** Plants are drawn one by one when a plant is about 12 px or more across. Below that the bed shows its **drills**, as a cropping plan does: a line along each row in the crop's deep tone, with dashes in its pale tone, at the true row spacing. Plants that stand 30 cm apart or more are dots along their row instead of a line, because each of them counts. A bed never falls back to a tinted swatch.
- **Not yet real is dashed.** An empty bed shows a dashed outline in the plate colour. A proposed planting (Draft my plan) is drawn as dashed drills with a dashed plate, and accepting it inks it in. The plan for a future date is drawn exactly like the record of a past one, and the scrubber's flag says which it is ("Plan, 12 Sep").
- **Selection** is a string line: `--map-selection` dashes over a casing in the plate colour, with a peg at each corner. Never a glow.
- **Influence zones** (root zones, shade, rain shadow) are dashed rings or open hatches, never fills: dashes in `--map-plate-water` or `--map-key`, edged with the plate colour so that they read on soil, grass and every layer colour.
- **Layers.** Turning on a layer replaces each bed's soil with one flat colour for its state. Nothing is faded to make room for it: crops are left out, and a tree is drawn as an outline with its trunk dot, so nothing tints the colour that carries the state. A layer that is about the crops themselves (Gaps, Harvest) may keep them as drills. The plate still tells the state, and the key above the map shows each colour as a small bed beside its word.
- **Plan furniture**: a north point, and a scale bar in alternating ink and plate, as on a printed plan. Each sits on a plate of its own, never lettered straight onto the grass. In the app they belong to the screen-space layer (03 §6), with the map's other controls (§3.1). The north point is a button that turns the map, and the bar's figure changes with the zoom.
- **Structures**: roofs seen from above with a ridge line and a flat shadow; water butts as lidded circles with a level arc; compost bays as slatted squares. All key-lined.
- **Ambience** (Release 2): seasonal trees, rain as short flat strokes, frost as pale marks on the beds, a lit shed window at night, cloud shadows as flat shapes. Any tint is flat, and all of it is off in Bright sun. Limited to one lightweight layer and paused when the tab is hidden.

### 5.3 Components

The kit in `src/ui/` carries the look, so a screen built from it has the look without its author choosing it. Each component's states are shown in the gallery route (`#/dev/gallery`), which is used for visual checks.

| Component | What it is for | Drawn as |
|---|---|---|
| **Label** | A fact about a bed, crop or packet: "Manured in November", "Onion family", "3 years since brassicas" | A pointed tag with an ink outline at `--stroke`, a white fill and `text-small` bold. Not pressable |
| **Stamp** | A state in a word, with its mark: "Water today", "Fine", "Firm", "Test first" | A 24 px square with square corners and an ink outline at `--stroke`, holding the state's mark, then the word in `text-small` bold in ink. Quiet states: a white square, its mark in ink or, for water, in blue. States that ask for action: a solid `--caution` or solid `--alert` square. The word is never inside the fill. A tick is never the mark, because a tick in a square means done. Not pressable. It is the square on a map plate (§5.2) |
| **Block** | An action | Primary: solid `--leaf`. Water actions: solid `--water`. Others: white with a `--control-line` outline. `rounded-control`, 48 px high or more, and 64 px for the row of main actions on a sheet, with the icon above the word. Pressing a block inks it. A block that cannot be pressed yet is dashed and empty: nothing is faded |
| **Choice strip** | Pick one of a few: layers, Plan views, amounts | Joined blocks that share their outlines. The chosen one is ink reversed to white. It scrolls sideways when it does not fit |
| **Tick box** | Mark a job done, or turn a setting on | A 28 px square, `rounded-tag`, with an ink outline at `--stroke`, in a 48 px target. Ticked: solid `--leaf` with a white tick. A tick box leads its row and is empty until ticked; a stamp never leads a row and is never empty, so the two squares are not confused. There is no sliding switch: a setting that is on or off is a tick box, as on a paper form |
| **Section** | A group on a screen | An ink rule at `--stroke`, then a Besley heading. No box, no fill, no shadow |
| **Row** | One item in a list | At least 56 px high. The name on the left in bold, after an icon or a crop tile if it has one, a figure on the right, a stamp at the far right with the squares of a list in one column. A `--line` between rows. A row of a job can be pulled aside: to the right it uncovers a block that says "Done", to the left one that says "Later". The block is outlined until all of it shows. Then it is solid, green or ink, and letting go counts. Whatever a pull does has a button as well |
| **Sheet** | The bottom sheet | White and square-topped, with a hard ink rule along its top edge and a short ink bar as the handle |
| **Tab bar** | The four tabs | White, under the same hard ink rule as a sheet. Each tab is an icon over its label in `text-label` bold. The active tab is a solid `--leaf` block |
| **Month strip** | The year at a glance, and the season scrubber | Twelve ruled boxes, J to D. Frost risk is a hatched band along the foot of the months it covers, never behind the letters. The date is an ink flag on a line |
| **Amount** | How much was picked, in the ways people say it at the plot | A choice strip: a handful, a bowl or a trug, or numbers for a crop that comes in pieces. Any other way of measuring it waits behind a quiet button |
| **Balance bars** | Amounts that only mean something together, such as rain against loss | Bars on one shared scale, each with its figure and its word. What came is solid blue, what was lost is hatched ink, and what is still to come is dashed. Used in place of a row of big-number tiles |
| **Year chart** | When a crop is sown, planted and picked, on its page | One line of twelve months for each thing to do, with its name and its dates in words above it. Under cover is hatched, outdoors is solid `--leaf`, picking is solid ink, and frost is a hatched band along the foot. The months stand once, under the last line, with this month reversed to ink. Today is an ink tick through every line |
| **Water chart** | A bed's water over the past week and the coming days, in its sheet | Bars on two ink lines, one column a day. Rain (solid blue) and watering (hatched) stand on the upper line, which is the ground, on one scale with their millimetres above them. Under it, the water to spare in the soil is one joined level, which drains down to the line "Water needed". A day that asked for water hangs below that line in solid `--alert`. What is still to come is dashed, rain later today included, and today's letter is ink reversed. Each line is named at its end, and the days are listed in words beside the chart |
| **Date dots** | When something happened in each year on record, such as the last frost. It shows how sure a date is, which a date alone does not | One ink dot a year on a ruled line of dates, stacked where they would touch. The dates that matter are ink flags on poles, each with its word and its day |
| **Crop tile** | The picture of a crop wherever one is needed | A square of soil with the crop's own glyph on it. It needs no outline |
| **Notice** | Something to know: frost tonight, blight weather | Urgent: a full-width solid `--alert` block. Otherwise a section with an icon. Never a card with a coloured stripe down one side |
| **Toast** | A confirmation with Undo, and now and then a second action ("Change amount") | Ink reversed to white, with the actions in bold. Two of them take a line of their own |
| **Dialog and field** | | White with a `--control-line` outline at `--stroke`. Fields are 48 px high with their label above in `text-small` bold |
| **Empty state** | | An icon in ink, a heading, one sentence and one block, set left like everything else |
| **Loading** | Holds the place of what is coming | Dashed outlines of the rows to come. Nothing pulses or shimmers |

Buttons also come as quiet (text only, underlined) and destructive (outlined in `--alert`). The stepper, date picker (native), search field and timeline bar are built from the same parts. A stepper is three joined cells, and the cell that has reached the end of its range is dashed off from the number. The droplet gauge is the stamp's mark for water: a drop that empties.

**The kit's names.** F0 named the components before this vocabulary, and package K1 (04 §3) redrew them without renaming them, so no screen had to change. `Button` and `IconButton` are blocks; `Button` takes `tall` for the row of main actions. `SegmentedControl` is the choice strip. A `Chip` is a small block that is its own switch, reversed to ink when chosen, and `ChipRow` sets several in a row that scrolls; for one choice out of a few, use `SegmentedControl`. `Tag` is a label, and its tone colours only its icon. `Stamp` is a stamp, and `StateBadge` is the water stamp, with `DropletGauge` as its mark; `inColumn` stands the squares of a list in one column. `Card` is a section, and `List` and `ListRow` are its rows; `lead` is for the tick box of a job and `swipe` for its two pulls. `HarvestAmount` is an amount, and `More` is the quiet button that uncovers what few people need. `TickBox` is a tick box, and `SwitchRow` is a setting with a tick box that is still a switch to a screen reader. A screen is judged on what it draws for itself (§7).

Sections 3 and 4, and parts of 03 and 04, were written before this vocabulary. Read their words as follows.

| Where they say | Build |
|---|---|
| A chip that filters or picks: layer chips, condition chips, severity chips, amount chips | A choice strip, or a grid of outlined blocks when there are many |
| A chip or badge that states a fact: crop chips, condition badges, reason chips | Labels |
| A state badge, a pill or a droplet gauge | A stamp |
| A card | A section, or a notice |
| "Tinted", "faintly", "slightly lighter" | Outlined, dashed or hatched. A state is never told by a tint |
| A red corner flag on a bed | A solid `--alert` square on the bed's plate |
| A crop swatch, or glyphs that "collapse to swatches" | Drills (§5.2) |
| The kit as listed for F0 in 04: chip, card, state badge, droplet gauge | The same components, as K1 redrew them (above) |

The four seed states, when they arrive: Good and Use this year are outlined stamps, and Test first and Replace are solid yellow ones, each with its own word and mark. Red is kept for today and for problems, so that it stays rare.

### 5.4 Words

Plain UK English. Sentence case. Verbs on buttons ("Water all", "Plant", "Log harvest"). States as words people use: Wet, Fine, Water soon, Water today. Dates as "Thu 14 May" and ranges as "late Jul to Oct". Say "about" for estimates. Empty states do a job: "Nothing to do today. Next: sow broad beans in 9 days."

Write whole short sentences. No middle dots joining facts, no arrows on buttons or links, no emoji, no capitals for emphasis. A number always has its unit and its noun: "4 cans", "3 mm of rain".

### 5.5 Defaults we refuse

Generated interfaces drift to the same few looks, and the first version of this design was one of them (research 13). Each line is a default this app does not use, with what to use instead. A reviewer checks screenshots against this list.

| Refused | Use instead |
|---|---|
| A cream or beige paper ground | White `--ground` |
| A fine, high-contrast serif for headings; an italic or coloured word for emphasis | Besley bold, upright, in one ink |
| A geometric sans chosen by habit | Fira Sans |
| Pill-shaped chips and badges | Labels, stamps and choice strips |
| A pale tint with coloured text as a status; a state's word inside a coloured box | A stamp: an outlined or solid square, with the word beside it in ink |
| Rounded cards with a hairline and a soft shadow; cards inside cards; grids of identical cards | Sections and rows |
| Grey secondary text | `--ink-muted` at most, with size or weight for rank |
| A row of big numbers with small labels | A sentence, or balance bars |
| Emoji as icons | Our icons, or the crop's glyph |
| Facts joined by middle dots | A sentence |
| Capital-letter labels with wide spacing; a small label above a heading | A plain heading in sentence case |
| Gradients, glows, glass, blur, translucent panels | Flat opaque fills |
| Soft drop shadows; a hard offset shadow on a control | No shadow in the interface. Cast shadows belong to the map |
| One-pixel hairlines that carry structure | Ink rules at `--stroke` |
| A coloured stripe down one side of a card | A solid block, or nothing |
| One corner radius on everything | Corners by role (§5.1) |
| Thin outline icons at stock weight | Heavier strokes with solid parts |
| An arrow on every link or button | A verb |
| Sections that fade or slide in; hover lifts; pulsing dots; bouncy easing | Motion only in answer to an action |
| A monospace face for figures | Fira Sans, whose figures are tabular |
| Text over a photo, a texture or a pattern | Text on a plate or on the ground |

The opposite failure is as common, so it is refused too: thick black borders on everything, offset shadows, rotated sticker badges and loud blocks of colour used as decoration. Here outlines are for things that can be pressed and for labels, content is ruled and not boxed, and colour appears only where it means something.

### 5.6 Designing a new screen

1. Start from the words: what must be read, and in what order, by someone standing at the plot.
2. Build it from the kit (§5.3). If a new shape seems to be needed, it is probably a label, a stamp or a block. If it really is new, it goes into the kit in its own PR, not into the screen.
3. Look at it at 390 px in the three themes, then as a greyscale screenshot. Check it against §5.5.
4. Take one thing away.

## 6. Accessibility and outdoor use

- WCAG 2.2 AA as the floor. Both inks reach 7 to 1 in the light and dark themes and 12 to 1 in Bright sun. Every other text pair reaches 4.5 to 1, and 7 to 1 in Bright sun. `tokens.test.ts` checks all of it.
- In the interface, every rule and outline that carries meaning is drawn at `--stroke`, and no icon stroke is thinner than 2 px. On the map the key line is 1.2 px, and 1.8 px in Bright sun; it edges shapes and never carries a state by itself. No text sits on a texture, a picture or a pattern. Every state reads with colour removed.
- Targets at least 48 px; 56 px rows on Today; at least 12 px between adjacent targets.
- Every drag and multi-finger gesture has a single-tap alternative.
- Each bed on the map is focusable with a spoken label ("Bed 4, onions, water soon"), and every map view has an equivalent list ("Beds by dryness").
- Optional "Keep screen on" switch using the Wake Lock API.
- Safe-area insets respected; no reliance on hover; no pull-to-refresh on the map.

## 7. What "amazing" is judged by

A reviewer checking a UI package should ask:

1. Does it look right at 390 px wide, in the light, dark and Bright sun themes, with real data and with none?
2. Can the main action be reached with a thumb and done in two taps?
3. Is every number explained, and every state shown by more than colour?
4. Does it match the tokens and components here, with no one-off colours or font sizes?
5. Does it still feel fast with 60 beds and 400 plants?
6. Does it keep the seven rules in §5, and is it free of every default in §5.5?
7. As a greyscale screenshot, can you still tell what needs doing and which control does it?
8. Would it read in full sun: no grey text, no thin line carrying meaning, no text on a texture?

The kit carries the look, and `src/test/look.test.ts` fails on the defaults that a machine can spot: emoji, raw colours, capital-letter labels and pill shapes in a screen, and tints, shadows and fades in the kit. So questions 4 and 6 come down to what a screen draws for itself. A pill, card, tint, shadow, grey text or emoji that a screen makes for itself is a finding. If the kit lacks a shape a screen needs, the shape goes into the kit in its own PR (§5.6).
