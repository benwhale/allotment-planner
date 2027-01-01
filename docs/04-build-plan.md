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
         U10 Seed box + seed stock           D7 Draft plan engine (first slice of D7), then Draft my plan in U5

Wave 3   (parallel)
         D6 Problem alerts    D7 Suggestions engine (the rest)    D8 Forecast + adjustments engine
         U2 Layers + season scrubber    U9 Observations + adjustments UI
         U6 Suggestions + gaps UI    U7 Journal + problems UI
         U8 Structures + water butts    X1 Onboarding + install coach

Wave 4   X2 Ambience + polish    X3 Accessibility + performance + end-to-end pass    S1 Sync between devices   
```

- Release 1 ("usable at Christmas") is waves 0 to 2. Release 2 is waves 3 and 4 without S1. This matches 01 §4.
- Pure-domain and data packages (A1, C1, D2 to D5, H1) may start as soon as F0's second PR (the contract) has merged. Packages with UI wait for F0's third PR (shell and kit).
- A wave 2 package may start as soon as the specific packages it depends on have merged; it does not wait for the whole wave.
- Domain engines (D packages) are pure TypeScript with tests and no UI, so they can run at full speed in parallel from the moment F0 merges.

## 2. How threads work

### 2.1 Every package

1. Branch from the latest `main`. Keep PRs small: a package may land as several PRs (the lists below suggest cuts). Rebase on `main` before asking for review.
2. Stay inside the package's folders. A change to the shared contract (`src/domain/types.ts`, `src/db/schema.ts`, `src/ui/tokens.css`, `package.json`) goes in its own small PR first, with a migration and migration test if the schema changed.
3. Before every push, run `npm run check` (Biome, `tsc`, Vitest) and `npm run privacy`. Once the PR is open, `npm run validate -- <n>` runs all browser tests on both phones in less time than a few of them take on your own machine, so use that instead of running them there. `npm run e2e` is for the file that you are working on. Cloud sandboxes come without the iPhone's browser, and `scripts/get-webkit.sh` gets it in under a minute.
4. The PR description states: which requirement ids (R1 to R33) it delivers, the acceptance criteria below with each ticked or explained, screenshots at 390 px wide in the light, dark and Bright sun themes for anything visible, and the preview link (03 §7), which no comment gives.
5. Leave things better: if something in these docs turned out wrong, fix the doc in the same PR.

### 2.2 Independent review and merge

The owner asked for independent agents to review and merge autonomously.

1. The author never reviews their own PR. A **separate reviewer agent with fresh context** (it gets the PR diff, these docs and the acceptance criteria, not the author's reasoning) reviews each feature.
1a. **One full review per feature, then a short check of the fixes and nothing else.** There is a third round only if something could lose the owner's data or give wrong growing advice. Otherwise the author fixes what the short check still finds, or a clash with `main` after it, and merges without another. A contract PR (2.1) counts as a feature. A small tweak, such as moving a button, gets no review. Before asking for a review the author reads the whole diff through, so that the review is not spent on slips.
2. The reviewer checks, in order: `validate` has passed at the head sha; the acceptance criteria are met by evidence (tests, screenshots, trying the preview build in a phone-sized browser), not by the author's say-so; correctness bugs; the rules in `CLAUDE.md`; the questions in 02 §7 for anything visible, with its note on the kit; no personal data (site name, coordinates) committed.
3. **Mechanics.** All threads act through the owner's one GitHub identity, so GitHub's own "approve" cannot be used and `main` must not require approving reviews. Instead:
   - When a PR is ready, the authoring thread starts a fresh reviewer agent and gives it only the PR number, the repository and this section. It does not pass its own summary or reasoning. (The coordinator may run a standing review thread instead; the rule is only that the reviewer is not the author and starts without the author's context.)
   - The reviewer records its verdict as a PR comment whose first line is `Independent review: APPROVED at <head sha>` or `Independent review: CHANGES REQUESTED at <head sha>`, followed by findings.
   - **`npm run validate -- <n>` runs every test, and nothing is merged without it.** It takes the PR as it is on GitHub, merges it with the latest `main`, and has 19 of GitHub's machines run the privacy scan, Biome, `tsc`, all unit tests, the build and all browser tests on both phones, each a part. It takes about two minutes, so allow it ten: two at the same time have to share the 20 machines that there are, and then the second waits. A machine that gives up before its tests have begun is replaced once, and the comment says so. If GitHub is out of order, `npm run validate -- <n> --here` does the same on your machine in about twenty minutes, with nothing else beside it. The result goes on the PR as a comment whose first line is `Validate: PASSED at <head sha> with main <sha of main>`. It says `FAILED` instead unless every test ran and passed at the first try. The author runs it before asking for the review.
   - After the rounds that 1a asks for, either party merges with `gh api -X PUT repos/{owner}/{repo}/pulls/{n}/merge -f merge_method=squash -f sha=<head sha>`, provided that `validate` has passed at that sha with `main` as it is now. If `main` has moved on since, run it again first. That needs no new commit, unless the PR clashes with `main`. The command ends with an error unless it passed and `main` is still the same, so the merge can follow it with `&&`.
   - A new commit needs a new run of `validate`, whether or not it needs another look.
   - Contract PRs (types, schema, migrations, tokens, dependencies) are merged one at a time, so that migration numbers never collide.
3a. Findings go to the author as PR review comments. The author fixes or answers each. The reviewer, or a fresh one that reads the first one's comment, checks only what changed.
4. When the rounds that 1a asks for are done, their findings are fixed and `validate` has passed with the latest `main`, the PR is squash-merged. Never merge with failing or skipped tests, and never disable a test to get there.
4a. `validate` gives a browser test that fails one more try. If it then passes, the result is still `FAILED`, and lists it as such: the PR waits until the cause is known, and the author fixes it in that PR or the next one. `npx playwright test <file> --project=<phone> --repeat-each=20 --trace on` shows what goes wrong in it.
4b. After a merge, GitHub checks the types, the unit tests, the privacy scan and the build, and then publishes the app. If one of them fails, the live app stays as it was and the owner gets an email. That comes first then, for whoever merged.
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
1. Scaffold: Vite, React, TypeScript, router with hash routes, Tailwind with `tokens.css` from 02 §5.1, fonts self-hosted, Biome, Vitest, Playwright (iPhone and Pixel projects, served under a sub-path), `deploy.yml`, `preview.yml`, PWA manifest and icons, `.nojekyll`. Replace the placeholder site with the app, keeping `design/concept.html` reachable.
2. Contract: `domain/types.ts` exactly as 03 §4; Dexie schema and `repo.ts` (stamps `SyncMeta`, tombstones, `transaction(label, fn)` with `editHistory` for undo, `useLiveQuery` helpers); export and import with Zod validation; `seed.ts` that loads the layout from `docs/starter-plot.json` on first run using the defaulting rules in 03 §4.6 (plantings are added by C1); `domain/geometry` with tests; default tables (soil, tree defaults) from research 03.
3. Shell and kit: four tabs and settings route with placeholder screens; every extension point in 03 §3 rule 3 defined in `src/app/extensions.ts` with one working example of each; the sheet container (three heights) that collects `sheetSections` and `sheetActions`; "Update available" toast; demo mode on raw.githack; no service worker in preview builds; UI kit (button, chip, card, list row, bottom sheet with three heights, dialog, toast with undo, stepper, segmented control, state badge, droplet gauge, empty state) and the `#/dev/gallery` route; light, dark and bright-sun themes; safe-area handling; Settings with location by place-name search (Open-Meteo geocoding; do not promise postcodes), device location or typed coordinates, units, theme, export, import, storage persistence status, About with data attributions.

