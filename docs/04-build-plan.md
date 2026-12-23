# 04. Build plan

How the work is cut so that independent threads can build in parallel, review each other and merge without the owner. Read [`01-product-scope.md`](01-product-scope.md), [`02-design.md`](02-design.md) and [`03-architecture.md`](03-architecture.md) first; [`../CLAUDE.md`](../CLAUDE.md) holds the working rules.

## 1. Order of work

```
Wave 0   F0 Foundations ────────────────────────────────────────────────┐
                                                                        │ merge, deploy, link works on a phone
Wave 1   (parallel, no UI overlap; each depends only on F0)             ▼
         P1 Map view      A1 Plant art      C1 Crop data     D2 Weather + frost
         D3 Water engine  D4 Schedule + spacing engine       D5 Rotation + condition engine

Wave 2   (parallel; each lists what it needs from wave 1)
         P2 Map editor         U1 Plantings          U3 Bed sheet: water + condition
         U4 Today              U5 Plan tab           D6 Problem alerts     D7 Suggestions engine

Wave 3   (parallel)
         U2 Layers + season scrubber    U6 Suggestions + gaps UI    U7 Journal + problems UI
         U8 Structures + water butts    X1 Onboarding + install + backup

Wave 4   X2 Ambience + polish    X3 Accessibility + performance + end-to-end pass    S1 Sync server (Release 3)
```

- Release 1 ("usable at Christmas") is waves 0 to 2. Release 2 is waves 3 and 4 without S1.
- A wave 2 package may start as soon as the specific packages it depends on have merged; it does not wait for the whole wave.
- Domain engines (D packages) are pure TypeScript with tests and no UI, so they can run at full speed in parallel from the moment F0 merges.

## 2. How threads work

### 2.1 Every package

1. Branch from the latest `main`. Keep PRs small: a package may land as several PRs (the lists below suggest cuts). Rebase on `main` before asking for review.
2. Stay inside the package's folders. A change to the shared contract (`src/domain/types.ts`, `src/db/schema.ts`, `src/ui/tokens.css`, `package.json`) goes in its own small PR first, with a migration and migration test if the schema changed.
3. `npm run check` (Biome, `tsc`, Vitest) and `npm run e2e` must pass locally and in CI.
4. The PR description states: which requirement ids (R1 to R24) it delivers, the acceptance criteria below with each ticked or explained, screenshots at 390 px wide in light and dark for anything visible, and the preview link.
5. Leave things better: if something in these docs turned out wrong, fix the doc in the same PR.

### 2.2 Independent review and merge

The owner asked for independent agents to review and merge autonomously.

