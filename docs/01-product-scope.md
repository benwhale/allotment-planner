# 01. Product scope

Status: agreed starting point for the build, 23 Dec 2026. Research behind every choice is in [`research/`](research/README.md).

## 1. What we are building

A personal, phone-first web app for planning and running one UK allotment plot. It joins three things that no existing tool joins (see research 01):

1. **An accurate, beautiful, to-scale map** of the plot that is pleasant to edit with a thumb.
2. **Live operating state per bed**: how wet it is (from local weather, manual watering and nearby tree roots), what condition the soil is in, what is growing, what is due.
3. **A planning engine that understands UK growing**: frost-anchored sowing and planting dates, succession, rotation, spacing, problems, and suggestions that use all of the above.

One user, one plot (the model allows more plots later). No account, no subscription, no cap on anything. The data belongs to the user and can be exported at any time.

### The user and the plot

- One experienced-enough hobby grower with a half plot of about 125 m² (roughly 15.2 m by 8.5 m).
- Existing layout: a fruit bed with one apple and two plum/gage trees along the north edge, nine 3 m by 1.2 m beds in a 3 by 3 grid with bark paths, a rhubarb bed, a strawberry bed, grass, and hedge on the east side. This ships as the editable starter layout in [`starter-plot.json`](starter-plot.json).
- The exact site and location are personal and are **never committed to this public repository**. Location is entered in the app's settings and stored only on the device.
- Uses the app in two settings: at home in winter (planning, on a sofa, later on a laptop) and at the plot in season (muddy hands, bright sun, patchy signal, one hand).

## 2. Product principles

These settle arguments during the build. When two conflict, the earlier one wins.

1. **Phone at the plot first.** Every operating action is at most two taps with no typing. Targets are at least 48 px, 56 px on the Today screen. Everything works offline.
2. **Never lose the user's data.** Local-first storage, persistent-storage request, one-tap full export, visible "last backup" age, and sync between the owner's devices.
3. **Always show the reason.** Every recommendation, warning and state shows its inputs in plain words: "Dry: 3 mm of rain in 9 days, and the apple tree takes about a fifth".
4. **The user's observation beats the model.** A soil check, a rain-gauge reading or an edited date always overrides a computed value, and the model carries on from the correction.
5. **Plans re-flow from what actually happened.** Logging "sown today" moves every later date. The app never leaves the user "behind".
6. **Short lists.** Today shows a handful of jobs that matter, each with a reason, each can be done, snoozed or dismissed. No "100 things this month".
7. **Defaults everywhere, all editable.** Adding a crop asks only "what" and "where". Everything else is pre-filled and overridable.
8. **The map is the reward.** The plot should look like a finely printed plan of the real place that happens to be alive, reflecting season, weather and time of day, without ever sacrificing accuracy or speed.
9. **UK by default.** Metric units, UK crop names and varieties, UK pests, UK frost behaviour.
10. **Honest about uncertainty.** Say "about". Show ranges for frost dates. Mark crop data that has not been reviewed.
11. **No-dig.** The plot is gardened without digging. Compost, manure, leaf mould and cut-down green manures go on top and worms take them in, so no job, tip or warning asks anyone to dig, fork over or rotavate a bed. Lifting a crop, planting a tree and drawing soil up around potatoes are not digging in this sense. A bed that was dug can still be recorded as dug, and one that is not kept no-dig can say so in its settings. It then gets no yearly top-up of compost, and still no job that asks for digging.

## 3. Requirements traceability

Every item in the owner's brief (R1 to R24) and later additions from the owner (R25 onwards), where it is designed, and which work package builds it (packages are defined in [`04-build-plan.md`](04-build-plan.md)). Nothing on this list may be dropped; a build thread that cannot deliver an item must say so in its PR.