**Acceptance**
- `main` deploys automatically and the deploy keeps `pr-preview/`; `curl` of the raw.githack address returns the app's HTML and its relative assets resolve; a PR gets a preview folder on `gh-pages` with an isolated database and no service worker. (The github.io address depends on the owner's Pages setting and is not a merge gate.)
- A Playwright test builds with the preview flag and asserts no service worker registers; another asserts the production worker's navigation fallback excludes `/pr-preview/`.
- Nothing is published if a denylist of personal terms (held in the repository secret `PRIVACY_DENYLIST`, skipped when the secret is absent) or coordinate-like literals outside test fixtures appear in the tree.
- First run seeds the starter plot; export then import on a fresh profile restores it exactly.
- The gallery shows every component in all three themes; a Playwright screenshot of it is attached.
- A stub feature can add a route, a Today card and a bed-sheet section without touching files outside its folder.
- `CLAUDE.md` commands all work.

### K1. Kit in print (as soon as this design has merged; one thread, the one that owns the look)

**Goal:** the kit draws the look in 02 §5, so that a screen built from it has the look without its author choosing it. Delivers R19 and R20 for everything that is not the map.

**Owns:** how `src/ui/` and `src/app/TabBar.tsx` are drawn. **Needs:** F0 PR 3 and the design in 02 §5, both merged. Component names and props stay as F0 made them, so that no screen has to change to take the new look. A prop or a component is added only where the vocabulary needs one.