1. The author never reviews or merges their own PR. A **separate reviewer agent with fresh context** (it gets the PR diff, these docs and the acceptance criteria, not the author's reasoning) reviews each PR.
2. The reviewer checks, in order: CI is green; the acceptance criteria are met by evidence (tests, screenshots, trying the preview build in a phone-sized browser), not by the author's say-so; correctness bugs; the rules in `CLAUDE.md`; the five questions in 02 §7 for anything visible; no personal data (site name, coordinates) committed.
3. Findings go to the author as PR review comments. The author fixes or answers each. The reviewer re-checks only what changed.
4. When the reviewer approves and CI is green, the PR is squash-merged. Never merge with failing or skipped checks, and never disable a test to get green.
5. If author and reviewer disagree after two rounds, the reviewer's reading of these docs wins for correctness and rules; for taste, the design doc wins; if the docs are silent, pick the option that is easier to change later and note it in the PR.
6. Anything that cannot be undone or that changes the product's goal (deleting user data on migration, adding a hosted service or account, publishing anything personal) is not merged autonomously; it is raised with the owner.

### 2.3 Definition of done for a package

- Acceptance criteria met and demonstrated.
- Unit tests for all domain logic; one Playwright path per user-facing flow, on both phone projects.
- Works offline after first load. Works at 390 px wide, one-handed. Light and dark themes.
- Empty, loading and error states exist and say something useful.
- No new lint or type errors; no `any` without a comment explaining why.

## 3. Packages

Each entry gives the goal, the folders it owns, what it needs, suggested PR cuts, and acceptance criteria.

---

### F0. Foundations (one thread, first, nothing else starts until it merges)

**Goal:** a deployed, installable, empty-but-real app and every shared contract, so that all later work is additive.

**Owns:** everything at the root, `src/app/`, `src/ui/`, `src/db/`, `src/domain/types.ts`, `src/domain/geometry/`, `src/data/tables/`, `.github/`.

**PR cuts**
1. Scaffold: Vite, React, TypeScript, router with hash routes, Tailwind with `tokens.css` from 02 §5.1, fonts self-hosted, Biome, Vitest, Playwright (iPhone and Pixel projects, served under a sub-path), `ci.yml`, `deploy.yml`, `preview.yml`, PWA manifest and icons, `.nojekyll`. Replace the placeholder site with the app, keeping `design/concept.html` reachable.
2. Contract: `domain/types.ts` exactly as 03 §4; Dexie schema and `repo.ts` (stamps `SyncMeta`, tombstones, outbox, `useLiveQuery` helpers); export and import with Zod validation; `seed.ts` that loads `docs/starter-plot.json` on first run; `domain/geometry` with tests; default tables (soil, tree defaults) from research 03.
3. Shell and kit: four tabs and settings route with placeholder screens; self-registering `routes` and `extensions` globs (03 §3 rule 3) with one example of each; UI kit (button, chip, card, list row, bottom sheet with three heights, dialog, toast with undo, stepper, segmented control, state badge, droplet gauge, empty state) and the `#/dev/gallery` route; light, dark and bright-sun themes; safe-area handling; Settings with location search (Open-Meteo geocoding) or device location, units, theme, export, import, storage persistence status, About with data attributions.

**Acceptance**
- `main` deploys automatically; the app opens from the `gh-pages` branch through both addresses in 03 §7; a PR gets a working preview link with an isolated database.
- First run seeds the starter plot; export then import on a fresh profile restores it exactly.
- The gallery shows every component in all three themes; a Playwright screenshot of it is attached.
- A stub feature can add a route, a Today card and a bed-sheet section without touching files outside its folder.
- `CLAUDE.md` commands all work.

---

### P1. Map view

**Goal:** the plot drawn beautifully and navigable by touch. Delivers R1 (view), R19, part of R6.

**Owns:** `src/features/plot/`. **Needs:** F0. Uses A1 glyphs when available (draw crop swatches until then).

**PR cuts**
1. Camera and gestures (pan, pinch, double-tap, buttons, fit), `buildScene`, ground, areas, beds, trees, structures, labels with collision rules, selection, the bed sheet container with peek content. **Includes the on-device stress scene (60 beds, 400 glyphs) behind `#/dev/stress`.**
2. Living Plot finish: textures, timber edges, shadows, tree canopies by season, hedge, moisture tone and droplet badge (fed by a stub until D3 lands), level of detail, influence-zone drawing, accessible labels and the "list of beds" alternative.

**Acceptance**
- The starter plot renders to scale and matches `design/concept.html` in character.
- Pan and pinch stay smooth in the stress scene on a real phone (reported in the PR from the preview link; if not smooth, the PR says what was measured and what was changed).
- Labels never overlap other beds; beds are focusable with spoken labels.
- Tapping a bed opens the sheet and keeps the bed visible.

---

### A1. Plant and object art

**Goal:** the glyph grammar and textures of 02 §5.2 as a reusable library. Delivers R19.

**Owns:** `src/art/`. **Needs:** F0.

**Scope:** one module per family archetype exporting a pure `draw(stage 0..4, sizeCm, seed, accent) → SVG symbol content`; texture tiles for soil (plain, wet, dry, manured, mulched, covered, weedy), grass, woodchip, gravel, paving; structure drawings (shed, greenhouse, polytunnel, cold frame, compost bay, water butt with level, fruit cage, stump, tap); tree canopies in five seasonal states; a gallery page `#/dev/art` showing every glyph at every stage.

**Acceptance**
- Every `GlyphKey` used by the crop data has a glyph with five distinct stages that reads at 16 px and at 120 px.
- Same seed gives the same drawing. No SVG filters. Each symbol is small (budget: under 40 path commands at map sizes).
- The art gallery screenshot is attached and looks like one family of illustrations.

---

### C1. Crop, variety and problem data

**Goal:** a trustworthy UK dataset and a browsable catalogue. Delivers R10, R11, R12 (catalogue), R16, R17 (data).

**Owns:** `src/data/crops/`, `src/data/problems/`, `src/features/crops/`. **Needs:** F0.

**PR cuts**
1. The 15 worked crops from research 02 §10.3, the schema test, and the calendar snapshot test (each crop resolved for a sample safe-last-frost date, printed as a table).
2. The remaining crops from the 103-crop list in research 02 §10.2, in batches by family, each with at least two or three well-known UK varieties where they differ meaningfully (earliness, type, resistance). Include the owner's current ones: parsnip 'Gladiator', leek 'Musselburgh', purple sprouting broccoli 'Claret'.
3. Problems (about 30: the pests, diseases and disorders in research 02 §6) and the catalogue UI: search, family filter, crop page with calendar bar, spacing, water and feed needs, problems, varieties, sources; custom crop and custom variety forms; seed box.

**Rules:** our own wording and numbers checked against at least one named source per crop, with the URL in `sources`. Anything from general knowledge only is `quality: 'unreviewed'` and shows a small "unreviewed" mark in the app. Use web research; do not copy text.

**Acceptance**
- All crops validate; the snapshot calendar is sensible on review (no tender crop planted out before the safe frost date, no harvest before sowing, garlic and overwintering crops handled by fixed dates).
- Catalogue search finds crops by alias ("courgette" and "zucchini", "swede" and "rutabaga").
- A custom crop behaves like a built-in one everywhere.

---

### D2. Weather and frost

**Goal:** local weather, cached offline, and computed frost dates. Delivers R4, R18, part of R17.

**Owns:** `src/services/weather/`, `src/domain/frost/`, a weather section in `src/features/settings/` via extension. **Needs:** F0.

**Scope:** 03 §5.2 in full. Verify the live forecast and archive request URLs against the Open-Meteo docs (the research could not call them because of a shared-IP quota) and record the working URLs in the code comments. Tests run against recorded fixtures, never the live API. Rain-gauge entry writes `RainReading`. Settings shows the frost dates with their range, the microclimate nudge and manual override. A small hook `useWeather()` exposes days, status and "updated N hours ago".

**Acceptance**
- With a location set, 92 past days and 16 forecast days are stored; with the network off the app still works from cache and says how old the data is.
- 429 and network errors back off and never lose the cache.
- Frost statistics from a 30-year fixture reproduce the method in research 03 §4; the UI shows median and safe dates and accepts an override.
- Only rounded coordinates leave the device, and only to Open-Meteo.

---

### D3. Water engine

**Goal:** per-bed water state with tree, hedge and structure influences. Delivers R3, R6, engine for R5 and R14 (butts).

**Owns:** `src/domain/water/`, `src/domain/influences/`, `src/data/tables/kc.ts`. **Needs:** F0.

**Scope:** 03 §5.3, §5.4 and §5.9, implementing research 03 §2 and §3 with its default tables. Pure functions with structured `reasons`. Includes the forecast projection, `daysUntilWater`, litres and cans needed, hold-off advice, surface bucket for new sowings, soil-check resets, covered beds, mulch, butt level.

**Acceptance**
- Unit tests cover: a dry fortnight, a wet week, a soak, a light watering, a covered bed, a mulched bed, a bed under the apple canopy versus one 6 m away (the worked example in research 03 §3.2 reproduces within 10%), crop change mid-season without a state jump, and a soil check override.
- A scenario test runs the starter plot through a recorded summer and prints a readable table of states per bed per week.
- No function reads the clock or the database.

---

### D4. Schedule and spacing engine

**Goal:** dates, task chains, succession and true plant positions. Delivers engines for R7 to R10, R16, R17.

**Owns:** `src/domain/schedule/`, `src/domain/spacing/`, `src/domain/tasks/` (planting tasks only; U4 owns the merge). **Needs:** F0 (works against the first five crops from C1 as fixtures; do not wait for the full dataset).

**Acceptance**
- Tomato sown indoors resolves to sow, prick out, harden off and plant out in the right order with hardening off starting 10 to 14 days before planting out, all after the safe frost date where they should be.
- Logging a late actual sowing moves later windows; an early harvest closes the planting.
- Succession for lettuce at a 14-day interval stops at the last viable sowing date; follow-on back-scheduling works for "leeks after first early potatoes".
- Soil-temperature and frost gates produce "wait" tasks with reasons.
- `spacing.fit` gives correct counts for rows and blocks in rectangles, rotated rectangles and polygons, and reports free space in a partly planted bed.

---

### D5. Rotation and condition engine

**Goal:** rotation checks and bed-condition rules. Delivers engines for R2 and R15.

**Owns:** `src/domain/rotation/`, `src/domain/condition/`. **Needs:** F0.

**Acceptance**
- History by bed and year from plantings, with multi-crop years handled.
- Checks return level and reasons for: brassicas after brassicas, potatoes within three years, alliums in a bed with logged white rot, carrots on fresh manure, lime within three months of manure, brassicas wanting lime, perennials exempt, green-manure mustard counted as a brassica.
- A 3-year and a 4-year template can be assigned across the nine starter beds and produce next year's suggestion per bed.
- Badges derive correctly from a ledger ("Manured Nov '26", "Covered").

---

### P2. Map editor

**Goal:** thumb-friendly layout editing. Delivers R1 (edit), R14 (placing structures), R6 (placing trees).

**Owns:** `src/features/plot-edit/`. **Needs:** P1.

**Scope:** 02 §3.2 and §3.4 in full: modes, select-then-drag, handles, snapping with guides, numeric entry, add palette for beds, areas, trees, hedges and all structure kinds, polygon and L-shape editing, duplicate, repeat as grid, lock, delete with undo toast, persistent undo and redo, "needs confirm" dots, plot size and north bearing.

**Acceptance**
- On a phone, the owner can correct the starter layout: move and resize a bed to exact centimetres, turn a hedge block into something else, move the stump, drag a tree canopy to size, add a shed and a water butt.
- Nothing moves in View mode. Every drag has a button alternative.
- Undo restores any edit, including delete, across a page reload.
- Playwright covers add, move, resize by numeric entry, delete and undo on both phone projects.

---

### U1. Plantings

**Goal:** add and manage what grows where. Delivers R7, R8, R9, R11, R16, R17 in the UI.

**Owns:** `src/features/plantings/`. **Needs:** D4, C1 (first PR), P1.

**Scope:** 02 §4.2: crop picker, summary card with editable variety, method, region (drag a rectangle inside the bed, or fill free space), rows or block, count, dated chain; repeat sowings; status stepping with "done today"; move, resize, split and clear a planting; plantings drawn on the map at true spacing with growth stage by date; unplaced plantings (pots at home); rotation and condition warnings shown at the moment of choice (from D5 when merged).

**Acceptance**
- Adding "leek, Musselburgh" to a bed takes at most four taps with defaults and shows the right number of plants.
- A succession of four lettuce sowings appears as four linked plantings and can be edited together or singly.
- Marking "sown" late shifts the plan; the map shows seedlings then mature plants as dates pass.

---

### U3. Bed sheet: water and condition

**Goal:** the bed's operating panel. Delivers R2, R3, R5 in the UI.

**Owns:** `src/features/bed/`. **Needs:** D3, D5, D2, P1.

**Scope:** 02 §3.5 and §4.3: peek, half and full contents; Watered with amount options; 14-day water chart with rain, watering and soil water (follow the `dataviz` guidance: one chart, direct labels, not colour alone); the reason sentence built from `reasons`; soil check; rain-gauge entry; condition chips and ledger; rotation strip; bed settings.

**Acceptance**
- The reason line names real inputs ("4 mm rain in 8 days; apple tree roots add about 20%").
- Logging a watering, a soil check or an amendment updates the bed's state on the map at once, offline.
- Changing soil type or cover changes the computed state sensibly.

---

### U4. Today

**Goal:** the five-second answer. Delivers R21 (operate), R5, R16, R18 in the UI.

**Owns:** `src/features/today/`, `src/domain/tasks/today.ts`. **Needs:** D2, D3, D4.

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

**Acceptance:** for an empty bed and date, returns ranked crops with reasons covering season, rotation, condition, water and sun; never suggests an "avoid" rotation; prefers crops in the seed box; `gaps` finds windows of three weeks or more across the year and proposes fillers and follow-ons; butt placement advice returns sensible positions for the starter plot with a shed added.

---

### U2. Layers and season scrubber

**Owns:** `src/features/plot/layers/`, `src/features/plot/scrubber/` (coordinate with P1's owner; these are new files). **Needs:** P1, U1, D3, D5. Delivers R20, parts of R3, R15.

**Acceptance:** each layer in 02 §3.3 has a legend and a non-colour channel; scrubbing a year redraws growth stages and gaps without dropped frames on a phone; "ghost last year" works; a list alternative exists for each layer.

### U6. Suggestions and gaps UI

**Owns:** `src/features/suggest/`. **Needs:** D7, U1. Delivers R13, R8.

**Acceptance:** "What could go here?" on an empty bed or free region lists suggestions with reasons and plants one in two taps; a Gaps view lists free windows with fillers; a Today card surfaces at most one or two suggestions.

### U7. Journal and problems UI

**Owns:** `src/features/journal/`. **Needs:** U1, D6. Delivers R12 (logging), R21.

**Acceptance:** harvest quick-log with presets and totals by crop and year; problem logging with photo, likely problems for the crop and season first, and soil-persistent problems creating rotation exclusions; notes with photos; per-bed history; photos resized before storage and included optionally in export.

### U8. Structures and water butts

**Owns:** `src/features/structures/`. **Needs:** P2, D3, D7. Delivers R14.

**Acceptance:** a butt linked to a shed roof shows an estimated level that rises with rain and falls when watering is logged from it; covers (cloche, fleece, polytunnel) can be put on a bed and change its water model; placement advice is shown on the map with reasons; shade estimate from tall structures appears in the Sun layer.

### X1. Onboarding, install and backup

**Owns:** `src/features/onboarding/`. **Needs:** F0, P2. Delivers R22.

**Acceptance:** first run follows 02 §4.5; iOS install coach; persist status; weekly backup nudge with share-sheet export; update prompt when a new version is deployed.

### X2. Ambience and polish

**Needs:** P1, A1, D2. Time-of-day tint, weather layer, seasonal trees, growth transitions, Calm switch, reduced-motion path, bright-sun theme check. Acceptance: no measurable loss of pan and zoom smoothness; everything pauses when hidden.

### X3. Accessibility, performance and end-to-end pass

A fresh thread audits the whole app against 02 §6 and §7 (use the `design:accessibility-review` and `design:design-critique` skills), fixes what it finds, adds an end-to-end "season in the life" test, and files anything larger as follow-up work.

### S1. Sync server (Release 3)

**Owns:** `server/`, `src/services/sync/`. Scope in 03 §8. Acceptance: two browser profiles converge after offline edits on both; `docker compose up` plus `tailscale serve` instructions tested and written in `docs/self-hosting.md`.

## 4. Suggested thread allocation

| Thread | Packages, in order |
|---|---|
| 1 | F0, then P1, then P2, then U2 |
| 2 | A1, then X2 |
| 3 | C1 (three PRs), then D6 |
| 4 | D2, then U4 |
| 5 | D3, then U3, then U8 |
| 6 | D4, then U1, then U6 |
| 7 | D5, then U5, then D7 |
| 8 | Reviewer for all PRs (fresh agent per review), then U7, X1, X3 |

Threads 2 to 7 start when F0's second PR (the contract) has merged; they do not need to wait for F0's third PR unless they build UI.

## 5. What needs the owner

1. **One repository setting for the proper phone address:** Settings → Pages → Source "Deploy from a branch", branch `gh-pages`, folder `/ (root)`. Until then the raw.githack address works for looking, without installing.
2. **On first run in the app:** set the plot's location, confirm the starter layout (objects marked "Check me"), and choose soil type.
3. **A two-minute check on a real phone** of the first map PR's preview link (smoothness of pan and pinch).
4. Later, for Release 3: a machine on the tailnet to run the sync server.