| # | From the brief | What it means here | Design | Package |
|---|---|---|---|---|
| R1 | Visually map out the plot and the beds | To-scale map; rectangles, rotated rectangles, polygons and circles; paths, grass, boundary, north bearing | 02 §3, 03 §4 | M1, P1, P2 |
| R2 | Condition of the beds, manured etc. | Dated bed condition ledger: manure, compost, lime, mulch, green manure, dug/no-dig, covered, weeded, pH test; derived condition badges and rules | 02 §4.3, 03 §5.6 | D5, U3 |
| R3 | Track watering state | Per-bed daily soil-water balance, four plain states, "days until water needed" | 03 §5.3 | D3, U3, U4 |
| R4 | Use local weather for natural watering | Open-Meteo rain, ET0 and forecast for the plot's location; cached offline; rain-gauge override | 03 §5.2 | D2 |
| R5 | Mark beds as watered | One-tap "watered" per bed or for all thirsty beds; light, soak or number of cans | 02 §4.1, §4.3 | U4, U3 |
| R6 | Apple tree roots taking water etc. | Trees and hedges as map objects with canopy and root-influence zones that add water demand, rain interception and shade to overlapping beds | 03 §5.4 | D3, P1, P2 |
| R7 | Add plants | Plantings: crop, variety, bed, area or rows, method, dates; drawn at true spacing | 02 §4.2, 03 §4 | U1 |
| R8 | Succession sowing | Repeat sowings for a picking every N days, spaced by warmth, with automatic cut-off; follow-on crops; gap finder | 03 §5.5 | D4, U1, U6 |
| R9 | The space they need | Spacing engine: rows or blocks, plants per area, mature-spread drawing, per-planting override | 03 §5.5 | D4, U1 |
| R10 | When to sow and when to harvest | Event chain per planting resolved to real dates from frost dates, with harvest window | 03 §5.5 | D4, U5 |
| R11 | Varieties | Variety records override crop defaults (earliness, season, type, resistance); unlimited custom varieties; seed box | 03 §4 | C1, U1 |
| R12 | Problems | Pest, disease and disorder catalogue; weather- and calendar-driven alerts gated on what is planted; problem log per bed that feeds rotation | 02 §4.7, 03 §5.7 | C1, D6, U7 |
| R13 | Suggestions | "What could go here now", gap fillers, follow-on crops, rotation-aware and condition-aware, each with reasons | 02 §4.6, 03 §5.8 | D7, U6 |
| R14 | Structures and water butt placement | Shed, greenhouse, polytunnel, cold frame, compost bays, water butts, fruit cage, fences, taps; butts fill from a roof and track level; placement advice | 02 §3.4, 03 §5.9 | P2, D3, U8 |
| R15 | Rotation | Per-bed family history, years-since warnings with disease-specific gaps, a table of the whole plot with which bed suits which family next (no fixed template: 02 §4.7d), year-on-year ghost overlay | 03 §5.6 | D5, U5 |
| R16 | Sow indoors, plant out, harden off | Separate tasks in the chain with correct lead times; hardening-off start prompted 10 to 14 days before plant-out | 03 §5.5 | D4, U4 |
| R17 | When to sow directly | Direct-sow windows gated on soil temperature and frost | 03 §5.5 | D4, D2 |
| R18 | Last frost predicted | Median and "safe" last frost and first autumn frost computed from 30 years of local history, microclimate nudge, manual override, short-range frost alerts that learn the plot's own difference from a max-min thermometer | 03 §5.2 | D2, U4 |
| R19 | Graphics should be amazing | "Living Plot" art direction: the plot drawn from above as a printed plan that is alive, in flat inks, with growth stages, printed textures, flat shadows, and weather and time-of-day ambience | 02 §5 | A1, K1, P1, X2 |
| R20 | Usability superb, best in class | Phone-first IA, View and Edit modes, bottom sheets, quick-log, time scrubber, accessibility and outdoor mode | 02 | all U and P packages, X3 |
| R21 | Planning and operating made easy | Plan tab (timeline, calendar, rotation) and Today tab (jobs, water, harvest) over one model | 02 §2 | U4, U5 |
| R22 | Validate from a phone over Christmas | Static PWA auto-deployed from `main`, plus a preview link per PR | 03 §7 | F0 |
| R23 | Run on Tailscale in about a week | Same static build served from a home machine (H1, Release 1), after which sync between devices (S1) came to need no home machine | 03 §8 | H1, S1 |
| R24 | Independent review and autonomous merge | Reviewer agent separate from the author on every feature, all tests before every merge, squash merge | 04 §2 | process |
| R25 | Observe growth: when flowers start, how tall plants are | One-tap growth observations per planting (milestones such as first flower, pods filling, tops falling; height; "behind / on track / ahead"), prompted at the right time, with photos | 02 §4.9, 03 §4.3 | C1, D8, U9 |
| R26 | Predict when harvest starts and how long it lasts | A live harvest forecast per planting, refined by observations, warmth so far and actual pickings; cropping period ends are forecast and confirmed by "that was the last of it" | 02 §4.9, 03 §5.10 | D8, U9 |
| R27 | Suggest adjustments to the plan when something runs late (or early) | When a forecast drifts enough to collide with what follows, the app proposes concrete changes (shift the follow-on, hold a sowing, re-sow, swap crop, clear early), each with reasons, accepted or dismissed in one tap | 02 §4.9, 03 §5.10 | D8, U9 |
| R28 | Seed stock: manage what seed I have, what could be sown from it and what should be replaced | A seed box of packets with the year, sow-by date, how much is left and photos of the packet itself; "Sow now" lists what can be sown from seed in stock, now and in the coming weeks, for this plot's frost dates; "Replace" lists packets that are empty, too small for the plan, past their date or older than that crop's seed keeps, each with its reason; after a sowing from a packet the app asks how much is left | 02 §4.8, 03 §4.2, §5.11 | C1, U10 |
| R29 | A starter plan for the whole plot from a list of what I want to grow, based on previous crops, manure and the rest, and easy to tweak | "Draft my plan": pick crops and rough amounts; the app proposes which bed each goes in and when, from what grew where before, the manure, compost and lime ledger, soil problems, sun, tree and hedge competition and frost dates, with reasons for every placement; anything can be moved, resized, left out or locked; nothing becomes a planting until it is used, and that is one undo | 02 §4.10, 03 §4.6, §5.8 | D7, U5 |
| R30 | Parts of a bed with different crops, and crops that share the same ground, such as the three sisters | Side by side, each planting has its own part of the bed. Crops that grow among each other are plantings of their own too, each with its dates, spacing and harvest, set out round one another, and they move, resize and split as one | 02 §4.2, 03 §4.6 | D4, U1 |
| R31 | A choice of canes and other plant supports | Each planting has a support, by default the usual one for its crop, with how many canes it takes, a job to put it up in time and one to take it down, and its drawing on the map | 03 §4.6 | D4, U1, A1 |
| R32 | Draft a plan without the commitment of planting it: on a list ("will grow this, not sure where yet"), with a date, and sketched into the plot | A crop goes on the grow list in one tap and needs no bed. It can have a day, or a month if that is all the owner knows. From there it is sketched into a bed, with the beds that suit it at that time first and the reasons beside them. As long as nothing has been done it is only a plan: it can be moved, taken out of its bed again, or dropped | 02 §4.2, 03 §4.2, §4.6 | U1 |
| R33 | General jobs for the month that are worth including, checked against good sources | "This month" on Today: the upkeep that no crop, tree or bed asks for, such as checking the stores, cleaning the tools or collecting leaves. A job shows only in its season and if the plot has what it is about, four a month at most. None is ever overdue. Each says why, how, and which sources it comes from, and can be put off, hidden for good and brought back | 02 §4.1, 03 §5.8, research 09 §14 | U4 |