**Scope, first PR:** each component redrawn as its entry in 02 §5.3. `Button` and `IconButton` as blocks, with `tall` on `Button` for the row of main actions. `SegmentedControl` as the choice strip. `Chip` as a small block that is its own switch, and `Tag` as a label. `Stamp`, new, with `StateBadge` and `DropletGauge` as the water stamp. `Card`, `List` and `ListRow` as a ruled section of rows. `TickBox`, new, and `SwitchRow` as a tick box. `Section`, `BottomSheet`, `Dialog`, `Toaster`, the fields, `EmptyState`, `Loading` and the tab bar as 02 §5.3 describes them. The app's own icons (water, plant, log, condition, the four tabs, frost) in `src/ui/icons`, with the drop that empties as plain numbers and a path in `src/ui/icons/drop.ts`, so that the map can draw the same drop on its plates. The line of every icon, ours and Lucide's, set once in `main.tsx`.

**Scope, second PR (merged on 24 December):** what the shell still drew for itself moved onto the kit: the row of main actions and the "check me" notice in the sheet, the long-press menu, the demo line and the error box. `Notice`, the month strip and the balance bars join the kit when the first screen needs them. Then `--parchment` and the four soft tints leave `tokens.css` in a contract PR of their own, and the look test also fails on a soft tint in a screen. On the map, names move from haloed text to plates with the state square (02 §5.2): that work belongs to P1.

**Acceptance**
- The gallery at 390 px in the light, dark and Bright sun themes, attached as screenshots and checked by the reviewer against 02 §5.5 line by line.
- A greyscale screenshot of the gallery in which every stamp can be told from every block, and every chosen item from the ones not chosen.
- No component in `src/ui/` uses `rounded-full` for anything that is not round, a soft tint as the only sign of a state, or a shadow other than the hard rule along the top of a sheet.
- A test over `src/features/` and `src/app/` that fails on emoji, raw colour values, capital-letter and letter-spacing utilities, and `rounded-full`: `src/test/look.test.ts`.
- Every screen already on `main` passes its Playwright tests unchanged, with its screenshots attached before and after.

A pill, card, tint, shadow, grey text or emoji that a screen makes for itself is a finding against that screen.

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

**After the first days of use (24 December).** Ben read the drop on every plate as "water these", and asked for a grid and for turning the plot, which the north point did already. So the state square became a mark that only a bed that needs water has (02 §5.2), the north point got its arrow, and the "View" button beside it opens the layers, the metre grid, turning and the list (02 §3.1). It replaces the layer strip under the title and the list button in it.

---

### A1. Plant and object art

**Goal:** the glyph grammar and textures of 02 §5.2 as a reusable library. Delivers R19, and the drawings for R31.

**Owns:** `src/art/`. **Needs:** F0.

**Scope:** one module per `GlyphKey` (03 §4.7) exporting a pure `draw(stage 0..4, sizeCm, seed, accent, weight?)` that returns the drawing as data (a short list of painted paths), which `src/art` turns into a `<symbol>`, an icon, markup or an image (`src/art/README.md`); texture tiles for soil (plain, wet, dry, manured, mulched, covered, weedy), grass, woodchip, gravel, paving; structure drawings (shed, greenhouse, polytunnel, cold frame, compost bay, water butt with level, fruit cage, stump, tap); tree canopies in five seasonal states; plant supports (each `Support` of 03 §4.2 that goes up for a crop), drawn from where D4 says that their canes and posts stand; a gallery page `#/dev/art` showing every glyph at every stage.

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
3. Growth and harvest data from research 10 §2 for every crop where a visible stage helps predict harvest (at least the legumes, alliums, potatoes, tomatoes, cucurbits, sweetcorn, brassicas that head or sprout, strawberries and tree fruit): `milestones` with their countdowns, `harvest.readyWhen` as a ten-second test, harvest style and usual run, what ends it, pick-over rhythm, how long it keeps once ready, `thermal` where a sourced figure exists, each method's `pace`, how long a transplant can be held and its latest worthwhile planting date, and `observeHeight` for the crops that 02 §4.9 names (fields in 03 §4.5). Numbers marked ‡ in the research are `unreviewed`.
2a. A season of its own for each variety of a crop where the variety decides it (`Variety.methods`, 03 §4.5): broad beans and peas for autumn, onions and shallots from sets or from seed, garlic for autumn or spring, and salads, spinach and spring onions for winter.
3a. Seed life for every crop that is grown from seed (`seedLifeYears`, 03 §4.5), from the seed-life table in research 09 §3.1 and the sources named in each crop file. A crop without a sourced figure leaves it out. U10 depends on it.
4. Problems (about 30: the pests, diseases and disorders in research 02 §6) and the catalogue UI: search, family filter, crop page with calendar bar, spacing, water and feed needs, problems, varieties, sources; custom crop and custom variety forms. The seed box is package U10; the catalogue only has its "Seed box" filter and the "Add to seed box" action (02 §4.8).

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

