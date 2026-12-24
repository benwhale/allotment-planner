# 04. Build plan

How the work is cut so that independent threads can build in parallel, review each other and merge without the owner. Read [`01-product-scope.md`](01-product-scope.md), [`02-design.md`](02-design.md) and [`03-architecture.md`](03-architecture.md) first; [`../CLAUDE.md`](../CLAUDE.md) holds the working rules.

## 1. Order of work

```
Wave 0   F0 Foundations (three PRs: scaffold, contract, shell and kit)
         K1 Kit in print (after F0's shell and kit, alongside wave 1)

Wave 1   (parallel; start when F0's contract PR has merged)
         M1 Map core      A1 Plant art      C1 Crop data     D2 Weather + frost
         D3 Water engine  D4 Schedule + spacing engine       D5 Rotation + condition engine
         H1 Self-host the static build

Wave 2   (parallel; each lists what it needs)
         P1 Plot tab + Living Plot finish    P2 Map editor      U1 Plantings
         U3 Bed sheet: water + condition     U4 Today           U5 Plan tab

Wave 3   (parallel)
         D6 Problem alerts    D7 Suggestions engine    U2 Layers + season scrubber
         U6 Suggestions + gaps UI    U7 Journal + problems UI
         U8 Structures + water butts    X1 Onboarding + install coach

Wave 4   X2 Ambience + polish    X3 Accessibility + performance + end-to-end pass    S1 Sync server (Release 3)
```

- Release 1 ("usable at Christmas") is waves 0 to 2. Release 2 is waves 3 and 4 without S1. This matches 01 §4.
- Pure-domain and data packages (A1, C1, D2 to D5, H1) may start as soon as F0's second PR (the contract) has merged. Packages with UI wait for F0's third PR (shell and kit).
- A wave 2 package may start as soon as the specific packages it depends on have merged; it does not wait for the whole wave.
- Domain engines (D packages) are pure TypeScript with tests and no UI, so they can run at full speed in parallel from the moment F0 merges.

## 2. How threads work

### 2.1 Every package

1. Branch from the latest `main`. Keep PRs small: a package may land as several PRs (the lists below suggest cuts). Rebase on `main` before asking for review.
2. Stay inside the package's folders. A change to the shared contract (`src/domain/types.ts`, `src/db/schema.ts`, `src/ui/tokens.css`, `package.json`) goes in its own small PR first, with a migration and migration test if the schema changed.
3. `npm run check` (Biome, `tsc`, Vitest) and `npm run e2e` must pass locally and in CI. **Run them before every push, the browser tests on both phone projects:** each red run sends the owner an email. Most red runs so far were iPhone tests that nobody could run before pushing. Cloud sandboxes come without the iPhone's browser, and `scripts/get-webkit.sh` gets it in under a minute.
4. The PR description states: which requirement ids (R1 to R24) it delivers, the acceptance criteria below with each ticked or explained, screenshots at 390 px wide in the light, dark and Bright sun themes for anything visible, and the preview link.
5. Leave things better: if something in these docs turned out wrong, fix the doc in the same PR.

### 2.2 Independent review and merge

The owner asked for independent agents to review and merge autonomously.