## 4. Scope by release

### Release 1: "Usable at Christmas" (target: within days)

Everything needed to map the plot, plant it, and see correct state on a phone.

- App shell, four tabs, settings, export and import, PWA install.
- Plot map in View mode with the starter layout, Living Plot rendering, bed sheet.
- Edit mode: add, move, resize, rotate and delete beds, paths, trees and structures; numeric entry; undo.
- Crop library (about 100 crops, key varieties, problems) and custom crops and varieties.
- Plantings with spacing, succession and the full task chain.
- Weather, frost dates, per-bed water state with tree competition, mark-as-watered.
- Bed condition ledger and rotation warnings.
- Today screen and a first Plan timeline.
- Update prompt, storage-persistence status and "last backup" age.
- A script and instructions to serve the same build at home over Tailscale (data moves by export and import until sync exists).
- Added on 23 Dec at the owner's request, built straight after the core packages they depend on: **seed stock** (R28: what is in the seed box, what can be sown from it, what to replace) and **Draft my plan** (R29: a starter plan for the whole plot from a list of crops, with reasons, easy to change).

### Release 2: "Best in class"

- Time scrubber, map overlays (moisture, rotation, condition, sun, days to harvest, gaps).
- Suggestions for a single bed and the gap finder (the scoring they share with Draft my plan arrives in Release 1).
- Growth observations, live harvest forecasts and suggested plan adjustments.
- Problem alerts (blight, frost, carrot fly windows and so on) and problem logging with photos.
- Journal: harvest log with totals, notes, photos.
- Water butts with level tracking and placement advice; sun and shade estimate.
- Ambience (weather, time of day, seasons), onboarding, outdoor "bright sun" theme, accessibility pass.

### Release 3: "Lives at home"

- Sync, so that phone and PC share data (S1, 03 §8).
- Printable plan and sowing calendar. The jobs of a month can be printed already: "Sheet for the shed" (02 §4.1).
- Notifications for frost and watering once installed. (Dated jobs can ring already, through the phone's own calendar: 02 §4.7e.)

### Not in scope (for now)

- Multiple users, sharing, social features, accounts.
- A marketplace or seed ordering.
- Photo-based plant identification or AI chat. (The architecture leaves room; nothing depends on it.)
- Native apps. The PWA is the app.
- Copying text from the RHS or other copyrighted sources. Crop data is hand-curated in our own words, with source links.

## 5. Assumptions made while the owner was away

All are reversible and editable in the app.

| Assumption | Why | How to change |
|---|---|---|
| Plot is about 15.2 m by 8.5 m with the layout read from the owner's screenshot | Owner said the screenshot is "roughly" right | Edit mode on the Plot tab |
| North is up on the starter layout | Owner thinks so | Plot settings, north bearing |
| The dark strip on the east side and both east corner blocks are hedge; a stump sits in the north-east block | Owner said "hedge and a tree stump" without saying which is which | Select the object, change its type or delete it |
| Soil is a loam improved with compost; beds are open ground, not raised | Typical for a long-worked allotment | Per-bed soil setting |
| Apple tree is semi-vigorous (canopy radius 2 m); plum trees 1.5 m | Not stated | Drag the canopy or pick a rootstock |
| Watering is by can from a trough | Typical allotment rule | Settings, watering method |
| No shed, greenhouse or water butt yet | None in the screenshot | Add in Edit mode |
| Location is set by the user on first run; no location is baked in | Privacy in a public repository | Settings, location |