**Goal:** dates, task chains, succession and true plant positions. Delivers engines for R7 to R10, R16, R17, R30, R31.

**Owns:** `src/domain/schedule/` (including `tasksForPlanting`, `statusOf` and yearly care tasks for perennials and trees), `src/domain/spacing/`, `src/domain/sharing/` and `src/data/tables/sharing.ts`. **Needs:** F0 (works against the first five crops from C1 as fixtures; do not wait for the full dataset).

**Acceptance**
- Tomato sown indoors resolves to sow, prick out, harden off and plant out in the right order with hardening off starting 10 to 14 days before planting out, all after the safe frost date where they should be.
- Logging a late actual sowing moves later windows; an early harvest closes the planting.
- Succession for lettuce at a 14-day interval stops at the last viable sowing date; follow-on back-scheduling works for "leeks after first early potatoes".
- Soil-temperature and frost gates produce "wait" tasks with reasons.
- `fitPlants` gives correct counts for rows and blocks in rectangles, rotated rectangles and polygons, and `bedOccupancy` reports free space in a partly planted bed.
- For the three sisters in one bed, each crop gets places round the others and a count of its own. The beans wait until the sweetcorn is about 30 cm tall and get no jobs about canes.
- Each kind of support says where its canes or posts stand and how many it takes, and gives a job to put it up in time and one to take it down.

---

### D5. Rotation and condition engine

**Goal:** rotation checks and bed-condition rules. Delivers engines for R2 and R15.

**Owns:** `src/domain/rotation/`, `src/domain/condition/`, and `src/domain/reasons/` (the shared wording of reasons and dates, which lands first in its own PR so that U3, U4 and U6 can use it). **Needs:** F0.

**Acceptance**
- History by bed and year from plantings, with multi-crop years handled.
- Checks return level and reasons, with a repeat never more than a caution unless a disease is logged (03 §5.6), for: brassicas after brassicas, potatoes within three years, alliums in a bed with logged white rot, carrots on fresh manure, lime within three months of manure, brassicas wanting lime, perennials exempt, green-manure mustard counted as a brassica.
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

**Goal:** add and manage what grows where. Delivers R7, R8, R9, R11, R16, R17, R30, R31, R32 in the UI.

**Owns:** `src/features/plantings/` (the "Growing now and next" sheet section, the "Plant" sheet action, a `mapTools` item for drawing a region, a `mapSources` item that says what grows where). **Needs:** D4, C1 (first PR), M1.

**Scope:** 02 §4.2: crop picker, summary card with editable variety, method, region (drag a rectangle inside the bed, or fill free space), rows or block, count, dated chain; repeat sowings; status stepping with "done today"; move, resize, split and clear a planting; a crop among another, with what goes well there; a choice of supports; plantings drawn on the map at true spacing with growth stage by date; unplaced plantings (pots at home); rotation and condition warnings shown at the moment of choice (from D5 when merged). The simple grow list (R32): a crop goes on it from its own page, with a day or a month and no bed, and from there into a bed, where it stays a plan that can be moved, taken out again or dropped until a first step is logged. Its rows are `growItems` (03 §4.2), the same that U5's draft of the whole plot reads. The screens for it that start from a crop live with the crops (`src/features/crops/`): the button and the plus, the choice of a bed, and the Grow list view of the Plan tab.