1. The author never reviews or merges their own PR. A **separate reviewer agent with fresh context** (it gets the PR diff, these docs and the acceptance criteria, not the author's reasoning) reviews each PR.
2. The reviewer checks, in order: CI is green; the acceptance criteria are met by evidence (tests, screenshots, trying the preview build in a phone-sized browser), not by the author's say-so; correctness bugs; the rules in `CLAUDE.md`; the questions in 02 §7 for anything visible, with its note on the kit; no personal data (site name, coordinates) committed.
3. **Mechanics.** All threads act through the owner's one GitHub identity, so GitHub's own "approve" cannot be used and `main` must not require approving reviews. Instead:
   - When a PR is ready, the authoring thread starts a fresh reviewer agent and gives it only the PR number, the repository and this section. It does not pass its own summary or reasoning. (The coordinator may run a standing review thread instead; the rule is only that the reviewer is not the author and starts without the author's context.)
   - The reviewer records its verdict as a PR comment whose first line is `Independent review: APPROVED at <head sha>` or `Independent review: CHANGES REQUESTED at <head sha>`, followed by findings.
   - After an approval for the current head sha and a green `ci` check, either party merges with `gh api -X PUT repos/{owner}/{repo}/pulls/{n}/merge -f merge_method=squash -f sha=<head sha>`. A new commit invalidates the approval.
   - Contract PRs (types, schema, migrations, tokens, dependencies) are merged one at a time; the author rebases and re-runs CI immediately before merging so migration numbers never collide.
3a. Findings go to the author as PR review comments. The author fixes or answers each. The reviewer re-checks only what changed.
4. When the reviewer approves and CI is green, the PR is squash-merged. Whoever merges looks at the annotations of the `e2e` job first: a test that is newly listed as flaky there is a finding, and the PR waits until its cause is known. Never merge with failing or skipped checks, and never disable a test to get green.
4a. CI gives a browser test that fails one more try. If it then passes, the run is green and its summary lists the test as flaky. The author finds out why, from the trace in the run's `playwright` artifact, and fixes it in that PR or the next one.
5. If author and reviewer disagree after two rounds, the reviewer's reading of these docs wins for correctness and rules; for taste, the design doc wins; if the docs are silent, pick the option that is easier to change later and note it in the PR.
6. Anything that cannot be undone or that changes the product's goal (deleting user data on migration, adding a hosted service or account, publishing anything personal) is not merged autonomously; it is raised with the owner.

### 2.3 Definition of done for a package

- Acceptance criteria met and demonstrated.
- Unit tests for all domain logic; one Playwright path per user-facing flow, on both phone projects.
- Works offline after first load. Works at 390 px wide, one-handed. Light, dark and Bright sun themes.
- Empty, loading and error states exist and say something useful.
- No new lint or type errors; no `any` without a comment explaining why.

## 3. Packages

Each entry gives the goal, the folders it owns, what it needs, suggested PR cuts, and acceptance criteria.

---

### F0. Foundations (one thread, first, nothing else starts until it merges)

**Goal:** a deployed, installable, empty-but-real app and every shared contract, so that all later work is additive.

**Owns:** everything at the root, `src/app/`, `src/ui/`, `src/db/`, `src/domain/types.ts`, `src/domain/geometry/`, `src/data/tables/` (soil and tree defaults), `src/features/settings/`, `.github/`.

**PR cuts**
1. Scaffold: Vite, React, TypeScript, router with hash routes, Tailwind with `tokens.css` from 02 §5.1, fonts self-hosted, Biome, Vitest, Playwright (iPhone and Pixel projects, served under a sub-path), `ci.yml`, `deploy.yml`, `preview.yml`, PWA manifest and icons, `.nojekyll`. Replace the placeholder site with the app, keeping `design/concept.html` reachable.
2. Contract: `domain/types.ts` exactly as 03 §4; Dexie schema and `repo.ts` (stamps `SyncMeta`, tombstones, `transaction(label, fn)` with `editHistory` for undo, `useLiveQuery` helpers); export and import with Zod validation; `seed.ts` that loads the layout from `docs/starter-plot.json` on first run using the defaulting rules in 03 §4.6 (plantings are added by C1); `domain/geometry` with tests; default tables (soil, tree defaults) from research 03.
3. Shell and kit: four tabs and settings route with placeholder screens; every extension point in 03 §3 rule 3 defined in `src/app/extensions.ts` with one working example of each; the sheet container (three heights) that collects `sheetSections` and `sheetActions`; "Update available" toast; demo mode on raw.githack; no service worker in preview builds; UI kit (button, chip, card, list row, bottom sheet with three heights, dialog, toast with undo, stepper, segmented control, state badge, droplet gauge, empty state) and the `#/dev/gallery` route; light, dark and bright-sun themes; safe-area handling; Settings with location by place-name search (Open-Meteo geocoding; do not promise postcodes), device location or typed coordinates, units, theme, export, import, storage persistence status, About with data attributions.

**Acceptance**
- `main` deploys automatically and the deploy keeps `pr-preview/`; `curl` of the raw.githack address returns the app's HTML and its relative assets resolve; a PR gets a preview folder on `gh-pages` with an isolated database and no service worker, and its comment gives both addresses. (The github.io address depends on the owner's Pages setting and is not a merge gate.)
- A Playwright test builds with the preview flag and asserts no service worker registers; another asserts the production worker's navigation fallback excludes `/pr-preview/`.
- A CI step fails the build if a denylist of personal terms (held in the repository secret `PRIVACY_DENYLIST`, skipped when the secret is absent) or coordinate-like literals outside test fixtures appear in the tree.
- First run seeds the starter plot; export then import on a fresh profile restores it exactly.
- The gallery shows every component in all three themes; a Playwright screenshot of it is attached.
- A stub feature can add a route, a Today card and a bed-sheet section without touching files outside its folder.
- `CLAUDE.md` commands all work.

### K1. Kit in print (as soon as this design has merged; one thread, the one that owns the look)

**Goal:** the kit draws the look in 02 §5, so that a screen built from it has the look without its author choosing it. Delivers R19 and R20 for everything that is not the map.

**Owns:** how `src/ui/` and `src/app/TabBar.tsx` are drawn. **Needs:** F0 PR 3 and the design in 02 §5, both merged. Component names and props stay as F0 made them, so that no screen has to change to take the new look. A prop or a component is added only where the vocabulary needs one.

**Scope, first PR:** each component redrawn as its entry in 02 §5.3. `Button` and `IconButton` as blocks, with `tall` on `Button` for the row of main actions. `SegmentedControl` as the choice strip. `Chip` as a small block that is its own switch, and `Tag` as a label. `Stamp`, new, with `StateBadge` and `DropletGauge` as the water stamp. `Card`, `List` and `ListRow` as a ruled section of rows. `TickBox`, new, and `SwitchRow` as a tick box. `Section`, `BottomSheet`, `Dialog`, `Toaster`, the fields, `EmptyState`, `Loading` and the tab bar as 02 §5.3 describes them. The app's own icons (water, plant, log, condition, the four tabs, frost) in `src/ui/icons`, with the drop that empties as plain numbers and a path in `src/ui/icons/drop.ts`, so that the map can draw the same drop on its plates. The line of every icon, ours and Lucide's, set once in `main.tsx`.

**Scope, second PR:** what the shell still draws for itself moves onto the kit: the row of main actions and the "check me" notice in the sheet, the long-press menu, the demo line and the error box. `Notice`, the month strip and the balance bars join the kit when the first screen needs them. Then `--parchment` and the four soft tints leave `tokens.css` in a contract PR of their own, and the look test also fails on a soft tint in a screen. On the map, names move from haloed text to plates with the state square (02 §5.2): that work belongs to P1.

**Acceptance**
- The gallery at 390 px in the light, dark and Bright sun themes, attached as screenshots and checked by the reviewer against 02 §5.5 line by line.
- A greyscale screenshot of the gallery in which every stamp can be told from every block, and every chosen item from the ones not chosen.
- No component in `src/ui/` uses `rounded-full` for anything that is not round, a soft tint as the only sign of a state, or a shadow other than the hard rule along the top of a sheet.
- A test over `src/features/` and `src/app/` that fails on emoji, raw colour values, capital-letter and letter-spacing utilities, and `rounded-full`: `src/test/look.test.ts`.
- Every screen already on `main` passes its Playwright tests unchanged, with its screenshots attached before and after.

**Until the second PR merges**, a tinted box or a grey-outlined button that comes from the shell in `src/app/` is K1's to fix, and is not a finding against a screen. A pill, card, tint, shadow, grey text or emoji that a screen makes for itself is.

---

### M1. Map core (wave 1, on the critical path: give it its own thread)

**Goal:** the shared map everything else draws on. Delivers R1 (view).

**Owns:** `src/map/`. **Needs:** F0 PR 2 to start, F0 PR 3 to merge.

**Scope:** 03 §6. `<PlotMap>`, the map store, the camera as a pure pointer-event reducer (pan, pinch, double-tap, wheel, buttons, fit), `buildScene` for ground, areas, beds, trees, structures and plantings (flat colours are enough here), labels with collision rules, selection and hit-testing, the `mapSources`, `mapLayers` and `mapTools` plumbing with one trivial example of each, focusable beds with spoken labels, and the stress scene (60 beds, 400 glyphs) at `#/dev/stress`.

**Acceptance**
- The starter plot renders to scale. Tapping a bed selects it and reports the selection through the store.
- The gesture reducer is unit-tested with synthetic pointer sequences (pan, pinch about a midpoint, double-tap).
- A Playwright trace of a scripted pan across the stress scene under 4× CPU throttling keeps 95% of frames under 32 ms; the numbers are in the PR. (A real-phone check by the owner is a follow-up, not a gate.)
- A feature outside `src/map/` can add a layer and a tool without editing `src/map/`.

---

### P1. Plot tab and Living Plot finish

**Goal:** the plot drawn beautifully. Delivers R19, part of R6.

**Owns:** `src/features/plot/` (the Plot tab screen, layer chips, zoom buttons, the "list of beds" alternative) and the scene styling in `src/map/` in agreement with M1's owner. **Needs:** M1, A1.

**Scope:** textures, timber edges, shadows, tree canopies by season, hedge, moisture tone and the state square on each bed's plate (fed by a stub until D3 lands), level of detail, influence-zone drawing, opening the sheet on selection and keeping the selection visible above it. What waits for the second pull request of A1 (printed soil marks, hedge marks, structures and trees by season) goes into the map in a small pull request once that has landed.

**From the print design (02 §5.2).** The map core drew names as haloed text, a solid selection line, flat crop swatches, and a pale wash over the plot under a layer. P1 brings each to §5.2: names at `text-label` on plates with the state square, fitted by the rule there; the selection as a dashed string line with pegs; drills below the glyph threshold; layers that leave crops out with nothing faded; and the north point and scale bar on plates.

**Acceptance**
- A screenshot of the starter plot at 390 px wide is attached beside `design/concept.html`; it has the same elements (printed soil marks, timber edges with their key line, flat shadows, see-through canopies with trunk dots, hedge marks, glyphs at true spacing and drills below that, names on plates with state squares, a north point and a scale bar). It is attached in the three themes and once in greyscale, in which every bed's state can still be told.
- The M1 frame-time test still passes with textures and glyphs on.
- A test asserts no label's box intersects another bed.

---

### A1. Plant and object art

**Goal:** the glyph grammar and textures of 02 §5.2 as a reusable library. Delivers R19.

**Owns:** `src/art/`. **Needs:** F0.

**Scope:** one module per `GlyphKey` (03 §4.7) exporting a pure `draw(stage 0..4, sizeCm, seed, accent, weight?)` that returns the drawing as data (a short list of painted paths), which `src/art` turns into a `<symbol>`, an icon, markup or an image (`src/art/README.md`); texture tiles for soil (plain, wet, dry, manured, mulched, covered, weedy), grass, woodchip, gravel, paving; structure drawings (shed, greenhouse, polytunnel, cold frame, compost bay, water butt with level, fruit cage, stump, tap); tree canopies in five seasonal states; a gallery page `#/dev/art` showing every glyph at every stage.

**Acceptance**
- Every `GlyphKey` used by the crop data has a glyph with five distinct stages that reads at 16 px and at 120 px.
- Same seed gives the same drawing. No SVG filters. Each symbol is small (budget: under 40 path commands at map sizes).
- The art gallery screenshot is attached. Every glyph uses only the shared palette and stroke widths exported from `src/art/style.ts` (asserted by a test).

---

### C1. Crop, variety and problem data

**Goal:** a trustworthy UK dataset and a browsable catalogue. Delivers R10, R11, R12 (catalogue), R16, R17 (data).

**Owns:** `src/data/crops/`, `src/data/problems/`, `src/features/crops/`. **Needs:** F0.

**PR cuts**
1. The 15 worked crops from research 02 §10.3 plus rhubarb, apple and plum, the schema test, and the calendar snapshot test (each crop resolved for a sample safe-last-frost date, printed as a table).
2. The remaining crops from the 103-crop list in research 02 §10.2, in batches by family, each with at least two or three well-known UK varieties where they differ meaningfully (earliness, type, resistance). Include the owner's current ones: parsnip 'Gladiator', leek 'Musselburgh', purple sprouting broccoli 'Claret'.
3. Problems (about 30: the pests, diseases and disorders in research 02 §6) and the catalogue UI: search, family filter, crop page with calendar bar, spacing, water and feed needs, problems, varieties, sources; custom crop and custom variety forms; seed box.

**Rules:** our own wording and numbers checked against at least one named source per crop, with the URL in `sources`. Anything from general knowledge only is `quality: 'unreviewed'` and shows a small "unreviewed" mark in the app. Use web research; do not copy text.

**Acceptance**
- All crops validate. Tests assert for every crop: stages are in order, no harvest before sowing, no tender or half-hardy crop planted out before the safe frost date, fixed-date crops (garlic, overwintering onions) ignore frost shifts, every perennial has harvest windows. The snapshot calendar is attached for human reading.
- The first PR includes the seven crops the starter plot needs and adds the starter plantings (03 §4.6).
- Catalogue search finds crops by alias ("courgette" and "zucchini", "swede" and "rutabaga").
- A custom crop behaves like a built-in one everywhere.

---

### D2. Weather and frost

**Goal:** local weather, cached offline, and computed frost dates. Delivers R4, R18, part of R17.

**Owns:** `src/services/weather/`, `src/domain/frost/`, `src/domain/weather/`, and `src/features/weather/` with the weather and frost section of Settings, plugged in as an extension. **Needs:** F0.

**Scope:** 03 §5.2 in full. The live forecast and archive requests are verified, and their URLs are in `src/services/weather/open-meteo.ts`. Tests run against recorded fixtures, never the live API. Rain-gauge entry writes `RainReading`. Settings shows the frost dates with their range, the microclimate nudge and manual override. A small hook `useWeather()` exposes days, status and "updated N hours ago".

**Acceptance**
- With a location set, 92 past days and 16 forecast days are stored; with the network off the app still works from cache and says how old the data is.
- 429 and network errors back off and never lose the cache.
- Frost statistics from a 30-year fixture reproduce the method in research 03 §4; the UI shows median and safe dates and accepts an override.
- Only rounded coordinates leave the device, and only to Open-Meteo.

---

### D3. Water engine

**Goal:** per-bed water state with tree, hedge and structure influences. Delivers R3, R6, engine for R5 and R14 (butts).

**Owns:** `src/domain/water/` (including butt level and `buttAdvice`), `src/domain/influences/`, `src/data/tables/kc-fallback.ts`. **Needs:** F0.

**Scope:** 03 §5.3, §5.4 and §5.9, implementing research 03 §2 and §3 with its default tables. Pure functions with structured `reasons`. Includes the forecast projection, `daysUntilWater`, litres and cans needed, hold-off advice, surface bucket for new sowings, soil-check resets, covered beds, mulch, butt level.

**Acceptance**
- Unit tests cover: a dry fortnight, a wet week, a soak, a light watering, a covered bed, a mulched bed, a bed under the apple canopy versus one 6 m away (the worked example in research 03 §3.2 reproduces within 10%), crop change mid-season without a state jump, and a soil check override.
- A scenario test runs the starter plot through a recorded summer and prints a readable table of states per bed per week.
- No function reads the clock or the database.

---

### D4. Schedule and spacing engine

**Goal:** dates, task chains, succession and true plant positions. Delivers engines for R7 to R10, R16, R17.

**Owns:** `src/domain/schedule/` (including `tasksForPlanting`, `statusOf` and yearly care tasks for perennials and trees), `src/domain/spacing/`. **Needs:** F0 (works against the first five crops from C1 as fixtures; do not wait for the full dataset).

**Acceptance**
- Tomato sown indoors resolves to sow, prick out, harden off and plant out in the right order with hardening off starting 10 to 14 days before planting out, all after the safe frost date where they should be.
- Logging a late actual sowing moves later windows; an early harvest closes the planting.
- Succession for lettuce at a 14-day interval stops at the last viable sowing date; follow-on back-scheduling works for "leeks after first early potatoes".
- Soil-temperature and frost gates produce "wait" tasks with reasons.
- `fitPlants` gives correct counts for rows and blocks in rectangles, rotated rectangles and polygons, and `bedOccupancy` reports free space in a partly planted bed.

---

### D5. Rotation and condition engine

**Goal:** rotation checks and bed-condition rules. Delivers engines for R2 and R15.

**Owns:** `src/domain/rotation/`, `src/domain/condition/`, and `src/domain/reasons/` (the shared wording of reasons and dates, which lands first in its own PR so that U3, U4 and U6 can use it). **Needs:** F0.

**Acceptance**
- History by bed and year from plantings, with multi-crop years handled.
- Checks return level and reasons for: brassicas after brassicas, potatoes within three years, alliums in a bed with logged white rot, carrots on fresh manure, lime within three months of manure, brassicas wanting lime, perennials exempt, green-manure mustard counted as a brassica.
- A 3-year and a 4-year template can be assigned across the nine starter beds and produce next year's suggestion per bed.
- Badges derive correctly from a ledger ("Manured Nov '26", "Covered").

---

### P2. Map editor

**Goal:** thumb-friendly layout editing. Delivers R1 (edit), R14 (placing structures), R6 (placing trees).

**Owns:** `src/features/plot-edit/` (a `mapTools` item plus `sheetSections` for geometry). **Needs:** M1.

**Scope:** 02 §3.2 and §3.4 in full: modes, select-then-drag, handles, snapping with guides, numeric entry, add palette for beds, areas, trees, hedges and all structure kinds, polygon and L-shape editing, duplicate, repeat as grid, lock, delete with undo toast, persistent undo and redo, "needs confirm" dots, plot size and north bearing.

**Acceptance**
- A Playwright script at phone size corrects the starter layout: moves and resizes a bed to exact centimetres, turns a hedge block into another kind, moves the stump, resizes a tree canopy, adds a shed and a water butt.
- Moving, rotating and resizing a bed carries its plantings (regions are bed-local).
- Nothing moves in View mode. Every drag has a button alternative.
- Undo restores any edit, including delete, across a page reload.
- Playwright covers add, move, resize by numeric entry, delete and undo on both phone projects.

---

### U1. Plantings

**Goal:** add and manage what grows where. Delivers R7, R8, R9, R11, R16, R17 in the UI.

**Owns:** `src/features/plantings/` (the "Growing now and next" sheet section, the "Plant" sheet action, a `mapTools` item for drawing a region, a `mapSources` item that says what grows where). **Needs:** D4, C1 (first PR), M1.

**Scope:** 02 §4.2: crop picker, summary card with editable variety, method, region (drag a rectangle inside the bed, or fill free space), rows or block, count, dated chain; repeat sowings; status stepping with "done today"; move, resize, split and clear a planting; plantings drawn on the map at true spacing with growth stage by date; unplaced plantings (pots at home); rotation and condition warnings shown at the moment of choice (from D5 when merged).

**Acceptance**
- Adding "leek, Musselburgh" to a bed takes at most four taps with defaults and shows the right number of plants.
- A succession of four lettuce sowings appears as four linked plantings and can be edited together or singly.
- Marking "sown" late shifts the plan; the map shows seedlings then mature plants as dates pass.

---

### U3. Bed sheet: water and condition

**Goal:** the bed's operating panel. Delivers R2, R3, R5 in the UI.

**Owns:** `src/features/bed/` (sheet peek content; Water, Condition, Rotation and Bed settings sections; the "Watered" and "Condition" sheet actions; the tree sheet's size and influence section; a `mapSources` item for each bed's moisture and condition). **Needs:** D3, D5, D2, M1. It does not need U1: "Plant" and the growing list arrive through extension points.

**Scope:** 02 §3.5 and §4.3: Watered with amount options; 14-day water chart with rain, watering and soil water (follow the `dataviz` guidance: one chart, direct labels, not colour alone); the reason sentence built from `reasons`; soil check; rain-gauge entry; condition chips and ledger; rotation strip; bed settings.

**Acceptance**
- The reason line names real inputs ("4 mm rain in 8 days; apple tree roots add about 20%").
- Logging a watering, a soil check or an amendment updates the bed's state on the map at once, offline.
- Changing soil type or cover changes the computed state sensibly.

---

### U4. Today

**Goal:** the five-second answer. Delivers R21 (operate), R5, R16, R18 in the UI.

**Owns:** `src/features/today/`, `src/domain/tasks/`. **Needs:** D2, D3, D4, D5, C1 (first PR). Alerts from D6 arrive later through a Today card and need no change here.

**Scope:** 02 §2 and §4.1: weather strip with rain in the last 7 days and the next 48 hours; frost banner; "Needs water" card with Water all, per-bed chips and hold-off advice; jobs grouped Overdue, Today, This week with done, snooze and dismiss (swipe plus buttons); ready to harvest with quick log; custom tasks; extension slots for cards from other features; the season-aware default tab.

**Acceptance**
- From a cold open, the user can water all thirsty beds in two taps and undo it.
- No more than about seven jobs show before "Show more"; each shows why it is due.
- Frost forecast with tender plants out raises the banner naming the crops; without tender plants out it does not.

---

### U5. Plan tab

**Goal:** plan the year. Delivers R15, R10, R21 (plan) in the UI.

**Owns:** `src/features/plan/`. **Needs:** D4, D5, C1.

**Scope:** crop timeline grouped by bed or by crop with bars for indoors, in ground and harvest, today and frost lines, pinch to zoom time, tap to open the planting, drag ends in an explicit edit state; sowing calendar ("what to sow this month", indoors versus direct); rotation view (beds by years with family letters and warnings, template assignment, "plan next year from this year"); year switcher.

**Acceptance**
- The timeline is readable at 390 px wide with nine beds and twenty plantings.
- Rotation view flags a repeat and explains it.
- "What to sow now" matches the schedule engine for the location's frost dates.

---

### D6. Problem alerts

**Goal:** timely, relevant warnings. Delivers R12 (alerts).

**Owns:** `src/domain/problems/`. **Needs:** D2, C1.

**Acceptance:** Hutton periods detected from an hourly fixture and raised only when potatoes or tomatoes are planted; flight-window prompts for carrot fly, allium leaf miner, leek moth and cabbage white only when hosts are planted; wind, heat and dry-spell prompts; every alert carries what to do and when it stops applying.

---

### D7. Suggestions engine

**Goal:** useful ideas with reasons. Delivers R13 (engine), part of R8.

**Owns:** `src/domain/suggest/`. **Needs:** D4, D5, D3.

**Acceptance:** for an empty bed and date, returns ranked crops with reasons covering season, rotation, condition, water and sun; never suggests an "avoid" rotation; prefers crops in the seed box; `gaps` finds windows of three weeks or more across the year and proposes fillers and follow-ons; it never duplicates butt advice, which belongs to D3.

---

### U2. Layers and season scrubber

**Owns:** `src/features/layers/` (`mapLayers` items and the scrubber as a Plot-tab extension). **Needs:** P1, U1, D3, D5. Delivers R20, parts of R3, R15.

**Acceptance:** each layer in 02 §3.3 has a legend and a non-colour channel; scrubbing a year redraws growth stages and gaps within the M1 frame-time budget; "ghost last year" works; a list alternative exists for each layer.

### U6. Suggestions and gaps UI

**Owns:** `src/features/suggest/`. **Needs:** D7, U1. Delivers R13, R8.

**Acceptance:** "What could go here?" on an empty bed or free region lists suggestions with reasons and plants one in two taps; a Gaps view lists free windows with fillers; a Today card surfaces at most one or two suggestions.

### U7. Journal and problems UI

**Owns:** `src/features/journal/` (the Journal tab, the "Log" sheet action, the "Problems and notes" sheet section). **Needs:** U1, D6. Delivers R12 (logging), R21.

**Acceptance:** harvest quick-log with presets and totals by crop and year; problem logging with photo, likely problems for the crop and season first, and soil-persistent problems creating rotation exclusions; notes with photos; per-bed history; photos resized before storage and included optionally in export.

### U8. Structures and water butts

**Owns:** `src/features/structures/` (structure sheet sections, cover controls, butt level, Sun layer). **Needs:** P2, D3. Delivers R14.

**Acceptance:** a butt linked to a shed roof shows an estimated level that rises with rain and falls when watering is logged from it; covers (cloche, fleece, polytunnel) can be put on a bed and change its water model; placement advice is shown on the map with reasons; shade estimate from tall structures appears in the Sun layer.

### X1. Onboarding, install and backup

**Owns:** `src/features/onboarding/`. **Needs:** F0, P2. Delivers R22.

**Acceptance:** first run follows 02 §4.5; iOS install coach; weekly backup nudge with share-sheet export. (The update toast, persist status and "last backup" age are already in F0.)

### X2. Ambience and polish

**Owns:** `src/features/ambience/` (a `mapLayers` decoration). **Needs:** P1, A1, D2. Time-of-day tint, weather layer, seasonal trees, growth transitions, Calm switch, reduced-motion path, bright-sun theme check. Acceptance: no measurable loss of pan and zoom smoothness; everything pauses when hidden.

### X3. Accessibility, performance and end-to-end pass

A fresh thread audits the whole app against 02 §6 and §7 (use the `design:accessibility-review` and `design:design-critique` skills), fixes what it finds, adds an end-to-end "season in the life" test, and files anything larger as follow-up work.

### H1. Self-host the static build (Release 1)

**Goal:** the owner can run the app at home over Tailscale without waiting for sync. Delivers R23.

**Owns:** `server/static/`, `Dockerfile`, `docs/self-hosting.md`. **Needs:** F0 PR 1.

**Acceptance:** `node server/static/serve.mjs` and `docker run` each serve `dist/` on a port with correct caching headers (no-cache for `index.html` and the service worker, long cache for hashed assets), checked by a test that fetches them; `docs/self-hosting.md` gives the exact `tailscale serve` command for HTTPS on the tailnet and the export-then-import steps to move data from the hosted address. The Tailscale step itself can only be confirmed by the owner and is listed as such.

### S1. Sync server (Release 3)

**Owns:** `server/`, `src/services/sync/`. Scope in 03 §8. Acceptance: two browser profiles converge after offline edits on both, in an automated test; `docker compose up` works; `docs/self-hosting.md` is extended.

## 4. Suggested thread allocation

| Thread | Packages, in order |
|---|---|
| 1 | F0, then P2, then X1 |
| 2 | M1, then P1, then U2 |
| 3 | A1, then H1, then X2 |
| 4 | C1 (three PRs), then D6, then U7 |
| 5 | D2, then U4 |
| 6 | D3, then U3, then U8 |
| 7 | D4, then U1, then U6 |
| 8 | D5, then U5, then D7 |
| last | X3, by a thread that built none of the UI |

F0 is the only serial step, and M1 is the next most critical: P1, P2, U1 and U3 all wait for it. Every PR, whichever thread wrote it, is reviewed by a fresh reviewer agent as in §2.2.

### Who builds which part of the sheets

| Part | Package |
|---|---|
| Sheet container, three heights, action row, long-press menu | F0 |
| Bed peek content; Water, Condition, Rotation, Bed settings sections; Watered and Condition actions | U3 |
| Growing now and next; Plant action | U1 |
| Problems and notes; Log action | U7 |
| Geometry section (numeric entry) in Edit mode | P2 |
| Tree sheet: size and influence | U3. Tree care jobs come from D4 through U4. |
| Structure sheet, covers, butts | U8 |
| "What could go here?" section and action | U6 |

## 5. What needs the owner

0. Nothing blocks the build. The items below improve it.
1. **One repository setting for the proper phone address:** Settings → Pages → Source "Deploy from a branch", branch `gh-pages`, folder `/ (root)`. Until then the raw.githack address works for looking, without installing.
2. **On first run in the app:** set the plot's location, confirm the starter layout (objects marked "Check me"), and choose soil type.
3. **A two-minute check on a real phone** of the map (smoothness of pan and pinch at `#/dev/stress`), since automated tests cannot run real iOS Safari.
4. Later, for Release 3: a machine on the tailnet to run the sync server.
