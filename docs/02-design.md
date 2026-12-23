# 02. Experience and visual design

Read with [`research/04-ux-and-visual-design.md`](research/04-ux-and-visual-design.md), which holds the evidence and the sources. This document is the decision. A living visual reference is in [`design/concept.html`](design/concept.html), drawn with the owner's real layout.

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
| **Plan** | Plan the year | Draft my plan, crop timeline by bed or crop, sowing calendar, rotation table, crops, seed box |
| **Journal** | Remember | Harvest log and totals, notes, photos, problems, bed histories |

- Default tab: Plan from November to February, Today from March to October. The user can pin either.
- Desktop (at least 1024 px wide): the tab bar becomes a left rail, and the bed sheet becomes a right-hand panel beside the map. Same components, different container.
- Routes (hash-based): `#/today`, `#/plot`, `#/plot/bed/:id`, `#/plan`, `#/plan/rotation`, `#/journal`, `#/crops`, `#/crops/:id`, `#/settings`.

## 3. The Plot tab

### 3.1 View mode (default)

- One-finger drag pans, pinch zooms about the midpoint, double-tap zooms to the bed or back to fit. Zoom and fit buttons are always present for one-handed use.
- **Beds never move in View mode.**
- Tap a bed, tree or structure: it is highlighted and the bottom sheet opens at its peek height. The map pans so the selection stays visible above the sheet.
- Long-press a bed: quick actions (Watered, Log harvest, Add note, Report problem).
- Labels: one short label per bed, placed inside the bed, hidden when it would not fit at the current zoom. Labels must never cover neighbouring beds. (The owner's previous tool fails at exactly this.)
- Level of detail: individual plant glyphs when a plant is at least about 12 px across; otherwise a tinted crop swatch with the crop name.

### 3.2 Edit mode

Entered from an "Edit layout" button. The top bar tints, a grid appears, and a "Done" button replaces the tab bar.

- Select first, then drag. Dragging an unselected object pans the map.
- Handles have a hit area of at least 48 px regardless of zoom. The rotate handle sits outside the box. A live dimension label ("1.2 m × 3.0 m") floats above the finger.
- Snapping: 10 cm grid (5 cm when zoomed in), neighbour edges and centres, the plot boundary, and equal gaps between beds. Guide lines show while snapping. Rotation snaps to 15° with a strong detent at 0° and 90°.
- **Numeric entry** for position, width, length and rotation in the sheet. People measure beds with a tape.
- Add palette: bed (rectangle, L-shape, polygon, circle), path, tree, hedge, and structures (§3.4). New objects appear in the centre of the view.
- Duplicate, "repeat as grid" (for runs of identical beds), lock, delete.
- Undo and redo buttons are always visible; history persists for at least 50 steps. Deleting shows an "Undo" toast for 6 seconds instead of a confirmation dialog.
- Every gesture has a button equivalent (nudge arrows, rotate 90°, zoom).
- Objects marked `needsConfirm` in the starter layout show a small "Check me" dot until the user edits or confirms them.

### 3.3 Layers and time

- **Layer chips** (one at a time): Natural, Moisture, Rotation, Soil, Sun, Harvest, Gaps. Turning a layer on desaturates the base art so the data reads. A legend strip is always visible while a layer is on.
- Nothing is encoded by colour alone. Moisture pairs a blue ramp with a droplet gauge and a word. Rotation pairs colour-blind-safe colours with a family letter and pattern.
- Influence zones (tree canopy, root zone, hedge strip, rain shadow) are drawn faintly when a tree or an affected bed is selected, and always in the Moisture and Sun layers.
- **Season scrubber** above the tab bar: a twelve-month ruler with week snapping, frost-risk bands and a "Today" pill. Dragging redraws every bed for that date with crops at the right growth stage. Past dates show what was logged; future dates show the plan, drawn slightly lighter. A year switcher sits at its left end, and "ghost last year" prints last year's family letter faintly in each bed.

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

1. From a bed ("Plant") or from the Plan tab ("Add crop").
2. Pick a crop: search, recents, "good here now" suggestions first (rotation- and season-aware), families as filters.
3. The app proposes everything else on one summary card: variety (optional), method (for example "sow indoors, plant out"), where in the bed (the free part is highlighted; the user drags a rectangle or accepts "fill free space"), rows or block with plant count, and the dated chain: "Sow indoors 12 to 26 Mar → harden off from 8 May → plant out 22 May → harvest late Jul to Oct".
4. Optional: "Repeat sowings" (every N days, how many, automatic last date).
5. Save. Tasks appear on Today when due.

Status of a planting moves through planned → sown → (pricked out) → hardening → planted out → harvesting → cleared, and each step is one tap ("Done today", or pick a date). Each actual date re-flows the later ones.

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

The Plan tab's view switcher has Timeline, Calendar, Rotation, Gaps, Crops and Seeds, and scrolls sideways when the views do not fit. **Crops** is the catalogue (`#/crops`) with a "Seed box" filter and an "Add to seed box" action on each variety. The crop picker in "Add planting" is the same catalogue component.

**Seeds** (`#/seeds`) is the seed box. The owner's words for it: it should "help me manage what I have and what could be planted and what should be replaced" (R28). The view has one segment for each of those three questions, and each segment shows a count.

1. **In the box: what do I have?** Every packet, grouped by crop: the variety, the year on the packet, how much is left (Full, Most, Some or Empty) and its state in words: Good, Use this year, Test first or Replace. Tapping a packet opens its sheet, which gives the reason for the state and the actions Sow from this, Change amount, Edit and Remove.
2. **Sow now: what could I sow from it?** Packets with seed left, sorted by when they can be sown on this plot: "Sow now" (with "indoors" or "direct" and the closing date, "until about 20 Mar"), "In the next four weeks", "Later this year" and "Too late this year". Each row says whether the plan already uses the packet ("In plan: Bed 4, about 12 Mar") or not ("Not in the plan"), and "Plan it" opens the planting summary card (4.2) filled in from the packet. In midwinter the segment says when the first sowing opens: "Nothing to sow from your box until about 14 Feb. First: broad beans, indoors."
3. **Replace: what should I buy?** One list for the seed order, each line with its reason:
   - an empty packet: "Leek 'Musselburgh': empty";
   - seed too old for the crop: "Parsnip 'Gladiator', 2026: parsnip seed rarely keeps beyond a year. Buy fresh";
   - seed past the sow-by date on the packet, or at the end of the crop's usual seed life: "Carrot 'Nantes 2', 2024: carrot seed keeps about three years. Test a few on damp paper, or replace";
   - too little left for what the plan sows from it, when the plan gives a number: "About 60 leeks planned, packet nearly empty";
   - a crop in the plan with no packet at all: "In the plan, not in the box: French beans".

   Each line offers Bought it (adds a fresh packet dated this year in one tap), Still fine (hides the line for this season and, for old seed, records that a test passed) and Not growing it. "Copy list" puts the whole list on the clipboard as plain text, ready to paste into a seed order or a note.

Rules for the seed box:

- **Adding a packet** needs a crop and a variety (picked from the catalogue, or typed) and nothing else. The year defaults to this year and the amount to Full; both are set with steppers and chips, never typed. "Add another" keeps the sheet open, for emptying a whole box of packets into the app. The sow-by date, supplier, a seed count and notes are optional.
- **Using a packet.** In the planting flow (4.2), varieties with seed in the box are listed first, with their state. Choosing one ties the sowing to the packet. When that sowing is logged as done, one question follows: "How much is left? Most, Some, Empty". It can be skipped, and the answer can be undone.
- **Age is a judgement, not a verdict.** A state comes from the year on the packet, the sow-by date and how long that crop's seed usually keeps. The app never calls seed dead or expired: it says "test first" or "replace", says "about", and shows its reason. A packet with no year counts as good and asks for its year once.
- **Today** shows at most one seed card at a time, and only when it helps: "3 packets to replace before you order" between November and January, and "From your box: sow broad beans this week" when a window opens for a packet that the plan does not use.
- Left out on purpose: prices, suppliers' catalogues, barcode scanning and ordering.

### 4.9 Watching growth, forecasting harvest and adjusting the plan

The evidence and the per-crop numbers are in [`research/10-growth-stages-and-harvest-prediction.md`](research/10-growth-stages-and-harvest-prediction.md). The idea in one line: **the forecast counts from the latest thing the grower has seen**, so it gets firmer as the season goes on, and the final call is a ten-second readiness test, not a date.

**Observing.** Every planting (and every fruit tree and bush) has an "Observe" action, on its row in the bed sheet and under "Log". It opens one screen of large chips, with the most likely one for that crop and week first:

- **Milestones for the crop, in order, reached ones ticked.** Broad beans: Up, First flowers, Pods forming, Pods filling. Sweetcorn: Up, Tassels, Silks showing. Onions: Bulbing, Tops falling. Potatoes: Up, Flowers open, Tops dying back. Apple: Bud burst, Full blossom, Fruit set, Colouring. One tap logs it today; the date can be changed.
- **How much of the crop**, only where it matters: tops fallen (some, about half, most), seedlings up (patchy, most).
- **"How is it doing?"** Behind, On track, Ahead.
- **"How tall?"** Offered only for crops where height says something (peas, beans, broad beans, sweetcorn, tomatoes, Brussels sprouts): Ankle, Knee, Waist, Chest, Top of the canes, or a stepper in 10 cm steps beside a 1 m cane for scale. Never asked for roots, leaves, onions or squash.
- Optional photo and note. Photos sit on the planting's timeline so that next year can be compared with this one.

The app also asks at the right moment, as a Today job: "Are the broad beans flowering yet?" with **Yes**, **Not yet** and **Skip**. "Not yet" is recorded and moves the forecast, so the answer is never wasted. Limits: one prompt per planting per week, two prompts a day at most, only inside the window when the milestone is expected, and never a leaf count or a growth-stage code.

**Sowings that have not come up.** Each direct sowing gets an expected emergence date from the crop and the soil temperature. If it has passed with no "Up", Today asks "Any sign of the carrots in Bed 7?" with Up, Patchy, Nothing yet. After about one and a half times the expected wait it offers "Re-sow?" and says whether a re-sow is still worth it ("still worth re-sowing until about 5 Jul").

**Forecast.** Each planting row shows its forecast in words, never as a single date:

> **Picking from about 14 to 24 Jun, most likely the week of 17 Jun.** Rough estimate.
> Counted from first flowers on 6 May; pods usually follow 5 to 7 weeks later. A cool April put it about 8 days behind plan.
> *Tell me when the pods start to fill and I can narrow this to about a week.*

- Three confidence words set by the width of the window, shown with a bar of matching length: **Firm** (10 days or less), **Rough** (up to three weeks), **Early guess** (wider).
- Crops driven by warmth (sweetcorn, beans, tomatoes, courgettes, peas) are counted in warmth since the milestone, so a cold spell visibly moves them. Crops driven by day length or by winter (onions, garlic, overwintered beans and brassicas, fruit) are counted on the calendar and say so.
- After a season or two the forecast uses the plot's own record: "On your plot peas have run about a week slower than the book."
- On the timeline the planned harvest bar is an outline and the forecast is solid, so drift is visible at a glance.

**The readiness test.** When the window opens the date gives way to a test: "Check the sweetcorn: press a thumbnail into a kernel. Milky juice means ready." with **Not yet**, **Nearly** and **Ready**. Ready starts the harvest. Crops that spoil fast once ready (sweetcorn, calabrese, cauliflower, hearting lettuce, garlic, fennel) say so: "Pick within about 5 days."

**While it crops.** Pick-over crops remind at their own rhythm only while they are cropping ("Runner beans: pick every 2 to 3 days, or they stop flowering"). The end of cropping is forecast from the crop's usual run, cut short by first frost, blight or bolting, and stretched while pickings are still being logged ("Still cropping: extended a week"). After about ten quiet days it asks "Finished?". "That was the last of it" on a harvest log closes the planting and frees the bed.

**Late or early, and why.** When a milestone has not appeared by its cautious date, or arrives well off the likely date, the app says so once and names the most likely cause from what it already knows, in this order: temperature ("the last three weeks ran 2 °C cool"), water (the bed was dry at a critical stage), light (the bed is shaded by the apple tree), a check at planting out (plants were held too long in pots), day length (the date will not move), then logged pests and disease.

**Adjusting.** When a forecast moves a bed's free date by more than about a week and something depends on it, one card appears on Today and on the bed sheet:

> **Broad beans in Bed 4 are running about 10 days late.**
> The leeks were due to follow on 1 Jul. Leeks are happy to wait: **pot them on and plant on 11 Jul**.
> [Accept] [Other options] [Dismiss]

The proposal depends on how long the follow-on can wait and its latest worthwhile planting date:

1. It can wait: hold it, with a "pot on" job ("Kale can wait about two weeks in a bigger pot").
2. It cannot wait (courgettes, squash, sweetcorn, cauliflower and fennel dislike holding), or the latest date would be missed: "Other options" ranks what an experienced grower would do, each with its consequence: plant between the rows now (leeks or brassicas between early potatoes as they are dug); clear part of the bed and plant there; use another bed that is free; switch to a crop that still fits ("too late for calabrese; kale, chard or lettuce still fit"); or sow a green manure.
3. The first crop is early: bring the follow-on forward, or fit a 4 to 6 week catch crop (radish, salad leaves, turnips).
4. A crop has failed or bolted: clear it and offer what fits now.

Later sowings in a succession are nudged the same way so that pickings stay evenly spaced. Accepting changes the plan and can be undone. A dismissed proposal does not come back unless the forecast moves by another week. **The app never changes the plan by itself.**

**Fruit and perennials.** A tree or bush gets a yearly diary of up to seven taps (bud burst, full blossom, fruit set, June drop over, colouring, first pick, last pick). Blossom date forecasts picking for apples, plums and strawberries, and a blossom frost warning appears only for plants logged as in bloom or inside their usual bloom window. Young plants follow establishment rules ("No rhubarb pulled in year one"; "Asparagus: cut for six weeks this year").

**Short-season guard rails** for tender crops, worked out from the first autumn frost: "Stop the outdoor tomatoes at four trusses", "A squash that sets after about 10 Aug will not ripen", "Sweetcorn needs silks by about 20 Aug".

### 4.10 Draft my plan: a starter plan for the whole plot

The owner asked for "some form of automatic planting suggestion if I give you a list of what I'm interested in growing": "easily tweakable, but a starter for ten based on previous crops and manure and stuff as well" (R29). The result is a proposal and never a decision: nothing becomes a planting until the owner accepts it.

**Where it starts.** "Draft my plan" is a button at the top of the Plan tab's Timeline whenever the coming season has free beds, an entry in the Plan tab's Add menu at any time, and the last step of first run (4.5). From October it offers next year as well as this one.

**Step 1: what do you want to grow?** One screen, and no typing is needed.

- Crops are chips to tap, in three groups: "From your seed box" (with "Add all"), "You grew last year" and "Popular on allotments". Search finds anything else in the catalogue.
- Each chosen crop takes a rough amount in one tap: A little, Some or A lot. The row then says what that means for this crop on this plot: "Some: about half a bed, 10 plants". Crops with a natural unit use it (courgettes: 1, 2 or 4 plants).
- Two optional switches per crop: "Keep it coming" (succession sowings, offered only for crops that suit them) and a star for "must have", which is placed first when space is short.
- A running line compares what is asked for with what there is: "About 31 m² wanted, 32 m² free across 9 beds". When the list is too long it reads "About 6 m² more than you have". Asking for too much is allowed, because the draft says what did not fit and why.
- The list is kept for the season, so the owner can come back to it, and next year's list starts from this year's.

**Step 2: the draft.** "Draft" answers at once, because it is worked out on the phone.

- The map shows the proposal with the season scrubber at midsummer. Proposed crops are drawn in their beds so that they are clearly proposals (their look is defined with the visual design in section 5), and what is already there (overwintering crops, perennials) is drawn as normal. Spring, Summer and Autumn chips move the scrubber, so that follow-on crops can be seen.
- Under the map come a summary line ("18 of 20 crops placed. 2 did not fit.") and one card per bed in map order. A card says what goes there and when ("Bed 4: early potatoes, Mar to Jul, then leeks, Jul to Feb") and shows its two strongest reasons as chips ("Manured in November", "No potatoes here for 3 years"). Cautions are worded and marked as cautions: "Thirsty crop near the apple tree: expect to water more".
- Tapping a card, or a bed on the map, opens the placement sheet: every reason as a sentence, then the actions in the table below.
- "Did not fit" lists the crops left over, each with the reason and one-tap ways out: "Halve the potatoes", "Follow the broad beans in July", "Grow in pots at home", "Leave it out".
- Where the app knows too little, the draft says so and offers the fix: "No record of what grew in Beds 2, 3 and 5 before 2026, so rotation is not checked there. Add last year's crops (about a minute)."

**Tweaking.** Every change redraws the draft at once and can be undone. Anything the owner moves or resizes stays where they put it.

| Action | What it does |
|---|---|
| Move | Lists the other beds ranked for this crop, each with its consequence ("Bed 7: fine, but brassicas were here 2 years ago", "Bed 2: swaps with the onions"). Tapping one moves the crop. Dragging the crop to another bed on the map does the same. |
| More or less | Steps the amount. Neighbours in the bed make room, or the crop moves to the next best bed that fits. |
| Earlier or later | Shifts the dates within the crop's window and shows the knock-on for whatever follows in that bed. |
| Remove | Takes the crop out of the draft. It stays on the list, marked "left out". |
| Lock | Keeps a placement that the app chose exactly as it is. |
| Redraft | Works everything else out again around what is locked or moved. |
| Try another | Shows a different arrangement that scores nearly as well, keeping what is locked or moved. "Back to the first" returns. |

**Accepting.** "Use this plan" turns the draft into planned plantings with their dates and jobs, in one step that a single Undo reverses. "Use for some beds" accepts only the beds that are ticked. Accepted plantings are ordinary plantings: they can be edited, moved and deleted like any other. The list stays, so the draft can be reopened later to fill what is left.

**What it weighs.** Reasons are shown in this order:

1. The season: whether the crop can be sown or planted on this plot in a window when the ground is free, from the frost dates.
2. What grew there before: the family, the years since, and soil-borne problems that were logged.
3. The bed's condition, from the ledger: hungry crops on manured or composted ground, roots away from fresh manure, brassicas after lime.
4. Water: thirsty crops away from tree and hedge roots, and nearer the tap or butt where there is a choice.
5. Sun and shelter: shade from the trees and the hedge, tall crops where they will not shade their neighbours, low crops in exposed beds.
6. Keeping a family together, so that next year's rotation stays simple and one net or mesh covers the lot.
7. Crops that follow each other well in the same bed.
8. Seed that is already in the box.

Every placement carries its reasons. A caution is always shown, never hidden behind a good score.

**Limits, said plainly in the app.** It is a starter. It places crops in whole, half, third or quarter beds, it does not interplant, and it leaves perennials and anything already planted where they are.

## 5. Visual design: "Living Plot"

A soft, top-down, hand-painted miniature of the plot. Flat shapes, subtle grain, soft shadows from a single sun direction. The interface chrome is quiet (parchment, ink, one green) so the map carries the colour.

### 5.1 Tokens

Colours (light theme; contrast ratios against parchment are in the research doc).

| Token | Hex | Use |
|---|---|---|
| `--parchment` | `#F6F1E7` | App background |
| `--surface` | `#FFFDF8` | Cards and sheets |
| `--ink` | `#1F2A22` | Text |
| `--ink-muted` | `#5A6B5E` | Secondary text |
| `--leaf` | `#2F6B3C` | Primary actions, "done" |
| `--leaf-soft` | `#DDEBD9` | Selected chips, tints |
| `--water` | `#1F6FA8` | Water state, watering actions |
| `--water-deep` | `#0B3C5D` | Water text |
| `--amber` | `#9A4B00` | Warnings ("water soon", frost watch) |
| `--alert` | `#B3261E` | Problems, "water today", frost tonight |
| `--line` | `#E3DCCB` | Hairlines |

Map-only fills, as tokens `--map-<name>`: `soil` `#6B4A33`, `soil-wet` `#4A3223`, `soil-dry` `#A07D5E`, `soil-manured` `#553726`, `grass` `#9DBF7A`, `grass-shade` `#86AC66`, `woodchip` `#C9A46B`, `timber` `#8A6A45`, `hedge` `#3E6B3A`, `canopy` `#5E9A55` at 70% opacity. Moisture ramp `--moist-wet` `#0B3C5D`, `--moist-fine` `#3F86BB`, `--moist-soon` `#D08A2E`, `--moist-today` `#B3261E`. Dark-theme values use the same token names.

Dark theme: night `#121A15`, surface `#1B2620`, text `#E8EFE6`, leaf `#7FCB8B`, water `#6DB7E8`, amber `#F0B354`, alert `#FF8A80`. A separate "Bright sun" theme uses pure white, near-black text and heavier strokes.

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

Type: **Fraunces** (headings, large numerals) and **Figtree** (interface text, tabular numerals), both open-licence and self-hosted. Body text is 16 px minimum, labels 13 px minimum.

Shape and motion: 16 px card radius, 12 px control radius, 4 px spacing grid. Interface transitions 150 to 250 ms ease-out, growth morphs 400 ms. Everything respects `prefers-reduced-motion` and an in-app "Calm" switch.

Icons: Lucide for the interface. Plants and map objects are our own procedural art (§5.2).

### 5.2 Map art

- **Beds**: rounded soil shapes. Raised beds have a timber edge. Soil tone carries moisture (darker when wet, paler with fine cracks when dry) and texture carries condition (manured is darker with flecks, mulched has straw dashes, covered has a fabric weave, weedy has scattered tufts). A droplet badge repeats the moisture state so tone is never the only signal.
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
| Trees | Translucent seasonal canopy (bare, blossom, leaf, fruit, autumn) with trunk dot and a dashed root-zone ring |
| Green manure | Even fine stipple across the area |

- **Ground**: grass with tuft marks, woodchip paths with flecks, slabs with joints. Textures are small pre-rendered tiles scaled in world units. There is a "textures off" setting.
- **Structures**: roofs seen from above with a ridge line and shadow; water butts as lidded circles with a level arc; compost bays as slatted squares.
- **Ambience** (Release 2): time-of-day tint, drifting cloud shadows, rain streaks, frost sparkle, lit shed window at night, seasonal trees. Limited to one lightweight layer and paused when the tab is hidden.

### 5.3 Components

Buttons (primary, secondary, quiet, destructive), chips (filter, choice, status), cards, list rows (56 px on Today), bottom sheet, dialog, toast with undo, stepper, segmented control, date picker (native), search field, tabs, legend strip, timeline bar, droplet gauge, state badge, empty state. Each component lives in `src/ui/` with its states documented in a single gallery route (`#/dev/gallery`) used for visual checks.

### 5.4 Words

Plain UK English. Sentence case. Verbs on buttons ("Water all", "Plant", "Log harvest"). States as words people use: Wet, Fine, Water soon, Water today. Dates as "Thu 14 May" and ranges as "late Jul to Oct". Say "about" for estimates. Empty states do a job: "Nothing to do today. Next: sow broad beans in 9 days."

## 6. Accessibility and outdoor use

- WCAG 2.2 AA as the floor. Text contrast at least 4.5:1, 7:1 in the Bright sun theme.
- Targets at least 48 px; 56 px rows on Today; at least 12 px between adjacent targets.
- Every drag and multi-finger gesture has a single-tap alternative.
- Each bed on the map is focusable with a spoken label ("Bed 4, onions, water soon"), and every map view has an equivalent list ("Beds by dryness").
- Optional "Keep screen on" switch using the Wake Lock API.
- Safe-area insets respected; no reliance on hover; no pull-to-refresh on the map.

## 7. What "amazing" is judged by

A reviewer checking a UI package should ask:

1. Does it look right at 390 px wide, in light and dark themes, with real data and with none?
2. Can the main action be reached with a thumb and done in two taps?
3. Is every number explained, and every state shown by more than colour?
4. Does it match the tokens and components here, with no one-off colours or font sizes?
5. Does it still feel fast with 60 beds and 400 plants?