**Acceptance**
- Adding "leek, Musselburgh" to a bed takes at most four taps with defaults and shows the right number of plants.
- A succession of four lettuce sowings appears as four linked plantings and can be edited together or singly.
- Marking "sown" late shifts the plan; the map shows seedlings then mature plants as dates pass.
- The three sisters go into one bed in one step, are listed as three plantings that share their ground, and move, resize and split as one.
- A planting's support can be picked, and its screen says how many canes that takes.
- A crop goes on the grow list in one tap from its page, without a bed or a date, and one Undo takes it off. With a month chosen it can be put into a bed from the list: the beds that suit it then come first, with reasons, and the planting keeps that month. Taken out of the bed again, it is back among the crops that have no bed yet.
- The same crop can be sketched into the plot: put into a bed with two taps or one drag, moved to another by a drag, and taken out again, each with one Undo. Before it is let go, the plot shows where it would stand and says how well that bed suits it. All of it can be done without a finger too.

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

**Goal:** the five-second answer. Delivers R21 (operate), R5, R16, R18 in the UI, and R33.

**Owns:** `src/features/today/`, `src/domain/tasks/`, `src/data/tables/general-jobs.ts`. **Needs:** D2, D3, D4, D5, C1 (first PR). Alerts from D6 arrive later through a Today card and need no change here.

**Scope:** 02 §2 and §4.1: weather strip with rain in the last 7 days and the next 48 hours; frost banner; "Needs water" card with Water all, per-bed chips and hold-off advice; jobs grouped Overdue, Today, This week with done, snooze and dismiss (swipe plus buttons); ready to harvest with quick log; custom tasks; the general jobs of the month; extension slots for cards from other features; the season-aware default tab.

**Acceptance**
- From a cold open, the user can water all thirsty beds in two taps and undo it.
- When there is more to water than one round, the card says what all of it comes to, and for a number of cans which beds to do, in which order and why.
- No more than about seven jobs show before "Show more"; each shows why it is due.
- Frost forecast with tender plants out raises the banner naming the crops; without tender plants out it does not.
- A general job for the month only shows when the plot has what it is about, is never overdue, and can be put off, hidden for good and brought back.

---

### U5. Plan tab

**Goal:** plan the year. Delivers R15, R10, R21 (plan) and R29 (Draft my plan) in the UI.

**Owns:** `src/features/plan/`. **Needs:** D4, D5, C1.

**Scope:** crop timeline grouped by bed or by crop with bars for indoors, in ground and harvest, today and frost lines, tap to open the planting (its page changes the dates, so the bars are not dragged, and a whole year fits a phone without a zoom); sowing calendar ("what to sow this month", indoors versus direct); rotation view (beds by years with family letters and warnings, which bed suits which family next, and the way to choosing the crops of the next season; no template, 02 §4.7d); year switcher.

**Acceptance**
- The timeline is readable at 390 px wide with nine beds and twenty plantings.
- Rotation view flags a repeat and explains it.
- "What to sow now" matches the schedule engine for the location's frost dates.

**Draft my plan (R29, 02 §4.10).** A slice of its own on top of D7's `drafting` (03 §5.8). It lives in `src/features/plan/draft/`, on a page of its own for a season. It saves places on the grow list through `repo` and stores nothing else. Its picture of the plot is the shared `<PlotMap>` with a source of its own for the crops of the draft, which are dashed as every plan is (`PlantLook.planned`). "Apply this plan" adds the plantings in one transaction. It imports no other feature, so what it shares with the sketch moves down to `src/map` or `src/ui` first, in a small PR agreed with the owners. Step 1, the screen on which the list is filled quickly, is `src/features/plan/choose/`, at `/plan/choose` for a season. It has the same data and the same way of saving as the draft.

**Acceptance for Draft my plan**
- Playwright at phone size, with no typing: from an empty grow list, tap Choose crops, tap three crops, ask for a lot of one, and tap Draft my plan. All three have a place.
- Playwright at phone size, with no typing: with six crops on the grow list, tap Draft my plan, move one crop to another bed from the Move list, lock another, tap Try another (the moved one and the locked one stay put), tap Apply this plan. The plot then has the plans, and one Undo removes them all.
- The draft is on screen within 1 second of tapping Draft my plan on the Pixel profile with the CPU slowed four times. Measured for the PR and reported there, because the browser tests do not depend on speed (03 §9).
- Every crop in the draft shows at least one reason in words, and every caution is visible without opening anything. "No place yet" shows a reason for each crop, and what would help.
- With a bed that has no history, the draft shows the note and the link to add last year's crops.
- Reloading the page keeps the places and the locks.
- After one bed was used, the draft has only the rest. Deleting a planting that came from it brings its crop back onto the list, and into the next draft as long as there is time to grow it.
- Screenshots at 390 px: the draft (picture and beds), the sheet of a crop with Move open, and "No place yet".

---

### D6. Problem alerts

**Goal:** timely, relevant warnings. Delivers R12 (alerts).

**Owns:** `src/domain/problems/`. **Needs:** D2, C1.

**Acceptance:** Hutton periods detected from an hourly fixture and raised only when potatoes or tomatoes are planted; flight-window prompts for carrot fly, allium leaf miner, leek moth and cabbage white only when hosts are planted; wind, heat and dry-spell prompts; every alert carries what to do and when it stops applying. Frost is not among them: Today has its banner from U4 (`frostWatch`).

---

### D7. Suggestions engine

**Goal:** useful ideas with reasons, for one bed and for the whole plot. Delivers R13 (engine), R29 (engine), part of R8.

**Owns:** `src/domain/suggest/`. **Needs:** D4, D5, D3. Whether there is seed in the box comes from U10's `packetState`.

**Two slices.** The first is "Draft my plan": `drafting` with the scoring that the rest of this package shares, and `plantingsOf` (03 §5.8, R29). It belongs to Release 1. The second is `suggestForBed` and `gaps` (Release 2). What the draft adds to the grow list came first, in a small contract PR (03 §4.2, §4.6).

**Acceptance for the draft plan**
- Fixture: the starter plot, with parsnips standing in Bed 1 and leeks in Bed 8 until about March and sprouting broccoli in Bed 6 until about May, manure logged on Beds 4 and 5 in November, and a list of twelve common crops that includes potatoes, squash, carrots and a brassica. Every crop is placed. Potatoes and squash are on the manured beds and carrots are not. No brassica follows the broccoli in Bed 6. Nothing overlaps a standing crop or another one of the draft in space and time. Each has at least one reason about rotation or soil: in a bed with no history at least `no-history`, in one that never had its family at least `rotation-clear`, and in any other how long ago that was.
- Beds that are kept for something, such as one for fruit trees, are never used.
- When a list asks for more ground than is free, must-haves are placed before the rest. What has no place says why, and how much of it would still fit where.
- A bed with no history says so and is still used.
- What the rotation calls "avoid", which is a disease in the soil, is never placed by the engine. A crop only follows its own family where the other beds are worse. What the owner moved or locked is always honoured, and carries the warning when it breaks a rule.
- Thirsty crops go elsewhere when they can than into a bed that shares its water with a tree, and say so when they cannot.
- "Try another" has other beds where there are any, and keeps what the owner moved or locked. A new crop on the list can be placed with all the others left as they are.
- The same input gives the same output. Nine beds and 25 crops finish within the evaluation budget. The test counts evaluations and not time. The PR reports the time, which should be under 300 ms on a computer.
- Every planting from `plantingsOf` validates against `PlantingSchema` once it has the id and the sync fields that `repo` adds, and `schedule.statusOf` reads it as planned. It leaves its ground on the day that the draft says, also when that is sooner than usual because of the next crop.
- A crop with a planting is no longer drafted, takes its ground as any other planting does, and is drafted again when that planting is gone.
- A crop with repeat sowings that is added late still gets as many as there is time for, such as spinach on 10 July. Without such a day left it has no place, and says that it is too late.

**Acceptance for single-bed suggestions and gaps**

- For an empty bed and date, `suggestForBed` returns ranked crops with reasons covering season, rotation, condition, water and sun; never suggests an "avoid" rotation; prefers crops in the seed box; `gaps` finds windows of three weeks or more across the year and proposes fillers and follow-ons; it never duplicates butt advice, which belongs to D3.

---

### D8. Forecast and plan adjustment engine

**Goal:** harvest forecasts that learn from what the grower sees, and concrete suggested changes when the plan drifts. Delivers R25 (prompts), R26, R27.

**Owns:** `src/domain/forecast/`. **Needs:** D4, D5 (is another bed clear for the crop?), D2, C1 (crops with `milestones`). Uses D3's bed water results and influences for `lateCause` when they are present. The "switch to another crop" option has a short ranking of its own until D7's `suggestForBed` is there to ask.

**Scope:** 03 §5.10 in full, following research 10 §5 (method), §6 (adjustment playbook, hold times, latest planting dates, what still fits) and §8 (which observations are worth asking for). Its first PR is a contract PR.

**Acceptance**
- **Anchoring:** worked-season tests for broad beans (autumn- and spring-sown), peas, French beans, tomatoes, courgettes, winter squash, sweetcorn, onions, garlic, potatoes, calabrese, purple sprouting broccoli, strawberries and an apple tree. In each, the window narrows when a milestone is logged and again at first harvest, and a later milestone makes earlier evidence irrelevant (changing the sowing date no longer moves the forecast).
- **Pace:** a cool-spring fixture moves `'warmth'` crops later and says by how many days in `basis`; `'calendar'` and `'daylength'` crops do not move with temperature.
- **Negative evidence:** a "not yet" answer moves the early end of the window; an overdue milestone gives `status: 'check'` and a prompt, not a silently later date.
- **Readiness:** `nearly` and `ready` answers override the model.
- **Own record:** two past seasons that ran 10% slow shift this season's forecast and produce an own-record reason; one odd season barely moves it.
- **End of cropping:** falls back to the usual run; is cut by frost for tender crops, by a bolting observation and by logged blight; is extended by late pickings; is fixed by a `final` harvest.
- **Late cause:** fixtures for a cold spell, a dry bed at flowering, a shaded bed and an over-held transplant each produce the matching first reason.
- **Adjustments:** late crop with leeks to follow gives "hold and pot on"; with courgettes to follow gives ranked alternatives and never "hold"; a follow-on past its latest date gives "switch" with crops that still fit; an early crop gives "bring forward" or a catch crop; a failed sowing gives "re-sow" with a last worthwhile date; drift under a week gives nothing; succession spacing stays even; nothing is ever applied without acceptance.
- **Prompts:** never more than one per planting per week or two a day; they stop once answered or skipped.

---

### U9. Observations, forecasts and adjustments UI

**Goal:** 02 §4.9 in the app. Delivers R25, R26, R27.

**Owns:** `src/features/observe/` (the "Observe" sheet action and screen, the forecast lines on a planting's row and on its own screen, Today cards for prompts, readiness tests and adjustments, the forecast bars on the Plan timeline, the yearly diary on the tree sheet). **Needs:** D8, U1, U4, U5.

**Where it stands.** All of it is built. The forecast bars are part of the timeline, which U5 owns. The forecasts themselves are worked out once for the whole app in `src/services/forecast`, and Today, the Harvest layer of the map, the sheets and the pages of plantings all read them there.

**First, two extension points.** Nothing lets a feature add to a planting's row or screen, or draw on the timeline: `sheetSections` adds whole sections to a sheet, and a `planViews` item is a whole view. So U9 opens with a small PR for `src/app/extensions.ts` that adds one for each, agreed with the owners of U1 and U5, who place them in their screens.

**Acceptance**
- Logging "first flowers" on broad beans takes two taps from the bed sheet and changes the forecast sentence and its reason at once, offline.
- "Not yet" on a prompt is stored and changes the forecast.
- Height is logged without the keyboard and is only offered on crops that set `observeHeight`.
- The forecast always shows a window, a likely week, a confidence word with a bar, and the one observation that would sharpen it.
- The readiness test replaces the date when the window opens; "Ready" starts the harvest log.
- An adjustment card shows what, why and the consequence; "Other options" lists alternatives; Accept changes the plan and can be undone; Dismiss does not return for the same drift.
- The timeline shows plan (outline) against forecast (solid).
- A tree's bloom, set and picking dates for past years can be seen side by side.

---

### U10. Seed box and seed stock

**Goal:** know what seed there is, what can be sown from it, and what to replace. Delivers R28 (02 §4.8, 03 §5.11).

**Owns:** `src/domain/seeds/`, `src/features/seeds/`. **Needs:** C1 (the catalogue and `seedLifeYears`), D4 (sowing windows), U1 (the planting form and the planting's screen). **Plugs into:** `planViews` ("Seeds"), `routes` (`#/seeds`), `todayCards`.

**Scope**
1. `packetState`, `sowableFromBox`, `replaceList` and `stepDown` as in 03 §5.11, with the `Reason` kinds for seed states added in a small contract PR.
2. The Seeds view with its three segments and counts; the packet sheet; adding a packet with "Add another"; Bought it, Still fine and Not growing it; Copy list.
3. The link between plantings and packets, which U1 was built without. In a PR of its own in `src/features/plantings/`, agreed with that folder's owner: the form lists the packets of the crop first, with their state, and stores `seedPacketId`; its address takes the packet (`#/plot/bed/:id?do=plant&packet=…`), so that "Sow from this" and "Plan it" can fill it in; and logging a sowing that used a packet asks how much is left, in an overlay of the seed box. States come from `src/domain/seeds/`, so no feature imports another.
4. The two Today cards, at most one showing at a time.

Later (Release 2): quantities to buy worked out from plant counts and seeds per gram, buying-window prompts, germination results kept per packet, and last season's verdict beside each line.

**Acceptance**
- With today set in December, a parsnip packet from this year is "Replace", with the reason that parsnip seed rarely keeps beyond a year, and a tomato packet of the same year is "Good". No state or sentence says "dead" or "expired", and every estimate says "about".
- Sets, tubers and cloves are good for one planting season. In December, seed potatoes from this year are "Replace" and never "Test first", and new ones are "Good". Garlic that was new in September or in January is "Good" in February and "Replace" in late April. It makes no difference whether a packet was added by hand or with "Bought it". Onion sets that were planned with no packet in the box are added as sets.
- With the fixture location's frost dates and today set to 1 March, broad beans and leeks in the box appear under "Sow now" with a method and a closing date, and French beans under "Later this year". A packet marked Empty appears in neither.
- A planned crop with no packet, an empty packet, an over-age packet and a packet past its sow-by date each appear once in Replace with the right reason. "Bought it" removes the line and adds a packet dated for the crop's next sowing (in December, parsnips for next year), and Undo reverses both.
- Logging a sowing that used a packet asks the amount question once. An answer updates the packet. Skipping changes nothing.
- "Copy list" produces plain text with one line per item.
- Playwright at phone size: add two packets, typing nothing but a variety name; see one under Sow now; plan it; log the sowing; step the packet down; open Replace. Screenshots of the three segments at 390 px.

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

### S1. Sync between devices

**Goal:** the owner's phone and PC show the same records. Approved by the owner on 28 December 2026, on Cloudflare's free plan (03 §8).

**Owns:** `server/`, `src/services/sync/`, `src/db/sync.ts`, `src/domain/sync/`, the sync section in Settings.

**Acceptance:**

- Two browser profiles that both change things offline end up with the same records, in an automated test.
- Nothing that leaves the device can be read without the pairing code, and the service refuses a device that does not have it.
- The app works as before with no signal, and Settings says when it last synced and what is wrong if it could not.
- What a merge set aside can be put back from Settings.
- Photos follow by themselves, and a fault with them never holds up the records.

## 4. Suggested thread allocation

| Thread | Packages, in order |
|---|---|
| 1 | F0, then P2, then X1 |
| 2 | M1, then P1, then U2 |
| 3 | A1, then H1, then X2 |
| 4 | C1 (three PRs), then U10, then D6, then U7 |
| 5 | D2, then U4, then D8, then U9 |
| 6 | D3, then U3, then U8 |
| 7 | D4, then U1, then U6 |
| 8 | D5, then U5, then D7 (draft plan slice first), then Draft my plan in U5, then the rest of D7 |
| last | X3, by a thread that built none of the UI |

F0 is the only serial step, and M1 is the next most critical: P1, P2, U1 and U3 all wait for it. Every feature, whichever thread wrote it, is reviewed by a fresh reviewer agent as in §2.2.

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
| Observe action; forecast and adjustment lines on plantings; a tree's yearly diary | U9 |

## 5. What needs the owner

0. Nothing blocks the build. The items below improve it.
1. **One repository setting for the proper phone address:** Settings → Pages → Source "Deploy from a branch", branch `gh-pages`, folder `/ (root)`. Until then the raw.githack address works for looking, without installing.
2. **On first run in the app:** set the plot's location, confirm the starter layout (objects marked "Check me"), and choose soil type.
3. **A two-minute check on a real phone** of the map (smoothness of pan and pinch at `#/dev/stress`), since automated tests cannot run real iOS Safari.
4. For sync: a Cloudflare token in the repository's secrets (done on 28 December 2026).
