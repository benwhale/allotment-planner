# 05. Requirements register

Status: drawn from research 01 to 10 on 23 Dec 2026. Research 11 onward (what makes apps exceptional, map and game craft, recovered sources) is not yet folded in; see the placeholder at the end of section 3.

The owner's brief gave us R1 to R27 ([`01-product-scope.md`](01-product-scope.md) §3). This document adds what growers, app reviewers, other tools and the growing year itself say a planner needs, checks each need against the plan, and says which build package delivers it. Nothing here overrides the brief: where a row refines a brief item it names it.

## 0. How to read this

**Ids.** Capability requirements carry on from the brief as R28 onward (section 2). Detailed requirements have an area prefix and a number, for example `WAT-06` (section 3). Ids are stable: a row that is dropped keeps its number and is marked withdrawn.

**Evidence.** Each row names the research candidates it came from. The letter says which file:

| Prefix | Source | What it is |
|---|---|---|
| A1 to A74 | [`research/06-app-review-mining.md`](research/06-app-review-mining.md) | Needs voiced in 15,192 reviews of 62 gardening apps |
| G1 to G76 | [`research/07-grower-communities.md`](research/07-grower-communities.md) | Needs from UK allotment forum threads, blogs and record-keeping templates |
| F1 to F108 | [`research/08-feature-teardown.md`](research/08-feature-teardown.md) | Capabilities seen in other tools, with who does each best |
| Y1 to Y92 | [`research/09-the-allotment-year.md`](research/09-the-allotment-year.md) | Jobs the growing year demands that the brief does not mention |
| H1 to H31 | [`research/10-growth-stages-and-harvest-prediction.md`](research/10-growth-stages-and-harvest-prediction.md) | Growth stages, harvest prediction and plan adjustment |
| R1 to R27 | [`01-product-scope.md`](01-product-scope.md) | The brief |

Evidence strength differs. A and G rows are what growers say in their own words. F rows show that something can be built and is valued. Y rows mostly rest on horticultural sources and on our own synthesis of what follows for an app, so a Y row with no A or G beside it is marked "inferred need" where that matters to the priority.

**Priority.**

| Word | Meaning |
|---|---|
| Must | Release 1, the build now under way |
| Should | Release 2 |
| Could | Release 3, or earlier when a thread is in the area anyway |
| Won't | Left out on purpose; the row gives the reason |

**Status against the plan** (docs 01 to 04 as they stood when this was written).

| Word | Meaning |
|---|---|
| Covered | The plan as written already delivers it; the row is here so that evidence and acceptance can be traced |
| Extends | An existing package needs the stated addition (section 5.1) |
| New | It needs one of the new packages in section 5.2 |

**Package** ids are those of [`04-build-plan.md`](04-build-plan.md), plus the new ones defined in section 5.2: D9, U10 to U16.

## 1. Summary

(to come)

## 2. New capability requirements (R28 onward)

(to come)

## 3. Detailed requirements by area

Columns: id, requirement, evidence, priority, status against the plan, package, release. Section 0 explains the words.

### 3.1 MAP: Plot map and editing

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| MAP-01 | The whole plot is drawn to scale and fits one phone screen on opening, with every bed visible at once. Beds can be rectangles, rotated rectangles, L-shapes, circles and free polygons, sized in whole centimetres. | A29, A30, F1; R1 | Must | Covered | M1, P1, P2 | 1 |
| MAP-02 | Any object's size, position and rotation can be typed as numbers. Lengths show in metres, centimetres or feet. | F2, A31; R1 | Must | Covered | P2, F0 | 1 |
| MAP-03 | A usable map exists within two minutes of first opening: the app starts from a ready layout (the starter plot, a half plot, a full plot or blank), and a run of identical beds is made in one action. | G41, A29; R1 | Must | Covered | X1, P2 | 1 |
| MAP-04 | Nothing on the map moves in View mode. Layout changes happen only in Edit mode, an object can be locked, and the object tapped is the object edited. | A37, F5; R20 | Must | Covered | M1, P2 | 1 |
| MAP-05 | Every layout edit and every log entry can be undone, including after the app has been closed. A delete is taken back from a toast, not confirmed by a dialog. | F10, A37 | Must | Covered | F0, P2 | 1 |
| MAP-06 | Things deleted in the last 30 days are listed in Settings and can be restored from there. | F107 | Should | Extends | F0 | 2 |
| MAP-07 | Resizing, moving or turning a bed keeps what is planted in it. A planting that no longer fits is flagged for checking and never silently dropped. | A32 | Must | Covered | F0, P2, U1 | 1 |
| MAP-08 | Removing a bed, area, tree or structure that has plantings or logs retires it from that date instead of deleting it, so past maps, rotation history and records survive a change of layout. The editor asks 'Remove from today, keep its history' or 'It was never there'. | F39, G44, A47, F99 | Should | Extends | F0, P2, U2 | 2 |
| MAP-09 | When ground is laid out afresh, a new bed inherits the rotation and soil-disease history of retired beds whose ground it overlaps, and the warning says which old bed it came from. | F39 | Could | Extends | D5 | 3 |
| MAP-10 | Layers can be switched on the map (natural, moisture, rotation, soil, sun, harvest, gaps), one at a time, each with a legend and a second channel besides colour. | F6; R20 | Should | Covered | U2 | 2 |
| MAP-11 | A date scrubber shows the plot on any past or future date with crops at the right growth stage. Past years stay viewable for good and nothing resets in January. | F17, A41, A47, F99, G42, G44 | Should | Covered | U2 | 2 |
| MAP-12 | The map shows what is in every bed and row at true spacing, so a lost label does not matter. Bed labels never cover a neighbouring bed and stay readable zoomed out and in bright sun; crops can be told apart without reading small text. | A39, G40 | Must | Covered | M1, P1, A1, U1 | 1 |
| MAP-13 | The structure list covers what an allotment has: shed, greenhouse, polytunnel, cold frame, compost bay, water butt, tap or trough, fruit cage, path, fence, hedge, tree, stump, bench, gate and pond. | F7, A35, G49; R14 | Must | Covered | P2, A1 | 1 |
| MAP-14 | A Sun layer shows shade by season from trees, the hedge and structures, and suggestions prefer shade-tolerant crops for dim beds. | Y84, G50; R6 | Should | Covered | U8, D7 | 2 |
| MAP-15 | The map has a compass and knows each crop's height. Placing a short crop where a taller planting to its south will shade it raises a caution with the reason. | A36, F13, G50 | Could | Extends | D7, U1 | 3 |
| MAP-16 | Several objects or plantings can be selected and moved, copied or deleted together, and a bed can be duplicated with its contents. | A38, F11 | Could | Extends | P2, U1 | 3 |
| MAP-17 | Editor conveniences: a measure tool between two tapped points, shifting everything by a typed offset when the plot's size is corrected, and row handles that snap to the next row at the right spacing. | F3, F12, F20 | Could | Extends | P2, U1 | 3 |
| MAP-18 | The plot can be traced over an overhead photo or sketch that stays on the device. | F4 | Could | Extends | P2 | 3 |
| MAP-19 | Pots, grow bags and troughs at the plot are growing spaces with their own size and soil depth, can be moved, and have their own water state. | A40, F15 | Could | Extends | P2, D3 | 3 |

### 3.2 BED: Soil and bed condition

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| BED-01 | Each bed has a dated ledger of treatments (manure, compost, leaf mould, lime, fertiliser or feed, mulch, green manure, dug or forked, weeded, covered, pH test with its value). One tap logs one today; amount, material and date are optional. | A54, G47, F68, F70; R2 | Must | Covered | U3, D5 | 1 |
| BED-02 | The bed sheet shows when each treatment was last done as badges ('Manured Nov 26'), and the Soil layer shows the same across the map. | A54, G47; R2 | Must | Covered | U3, D5, U2 | 1 |
| BED-03 | Rules warn at the moment of choosing a crop or logging a treatment: no fresh manure before carrots and parsnips, no lime with potatoes or within three months of manure, lime before brassicas where pH is low. Each warning gives its reason. | F69; R2 | Must | Covered | D5, U1, U3 | 1 |
| BED-04 | A manure or compost delivery records its source and whether a bean test passed. Untested or failed manure raises a caution on beds going to beans, peas, potatoes, tomatoes, carrots, parsnips and lettuce, and damage logged later can be traced to the batch. | Y37 | Should | Extends | U3, D5 | 2 |
| BED-05 | Amounts can be entered as barrow loads or bags as well as litres, and the app converts, so the lifting can be planned. | Y39 | Could | Extends | U3 | 3 |
| BED-06 | A bed can be marked sheltered, normal or exposed and the plot as a frost pocket, average or sheltered. These feed frost warnings, staking jobs and crop suggestions, and the reason line says so. | Y85 | Should | Extends | D6, D7 | 2 |
| BED-07 | Feeding is logged per bed or planting and prompted per crop at the right stage and rhythm (for example high potash from the first flower buds), only for crops and containers that need it. | G48, Y35, A54 | Should | New | D9 | 2 |
| BED-08 | A bed that will be empty going into winter raises one prompt to choose a cover (green manure by October, cardboard and compost, a mulch, or a sheet), and the choice is logged in the ledger. | Y81; R2 | Should | Extends | D5, U4 | 2 |
| BED-09 | Green manures are plantings with a sowing window, a cut-down job before flowering and a four-week wait before the next crop, and their family counts in the rotation. | Y36; R15 | Should | Extends | C1, D4 | 2 |

### 3.3 WAT: Water

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| WAT-01 | Each bed has a daily water balance from observed rain, forecast rain and evaporation against the crop's need, shown as four plain states with the days until water is needed. | F59, A24, G33; R3, R4 | Must | Covered | D3, U3 | 1 |
| WAT-02 | Rain counts as watering automatically. Beds under a rain-blocking cover get none; fleece and mesh let rain through. | F64, A24, Y56; R4 | Must | Covered | D3 | 1 |
| WAT-03 | The verdict gives an amount in litres and in cans of the owner's can size, and one line says why with the numbers (rain in the last days, rain expected, roots nearby, soil check). Advice favours a deep soak less often. | F60, F61, A24, G33, Y61 | Must | Covered | D3, U3, U4 | 1 |
| WAT-04 | Today shows the total for the visit in cans across the thirsty beds. | Y61, G35 | Must | Extends | U4 | 1 |
| WAT-05 | The thirsty beds are listed in a sensible walking order from the tap, trough or butt. | Y61 | Could | Extends | U4 | 3 |
| WAT-06 | 'I only have time or water for N cans' shares them out: seed drills, seedlings, new transplants, pots and covered beds first; then crops that must never dry out; then crops at their critical stage; established onions, garlic and trees last. The list says what was left out and why. | Y62, G36 | Should | Extends | D3, U4 | 2 |
| WAT-07 | Watering is prompted at each crop's critical stage (peas and beans at flowering and two weeks later, potatoes when tubers are marble sized, cabbages hearting), from the logged milestone where there is one, and the app says when to stop (onions once the bulbs have swelled). | Y63, H13, F59 | Should | Extends | D3, D8, C1 | 2 |
| WAT-08 | One action marks one bed, a chosen group or every thirsty bed as watered, with an optional amount, and can be undone. | A23, F62; R5 | Must | Covered | U4, U3 | 1 |
| WAT-09 | 'I checked: wet, moist or dry' corrects the bed's estimate at once and the model carries on from it. | F63 | Must | Covered | U3, D3 | 1 |
| WAT-10 | A bed that soil checks keep finding wetter or drier than the estimate learns a drying factor. The bed sheet shows it in words ('dries about a fifth faster than the model') and it can be reset. | A27, F63 | Should | Extends | D3, U3 | 2 |
| WAT-11 | A rain-gauge reading, or 'more or less fell here than that', corrects the rain record for every bed. | A25; R4 | Must | Covered | D2, U3 | 1 |
| WAT-12 | Each bed shows when it last had water and from what (rain or the owner), not only when it is next due. | A26 | Must | Covered | U3 | 1 |
| WAT-13 | Tree and hedge roots raise the demand of nearby beds, shade lowers it, and walls, sheds and hedges cast a dry strip. The bed's reason line names the tree or hedge and its share. | F65, G34, Y86; R6 | Must | Covered | D3 | 1 |
| WAT-14 | Mulch is recorded per bed and reduces evaporation in the model. | G39 | Must | Covered | D3, U3 | 1 |
| WAT-15 | After rain or a soak the app prompts once to mulch a bare bed that is carrying a thirsty crop. | Y67 | Could | New | D9 | 3 |
| WAT-16 | The site's water facts are recorded: where the tap, trough and butts are, the months the mains is off, and the hose rule. A 'cans only' or hosepipe-ban switch with dates makes every watering suggestion fit the rule in force, and advice in the off months assumes stored water only. | Y60, Y64, G35 | Should | New | U14, U4 | 2 |
| WAT-17 | Beds on drip, soaker hose or a timer can be marked as irrigated and raise no watering jobs. | A28 | Could | Extends | D3, U3 | 3 |
| WAT-18 | When a watering verdict has changed since it was last seen, the app says so and why ('forecast revised: Thursday's rain has gone'). | F66 | Could | Extends | U4 | 3 |
| WAT-19 | A water butt's level is estimated from roof area and rain and falls when watering is logged from it. | F67; R14 | Should | Covered | U8, D3 | 2 |

### 3.4 WX: Weather and frost

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| WX-01 | Sowing, planting and harvest dates come from the plot's own frost dates worked out from local history, never from a zone. The screen says where a date came from and how sure it is. The frost dates can be overridden and everything recalculates. | A7, A8, F26, G18; R10, R18 | Must | Covered | D2, D4 | 1 |
| WX-02 | 'Sow now' advice is held back by soil temperature at sowing depth and by frost risk, with a 'wait' reason, so the app warns off sowing or planting out too early for this plot. | F27, F58, G21; R17 | Must | Covered | D4, D2 | 1 |
| WX-03 | Frost warnings name the tender plantings that are out or hardening off and give the action (fleece, bring in). | G29, F55; R18 | Must | Covered | U4, D2 | 1 |
| WX-04 | Forecast and recent weather show their source and age ('updated 5 h ago'). | F57 | Must | Covered | D2, U4 | 1 |
| WX-05 | Observed daily weather (rain, minimum and maximum temperature) is kept for good, not only for 92 days, and is shown beside journal entries for that day. | G32, F57 | Should | Extends | D2, U7 | 2 |
| WX-06 | The plot's last spring frost and first autumn frost are recorded each year from the weather record without effort, and can be corrected by the owner ('frost on the plot this morning'). | G30, G51 | Should | Extends | D2, U13 | 2 |
| WX-07 | Other weather flags carry an action: heat (shade, water), strong wind (stake, check nets), a dry spell, heavy rain and hail. | F56; R12 | Should | Covered | D6 | 2 |
| WX-08 | Winter jobs are held back when the ground is frozen or waterlogged, and hoeing is suggested on dry, warm days. | Y9 | Should | New | D9 | 2 |

### 3.5 CROP: Crop and variety data

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| CROP-01 | Crop names, terms and units are UK ones (aubergine, courgette, swede; metres, Celsius, millimetres of rain). Other names are found by search (zucchini finds courgette), and search is offered wherever a crop, variety or problem is picked. | A6, A31, A69 | Must | Covered | C1, F0 | 1 |
| CROP-02 | The owner can add any crop with its own spacing and timings. It then behaves like a built-in crop on the map, calendar and forecasts. There is no cap on crops, varieties or entries. | A1, F22; R7 | Must | Covered | C1 | 1 |
| CROP-03 | Every planting can carry a named variety. Two varieties of one crop in a bed stay distinct on the map, in lists and in history, and a variety's own days to harvest, harvest dates, spacing, height and hardiness are used by schedules and forecasts. | A2, A3, F19; R11 | Must | Covered | C1, U1 | 1 |
| CROP-04 | Adding a variety starts from the crop's defaults and needs only a name. Nothing else is asked unless it differs. | A4 | Must | Extends | C1 | 1 |
| CROP-05 | Each crop page shows family, sun, hardiness, spacing, water and feed needs, readiness signs, problems, varieties and sources, in our own words written for that crop, with the source named and unreviewed values marked. No generated filler and no chatbot. | F24, A71; R12 | Must | Covered | C1 | 1 |
| CROP-06 | The crop list can be filtered by 'can sow, plant or harvest this month', frost hardy and shade tolerant. | F33 | Should | Extends | C1 | 2 |
| CROP-07 | Perennials, fruit, herbs, flowers for cutting and green manures are first-class crops with their own sowing, pinching and picking jobs. The catalogue includes the common allotment flowers and herbs. | A60, F25, Y87 | Should | Extends | C1 | 2 |
| CROP-08 | Each crop method stores the stages a grower can see, in order, with prompts, durations as ranges, the unit (days or degree days) and what drives it. Each crop stores its harvest style, usual run, what ends it, picking rhythm and how long it holds once ready. Values carry source and quality, and unreviewed ones widen forecasts. | H1, H14, H31, F75; R25, R26 | Should | Covered | C1, D8 | 2 |
| CROP-09 | Each crop also stores how long its seed keeps, typical yield per plant or metre as a wide range, how it stores and for how long, and minutes per job, all marked unreviewed until checked against a named source. | Y24, Y44, Y46, Y10 | Should | Extends | C1 | 2 |
| CROP-10 | A planting wholly under a cloche, cold frame, tunnel or greenhouse has its sowing and planting windows moved earlier by an editable number of weeks, its bed counts as rain-free and warmer, and the dated chain says why. | A9, F8, Y56 | Should | Extends | D4, U8 | 2 |
| CROP-11 | Companion and conflict notes appear only for pairs with evidence, each with its source and reason, drawn between the two neighbours, and can be switched off. | A61, F43, F44 | Could | Extends | C1, U1 | 3 |

### 3.6 SEED: Seed box and buying

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| SEED-01 | A seed box lists the packets owned: crop, variety, supplier, the year packed or bought, the sow-by date, and how much is left as full, most, some or empty (a count is optional). | A57, G62, F89, Y24; R11 | Must | Extends | C1 | 1 |
| SEED-02 | A seed is entered once. Adding a packet needs only a crop and a variety name, and wherever a variety is picked for a planting the packets in the box come first and the sowing remembers which packet it came from. | A59, A58 | Must | Extends | C1, U1 | 1 |
| SEED-03 | Each packet shows an estimate of how viable it still is, from the crop's seed life and the packet year. Old packets are flagged 'test before relying on it', never declared dead; one-year seed (onion, parsnip) is flagged to buy fresh; and a prompt to test old seed on damp paper appears a few weeks before that packet's first sowing date. | F90, G63, Y24, Y27 | Should | New | U10 | 2 |
| SEED-04 | Logging a sowing from a packet offers to step its stock down, and how well it came up (sown, germinated) is kept against the packet and shown next to its viability estimate. | F91, G63, Y20 | Should | New | U10 | 2 |
| SEED-05 | The crop picker and the 'what can I sow now' view can be limited to seeds in the box. | F92, A58 | Should | Extends | C1, U5 | 2 |
| SEED-06 | Seeds can be viewed by sowing month ('sow this month from your box'), with repeat sowings moving on, and Today reminds once when a packet's sowing window opens and nothing in the plan uses it. | G64, G19 | Should | New | U10 | 2 |
| SEED-07 | The plan produces a shopping list: the seed, sets, tubers, cloves and plants the plan needs, minus what is in the box, with how much of each. It can be copied out as text. | A58, F93, Y25, G16 | Should | New | U10 | 2 |
| SEED-08 | Seed potatoes, onion sets and garlic cloves are counted from planned row length and spacing, and the owner can enter how many come in a bag. | Y26, G43 | Should | New | U10 | 2 |
| SEED-09 | Buying windows are prompted once each and only for what the plan needs: seed in November, seed potatoes in January, sets and garlic before planting, bare-root fruit and strawberry runners in September to October. | Y12 | Should | New | U10 | 2 |
| SEED-10 | When the seed order is drawn up, each variety shows last season's verdict and current stock side by side. | G16, A5 | Should | New | U10, U13 | 2 |
| SEED-11 | A variety can be marked F1 or open pollinated, saved seed is recorded as its own packet with the year and a note on crops that cross, and spare seed can be listed for a swap. | Y29, G65 | Could | New | U10 | 3 |

### 3.7 SOW: Raising plants: indoor sowing, nursery space, potting on, hardening off

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| SOW-01 | Each planting has separate dated steps with the right lead times: sow indoors, prick out, harden off, plant out, or sow direct. | A10, F29, G6; R16 | Must | Covered | D4, U1 | 1 |
| SOW-02 | The actual date of any step can be recorded, back-dated or corrected later. It replaces the planned date for scheduling, and the plan and the record both stay visible. | A12, G8 | Must | Covered | U1, D4 | 1 |
| SOW-03 | Completing a step late or early moves every later step and job for that planting, and only what depends on it. | A13, F31, F53, F28; R27 | Must | Covered | D4 | 1 |
| SOW-04 | Seedlings in trays and pots are tracked before they have a bed, and planting out moves the same record to a bed with nothing entered twice. | A11, G5 | Must | Covered | U1 | 1 |
| SOW-05 | A sowing batch records where it is being raised (windowsill, propagator, greenhouse, cold frame, outside), its container (tray, modules with cell count, pots with size) and how many. | G5, Y15, F16, F35 | Should | New | U11 | 2 |
| SOW-06 | A nursery list shows every batch that is away from its bed with its stage, count, place and next job, and how many spares are left after planting out. | Y15, Y23, A11, F16 | Should | New | U11 | 2 |
| SOW-07 | The owner states how many trays each raising place holds and whether it is heated. The plan shows trays needed per place per week and warns before a sowing that will not fit; crops needing bottom heat are booked into heated space first. | Y16, Y22, G27 | Should | New | U11 | 2 |
| SOW-08 | Potting-on jobs appear at the right stage, and reporting 'leggy' gives the cure (more light, cooler, plant deeper up to the seed leaves). | Y17, F29 | Should | New | U11 | 2 |
| SOW-09 | Hardening off is a day-by-day plan over two to three weeks, shorter for hardy crops and with a cold frame. It reacts to the forecast and raises a frost alert for trays left out. | Y18, G31; R16 | Should | New | U11 | 2 |
| SOW-10 | Counts are kept through the stages (sown, came up, planted out) to show germination and losses, and one tap logs 'up' with roughly how many. | G7, Y20 | Should | New | U11 | 2 |
| SOW-11 | The app says how many modules to sow for the plants needed, with seeds per module for multisown crops and a margin for failures, and suggests a few spares for crops that often fail or get eaten. | Y19, G28, F35 | Should | New | U11 | 2 |
| SOW-12 | When seedlings will be ready before their bed is free, or before frost risk has passed, the app says so early and offers pot on, hold, or clear the bed early. | Y21, H19; R27 | Should | Covered | D8, U9 | 2 |
| SOW-13 | A direct sowing that is overdue to come up is flagged with the days since sowing and a choice of re-sow or wait, with the last date a re-sow is still worth it. | A14, H7; R25 | Should | Covered | D8, U9 | 2 |
| SOW-14 | Chitting is tracked as a batch: trays set up from late January, about four to six weeks, ready when sprouts are about 5 cm. | Y28 | Could | New | U11 | 3 |

### 3.8 PLAN: Planning, succession, rotation, gaps and gluts

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| PLAN-01 | A timeline shows only the owner's plantings with every stage, grouped by bed or by crop, and stays readable at 390 px wide with nine beds and twenty plantings. | A18, F30; R21 | Must | Covered | U5 | 1 |
| PLAN-02 | Plans work at week or month grain: each step is a window, not a fixed day, and is worded that way ('mid April'). | G10 | Must | Covered | D4, U5 | 1 |
| PLAN-03 | Changing the plan is cheap: a planned crop is moved to another bed, swapped or re-dated in seconds, with undo. | G9, F30 | Must | Covered | U1, U5 | 1 |
| PLAN-04 | 'What can I sow now' sorts crops into still time, getting tight, overwinters and not yet, and answers 'is it too late for this?' with the latest sensible date and an alternative that still fits. | F32, G20, G19, H20 | Must | Extends | U5 | 1 |
| PLAN-05 | A succession is made as a series in one action ('every n weeks, k times'). It stops at the last viable date, is shown and moved as a linked group, each sowing has its own quantity and dates, and the next sowing is prompted when due. | A42, F34, F35, G23; R8 | Must | Covered | D4, U1 | 1 |
| PLAN-06 | A bed holds a sequence of crops through the year, and the app shows when each bed comes free and what is lined up to follow. | A41, G26, G42 | Must | Covered | U5, U1 | 1 |
| PLAN-07 | When a crop is due to finish, 'Out yet?' shows what is queued for the space, and one tap frees the bed. A bed counts as free only after the crop's last harvest. | F36, A17 | Should | Covered | D8, U9 | 2 |
| PLAN-08 | When a crop finishes or a bed has a free window of three weeks or more, the app suggests what could go there given the date, rotation, condition and seeds owned, each with reasons; a Gaps view lists every such window across the year. | A43, F37, G24; R13, R8 | Should | Covered | D7, U6 | 2 |
| PLAN-09 | Late-season and overwintering sowings are first-class. Autumn methods exist for the crops that have them, they are prompted as firmly as spring ones, and they carry into the next year's plan without being flagged as the wrong time. | A44, G22, F38 | Must | Covered | C1, D4 | 1 |
| PLAN-10 | Rotation is checked from what actually grew where: by family and years since, shown at the moment of placing with the reason, weaker for older years, and it can be overridden. No fixed scheme is forced, and odd crop mixes work. | A45, G45, F40; R15 | Must | Covered | D5, U1 | 1 |
| PLAN-11 | Earlier years' crops can be back-filled quickly, a crop or family per bed per year, so rotation warnings are right in the first season. A back-filled entry counts for rotation and past maps and raises no jobs. | A45, F41 | Must | Extends | U5 | 1 |
| PLAN-12 | How many years each family should stay away can be adjusted, and a single rotation warning can be dismissed for good. | F42 | Could | Extends | D5, U5 | 3 |
| PLAN-13 | Next year's plan starts from this year: layout, structures, perennials and overwintering crops carry on, and an optional three or four year template suggests where each family group moves. Nothing is copied by hand. | A46, F98, F38, F99 | Must | Covered | D5, U5 | 1 |
| PLAN-14 | Two crops can share ground and time on purpose (intercropping, a catch crop under a tall crop) without a false clash or a wrong free-space figure. | A34, F21 | Should | Extends | U1, D4 | 2 |
| PLAN-15 | The summary card and the map say how many plants fit the chosen space at the chosen spacing, by rows or by block. Spacing can be changed per planting, and a grid of squares is never forced. | A33, G43, F18, F19; R9 | Must | Covered | D4, U1 | 1 |
| PLAN-16 | A workload view shows the hours the plan needs each week against the hours the owner has, and flags overloaded weeks (typically May and June) before the plan is committed. | Y74, G68 | Should | New | D9 | 2 |
| PLAN-17 | Each crop is sized to the household. The planting card says about how long a planting will feed them, and next year's suggested quantity follows last year's verdict (too little, about right, too much). | G25, Y46 | Should | New | U12, U1 | 2 |
| PLAN-18 | The plan can leave the app: the map, sowing calendar, job list and plant list print or save as PDF for the shed, key dates export as a calendar file, and a read-only image or text summary can be shared. | A63, G74, F102, F103, A68 | Could | Extends | U5 | 3 |

### 3.9 TODAY: Jobs, reminders and time

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| TODAY-01 | One screen answers 'what needs doing now' across all beds. Jobs come from the plan and the plot by a catalogue of rules (never a generic monthly list, never generated text), are sorted by urgency, capped to a handful with the rest behind 'Show more', and each has a one-line reason. | A19, F45, F46, G67; R21 | Must | Covered | U4, D4 | 1 |
| TODAY-02 | A job can be done, snoozed ('not yet', it returns in a few days) or dismissed without pretending it was done. The completion date can be changed. | A20, F49, F52 | Must | Covered | U4 | 1 |
| TODAY-03 | Completing a job records it as a dated fact against the bed or planting, so the diary builds itself. | A52, F52, G1 | Must | Covered | U4, U7 | 1 |
| TODAY-04 | Today has an 'all done for today' state, and a correct 'nothing needs doing' counts as done. | F47 | Must | Extends | U4 | 1 |
| TODAY-05 | A kind of job or advice can be turned off for good ('not relevant to me'), for one rule or for one rule and crop, and turned back on in Settings. | A21, F49, G76, A61 | Should | Extends | U4 | 2 |
| TODAY-06 | A planting can be set to 'just keep a record', so it raises no prompts or forecasts, and every job carries a short 'why' and 'how' for those who want it. | F106, G76 | Should | Extends | U1, U4 | 2 |
| TODAY-07 | A treatment or log entry can be applied to several beds or plantings in one step. | G3, A23 | Should | Extends | U3, U7 | 2 |
| TODAY-08 | Care jobs beyond sowing and harvest come from what is on the plot: crop training tied to the stage the grower has logged (earth up, pinch out, side-shoot, stake, blanch), protection on and off (including opening fruit covers at flowering for pollinators), structure and kit care (wash the greenhouse, clean canes), ventilation on sunny days, netting checks, paths, edges and grass. Jobs that belong to a time of day say so. | Y1, Y8, Y11, Y53, Y57, Y58, Y82, G59, F9, F48, H13 | Should | New | D9 | 2 |
| TODAY-09 | Recurring yearly jobs are entered once and return each year, with weekly, monthly or yearly repeats. | A51, F50 | Must | Covered | U4 | 1 |
| TODAY-10 | The owner's own jobs can attach to the plot, a bed, a structure, a tree or a planting, repeat every n days, be limited to chosen months, and carry a duration. | F50, Y14, F9 | Should | Extends | U4 | 2 |
| TODAY-11 | 'I have 30 minutes' returns the jobs that matter most, ranked by what is lost if they wait, fitted to the time. Every job has an estimated duration. | Y10, G68, G36 | Should | New | D9, U4 | 2 |
| TODAY-12 | After time away or a gap in use, Today shows a catch-up list in priority order. Jobs whose moment has passed are dropped or merged with a line saying so, never shown as a wall of overdue items. | Y66, G4 | Should | New | D9, U4 | 2 |
| TODAY-13 | A short 'bring next time' list and quick jobs can be captured at the plot in one line. | G66 | Should | Extends | U4 | 2 |
| TODAY-14 | The owner can add rules of their own with a trigger relative to last frost, first frost, a stage or a date. | F51 | Could | New | D9 | 3 |
| TODAY-15 | Notifications, when they exist, name the crop and the job: at most a digest a couple of times a week plus frost alerts. Nothing promotional, nothing out of season, no 'open the app' pings. | A22, F54 | Could | Extends | S1 | 3 |
| TODAY-16 | Heavy jobs (digging, barrowing, many cans) are flagged and can be split across visits, and days with any log count as visits so real hours per season can be estimated. | Y90, Y75 | Could | New | D9 | 3 |

### 3.10 OBS: Observations, forecasts and plan adjustments

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| OBS-01 | A milestone or a first (first flower, first picking, last picking) is logged in one tap from the planting row, a job or the map, dated today by default and editable. | H2, G51; R25 | Should | Covered | U9 | 2 |
| OBS-02 | Prompts ask at the right time ('Are the broad beans flowering yet?') with Yes, Not yet and Skip. 'Not yet' is recorded and moves the forecast on. At most one prompt per planting per week and two a day, only inside the expected window, and never a leaf count or stage code. | F76, H29, A15; R25 | Should | Covered | D8, U9 | 2 |
| OBS-03 | The harvest forecast is a window with a likely week and a confidence word, recounted from the latest thing seen, and it gives the reason for any shift. Warm-season crops are counted in warmth from this season's weather and forecast; day-length and overwintered crops on the calendar. | H3, H4, H5, F78, F79, A16; R26 | Should | Covered | D8, U9 | 2 |
| OBS-04 | Each crop has a readiness test in plain words with Not yet, Nearly and Ready, prompted when the window opens. The answer overrides the model, and crops that spoil fast say how long they hold. | H6, H28, G60, Y41 | Should | Covered | C1, D8, U9 | 2 |
| OBS-05 | Crop-specific countdowns exist where a visible stage predicts harvest: sweetcorn from silks, squash from fruit set with a last date to ripen, onions from tops falling, garlic from leaf browning, potatoes from flowering and die-back, strawberries from first flower, legumes from first flowers. | H8, H9, H10, H11, H12, H13, H24 | Should | Covered | C1, D8 | 2 |
| OBS-06 | Optional extras that shift the forecast: a three-way progress tap (behind, on track, ahead), coarse height on crops where height says something, and a dated photo kept on the planting's timeline. | H16, H30, F77 | Should | Covered | D8, U9 | 2 |
| OBS-07 | When a crop runs late or early the app says so once and names the most likely cause from weather, water, shade, a check at planting out, or day length. | H17 | Should | Covered | D8, U9 | 2 |
| OBS-08 | When a forecast moves a bed's free date by more than a week and something depends on it, the app proposes a change with reasons: hold and pot on, interplant, part-clear, another bed, switch crop, green manure, bring forward or a catch crop. Nothing is applied without acceptance, and accepting can be undone. | H18, H19, F80; R27 | Should | Covered | D8, U9 | 2 |
| OBS-09 | Cropping has a forecast length. Pick-over crops remind at their own rhythm only while cropping, the app asks 'Finished?' after about ten quiet days, and 'that was the last of it' closes the planting. | H14, H15, F81, A17; R26 | Should | Covered | D8, U9 | 2 |
| OBS-10 | Forecasts learn the plot: after a season or two a crop's own recorded intervals correct the book figure, and the forecast says so in days. | H21, F84, A16, G18, G52 | Should | Covered | D8 | 2 |
| OBS-11 | Tender crops get short-season guard rails worked back from the first autumn frost: stop outdoor tomatoes at four trusses, the last date a new squash can ripen, silks-by for sweetcorn. | H27 | Should | Covered | D8 | 2 |
| OBS-12 | A failure or part failure is recorded with a cause (did not come up, eaten, bolted, disease, weather, neglect). It cancels later predictions for that planting and is shown the next time that crop is planned. | A53, F82, G57 | Should | Extends | U1, U9 | 2 |
| OBS-13 | Bolting risk is flagged in advance for prone crops from sowing date, cold spells and day length, and winter maturity is stretched for low light and cold, less so under cover. | H26, F83 | Could | Extends | D8 | 3 |

### 3.11 HARV: Harvest, yield and stores

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| HARV-01 | A harvest is logged in two taps from Today or the bed: a rough amount (handful, bowl, trug), a count or a weight. Weight is never required. | Y40, G53, F85, A55 | Must | Covered | U4, U7 | 1 |
| HARV-02 | Harvest totals are shown by crop, variety, bed and year, with yield per square metre of bed and the best and worst varieties. | A55, G54, F86 | Should | Extends | U7 | 2 |
| HARV-03 | A 'pick now' list orders what is ready by how fast it goes over, and is offered before a spell away. | Y42, H28 | Should | New | U12 | 2 |
| HARV-04 | Curing and drying run as timed jobs after lifting: onions about two weeks, squash 7 to 10 days in sun, potatoes lifted about 10 days after the tops are cut. | Y43 | Should | New | D9, C1 | 2 |
| HARV-05 | A store list records what was stored, how and where, when, roughly how much is left, a keep-until date from the crop's storage life, a check reminder every few weeks and 'use first' flags. Freezer and preserves can be noted the same way. | Y44, Y50, G75 | Should | New | U12 | 2 |
| HARV-06 | Crops that stand in the ground through winter (leeks, parsnips, kale, sprouts) count as a living store, with a 'cover before hard frost' prompt so they can still be dug. | Y49 | Should | New | U12, D9 | 2 |
| HARV-07 | A whole-year outlook shows what will be ready to eat each week, from beds and from store. Lean weeks (typically April to early June) are flagged while there is still time to sow for them, and a coming glut is flagged with options (stagger next time, pick small, store, freeze, give away). | Y45, Y47, G24 | Should | New | U12 | 2 |
| HARV-08 | A yearly summary compares yield with earlier years and with a whole-plot benchmark of about 1.8 kg per m², and sets harvest value at editable shop prices against a simple spend log (rent, seed, compost, kit). | Y48, Y76, A74, G55, G56, F87 | Could | New | U13 | 3 |

### 3.12 PROB: Pests, diseases and protection

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| PROB-01 | Pest and disease help is specific to the crops grown: each crop page lists its problems with signs, least-harm-first actions and prevention, in UK terms. | A62, F95; R12 | Must | Covered | C1 | 1 |
| PROB-02 | A problem is logged against a bed and planting with a photo, the likely cause picked from what is active for that crop this month, severity, and what was done. | G57, F96; R12 | Should | Covered | U7 | 2 |
| PROB-03 | A soil-borne problem (clubroot, white rot) pinned to a bed keeps that family out of it for the right number of years, shown on the map with the year it ends. | G46, F96; R12, R15 | Should | Covered | D5, U7, U2 | 2 |
| PROB-04 | Problems logged in earlier years are shown as a caution when the same crop is planned again, with what was done about them. | G57, A53 | Should | Extends | D7, U1 | 2 |
| PROB-05 | Weather-driven warnings (blight periods, pest flight windows, wind, heat, dry spell) are raised only for crops actually planted, each with what to do and when it stops applying. | G58, F95; R12 | Should | Covered | D6 | 2 |
| PROB-06 | Slug risk is warned when mild, wet weather coincides with seedlings or new transplants, and what was done can be logged. | Y55 | Should | Extends | D6 | 2 |
| PROB-07 | Protection jobs are tied to plantings and stages (net brassicas at planting, mesh carrots from May, protect onion sets until rooted, straw under strawberries at fruit set), each with the date it can come off. | Y52, G59 | Should | Extends | D4, D6 | 2 |
| PROB-08 | The plan counts the covers and supports it needs (mesh, netting, fleece, cloches, canes, posts) against a kit list with sizes, shows which bed each cover is on, warns when one is needed in two places, and raises 'build before sowing' jobs. Inferred need. | Y51, Y52, Y54 | Could | New | D9 | 3 |
| PROB-09 | When blight, white rot, rust or perennial weeds are logged, the app says what must not go on the compost heap. | Y38 | Could | Extends | C1, U7 | 3 |

### 3.13 PER: Fruit and perennials

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| PER-01 | Perennial beds, fruit bushes and trees are permanent residents. They persist across years with yearly care jobs at the right time (prune, feed, mulch, thin fruit, prop heavy branches) and are never re-planted each season by the app. | A60, F25, Y6 | Must | Covered | C1, D4 | 1 |
| PER-02 | Pruning jobs follow each fruit's type and training form: winter for free-standing apples and pears, summer for trained forms, plums and cherries only in summer, blackcurrants in winter, raspberries by fruiting type. | Y2 | Should | Extends | C1, D4 | 2 |
| PER-03 | Perennial crops are tracked by age. Asparagus is not cut for two years, then has an eight-week season with a stop date; rhubarb is not pulled in year one, stops by early July, is divided about every five years and is never forced two years running; young trees carry no fruit in their first year. | Y3, Y5, H25 | Should | Extends | D4, D8, C1 | 2 |
| PER-04 | A strawberry bed's age is known. At three to four years the app plans its replacement in different ground, with runner jobs (peg down, sever, plant in late summer) leading up to it. | Y4 | Should | New | D9 | 2 |
| PER-05 | Fruit protection is prompted: grease bands from late October to April, codling moth traps in May, and a blossom frost alert only for plants in bloom, with thresholds by fruit and a 'cover tonight, uncover by day' job. | Y7, H23 | Should | Extends | C1, D6 | 2 |
| PER-06 | Each tree or bush has a yearly diary of up to seven taps (bud burst, full blossom, fruit set, June drop, colouring, first pick, last pick), shown side by side across years, with picking forecast from blossom date. | H22, G52; R25, R26 | Should | Covered | U9, D8 | 2 |

### 3.14 JRNL: Journal, photos, season review and notes to next year

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| JRNL-01 | Anything done at the plot is logged in about three taps from the map or Today, with no signal, photo first where wanted. | G1, F72, A64 | Must | Covered | U3, U4, F0 | 1 |
| JRNL-02 | A quick photo, dictated or typed note can be dumped now and filed or back-dated later from an inbox. | G2, F73 | Should | Extends | U7 | 2 |
| JRNL-03 | Notes attach to a planting, a bed, a tree, a structure, a crop or variety, or the plot as a whole, and show wherever that thing is summarised. | A48, F74, Y92 | Should | Extends | U7 | 2 |
| JRNL-04 | Several dated photos can be added in one go to a planting, a bed or the whole plot, and are shown as a season timeline with before and after views. | A49, G61, Y92 | Should | Extends | U7 | 2 |
| JRNL-05 | All history can be filtered by crop, variety, bed and year, and notes can be searched. | G13, F74 | Should | Extends | U7 | 2 |
| JRNL-06 | Each bed, planting, tree and variety has its own timeline of everything done and seen, and a variety's page shows how it did in each year it was grown. | G14, F23, A5 | Should | Extends | U7, U13 | 2 |
| JRNL-07 | 'This time in earlier years' is shown for a date, a crop or a job (dates, notes, photos), and the app says whether this season is running early or late against the plot's own record of frosts, firsts and harvest starts. | G11, G12, A50, G52 | Should | New | U13 | 2 |
| JRNL-08 | Each variety gets an end-of-season verdict in a few taps: grow again (yes, maybe, no), amount (too little, about right, too much), timing (earlier, about right, later) and flavour. | G15, Y30, F88, A5 | Should | New | U13 | 2 |
| JRNL-09 | A guided review in December and January walks through each crop in about two minutes (what went well, what did not, why, what to change) and feeds next year's plan and seed order. | G72, Y13, F88 | Should | New | U13 | 2 |
| JRNL-10 | A 'note to next year' can be left at any time and comes back at the right moment next season: when planning, sowing, planting out or harvesting that crop, or on a date. | G17, A50 | Should | New | U13 | 2 |
| JRNL-11 | Finished plantings drop out of active lists but stay in the record. | A56 | Must | Covered | U1, U5 | 1 |

### 3.15 SITE: Site rules, inspections, tenancy and time away

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| SITE-01 | Tenancy facts are kept on the device only: plot number, rent amount and due date, tenancy year, contacts and helpers with a note, gate code, insurance. They are in the owner's own backup and nowhere else, and never appear in a handover or shared image. | Y68, Y77 | Should | New | U14 | 2 |
| SITE-02 | The site's rules are entered once (structure sizes, tree height, bonfire windows, hose rule, livestock, ponds, the owner's own figures for bed width and path width) and the map says so, without blocking, when something drawn or planned breaks one. Permission requests and answers can be logged beside the rule. | Y69, Y73, Y83, G70 | Should | New | U14 | 2 |
| SITE-03 | The share of the plot in cultivation today is worked out from the map and shown against the site's threshold through the main season. | Y70, G70 | Should | New | U14 | 2 |
| SITE-04 | Before a known inspection the app offers a walk-round checklist (weeds seeding, paths, edges, rubbish, number board). If a notice arrives, its deadline is tracked with a short recovery plan. | Y71, G70 | Should | New | U14 | 2 |
| SITE-05 | Site events sit in the same list as jobs: work days, the AGM, deliveries of manure or leaves, water on and off, rent due. | Y72 | Should | New | U14 | 2 |
| SITE-06 | A private safety card holds a tetanus booster date, a first-aid kit checklist and an emergency contact, with a yearly reminder. Inferred need. | Y89 | Could | New | U14 | 3 |
| SITE-07 | Dates away are entered and the app makes a plan from the forecast: which beds will cope, which need a soak and a mulch before leaving, what to pick first, and what needs a helper and on which days. A one-page handover for the helper shows which beds need how many cans and how often, and what to pick, with no private details, and can be shared as text or an image or printed. | G37, Y65, F103 | Should | New | U15 | 2 |
| SITE-08 | Sowings, pricking out and potting on that fall inside dates away are moved around them as suggestions the owner accepts or dismisses. | G38 | Should | New | U15 | 2 |

### 3.16 GRD: Ground and compost

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| GRD-01 | Every part of the map has a ground state: uncleared, covered (since, until), cleared, in crop, resting under mulch or green manure, path or grass. A Ground layer shows them. | Y78 | Should | New | U14 | 2 |
| GRD-02 | A rough or overgrown area can be cleared in stages across seasons, with a cover-until date, first crops suited to rough ground and visible progress. Patches of perennial weeds can be marked on the map with repeat-removal prompts. | Y79, Y80, G69 | Could | New | U14, D9 | 3 |
| GRD-03 | Each compost bay is tracked through filling, resting, turning and an expected-ready window, with its volume. | Y31, F9 | Should | New | U16 | 2 |
| GRD-04 | The compost the beds need at a chosen depth is worked out from their areas and compared with what the bays will yield, and the owner chooses which beds get it or how much to buy. | Y32, F71 | Should | New | U16 | 2 |
| GRD-05 | Leaf mould cages or bags carry a two-year ready date and a use by age, and liquid feed batches (comfrey, nettle) record started, ready, dilution and use-within. Inferred need. | Y33, Y34 | Could | New | U16 | 3 |

### 3.17 DATA: Backup, export, sync, privacy and longevity

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| DATA-01 | Everything works at the plot with no signal, with no account, sign-up or marketing. The app opens straight into the plot, the data lives on the device, and nothing depends on a hosted service or subscription. | A64, A70, F104, F105, G73; R23 | Must | Covered | F0, H1 | 1 |
| DATA-02 | Records cannot be lost: persistent storage is requested, the age of the last backup is visible with a weekly nudge, a full export and a tested restore exist, and app updates migrate old records and never wipe them. | A65, A66, G73 | Must | Covered | F0, X1 | 1 |
| DATA-03 | The export also comes in a form a spreadsheet opens: one CSV per table in a zip, with photos on request. | F101, A65 | Should | Extends | F0 | 2 |
| DATA-04 | The same plot is usable on a phone and a bigger screen, kept in step by the self-hosted sync, which also lets a plot partner see and add entries. There are no accounts or roles. | A67, G71 | Could | Covered | S1 | 3 |

### 3.18 UX: Cross-cutting usability needs that growers voice

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| UX-01 | Operating actions at the plot take at most two taps and no typing, and a whole visit (water, harvest, a job done) can be logged one-handed. | G1, G3, F72; R20 | Must | Covered | U3, U4 | 1 |
| UX-02 | Every recommendation, warning and state gives its reason in plain words with the numbers behind it. | F61, F46, A24, A61 | Must | Covered | all | 1 |
| UX-03 | The app never shows streaks, badges, scores or a count of missed days. Sparse records still give useful output, and nothing breaks or nags when days are missed. | G4, G67 | Must | Extends | X3, all U packages | 1 |
| UX-04 | Accessibility and comfort settings: reduced motion, a high-contrast bright-sun theme, a dark theme, larger text, a tap alternative to every drag, and layouts that hold in landscape and on a wide screen. | F108, A72; R20 | Must | Covered | F0, P2, X3 | 1 |
| UX-05 | Lists of plantings can be sorted by bed, by next action or by harvest date. | A69 | Should | Extends | U1, U5 | 2 |

### 3.19 OUT: Left out on purpose

| Id | Requirement | Evidence | Priority | Status | Package | Release |
|---|---|---|---|---|---|---|
| OUT-01 | A moon-phase overlay on the calendar. Left out: no evidence that it changes results, and it adds clutter to the one calendar that matters. | A73 | Won't | n/a | none | - |
| OUT-02 | A drip-line or hose layout with a parts list. Left out: the site norm is cans from a trough, and hoses are often restricted. | F14 | Won't | n/a | none | - |
| OUT-03 | A draft or 'what if' copy of the plan. Left out: undo, cheap edits and the future view on the scrubber meet the need, and a second plan would double every rule. | F100 | Won't | n/a | none | - |
| OUT-04 | Adding a packet by reading a photo of it, and drawing on a photo. Left out: reading text from a photo needs a hosted model or a large download; a photo can be attached to a note instead. | F94, F97 | Won't | n/a | none | - |
| OUT-05 | A wildlife sightings log and a hotbed record. Left out: a plain note or a job of the owner's own does both. | Y88, Y59 | Won't | n/a | none | - |
| OUT-06 | A hot-day prompt and sharing 'I am at the plot'. Left out: the need is unverified, and sharing location is outside a private single-user tool. The heat flag in WX-07 covers the weather side. | Y91 | Won't | n/a | none | - |

### 3.20 Quality requirements (QA and QM), to be added from research 11 and 12

**Placeholder.** The rows above say what the app does. How well it must do it (speed, touch, motion, clarity outdoors, first use, illustration and map craft) is being researched separately in `research/11-what-makes-apps-exceptional.md` and `research/12-map-and-game-craft.md`. Their testable requirements will be added here with the prefixes `QA-` (app quality) and `QM-` (map and illustration quality), each with a threshold, how to verify it, a priority and the packages it applies to. Until then the five questions in [`02-design.md`](02-design.md) §7 remain the quality gate for reviewers.

## 4. Coverage check

Every candidate from the five research tables, and the requirement that absorbed it. "Left out" rows give the reason. This table is generated from section 3, so the two cannot drift apart.

**A: app reviews (research 06)**

A1 → CROP-02; A2 → CROP-03; A3 → CROP-03; A4 → CROP-04; A5 → SEED-10, JRNL-06, JRNL-08; A6 → CROP-01; A7 → WX-01; A8 → WX-01; A9 → CROP-10; A10 → SOW-01; A11 → SOW-04, SOW-06; A12 → SOW-02; A13 → SOW-03; A14 → SOW-13; A15 → OBS-02; A16 → OBS-03, OBS-10; A17 → PLAN-07, OBS-09; A18 → PLAN-01; A19 → TODAY-01; A20 → TODAY-02; A21 → TODAY-05; A22 → TODAY-15; A23 → WAT-08, TODAY-07; A24 → WAT-01, WAT-02, WAT-03, UX-02; A25 → WAT-11; A26 → WAT-12; A27 → WAT-10; A28 → WAT-17; A29 → MAP-01, MAP-03; A30 → MAP-01; A31 → MAP-02, CROP-01; A32 → MAP-07; A33 → PLAN-15; A34 → PLAN-14; A35 → MAP-13; A36 → MAP-15; A37 → MAP-04, MAP-05; A38 → MAP-16; A39 → MAP-12; A40 → MAP-19; A41 → MAP-11, PLAN-06; A42 → PLAN-05; A43 → PLAN-08; A44 → PLAN-09; A45 → PLAN-10, PLAN-11; A46 → PLAN-13; A47 → MAP-08, MAP-11; A48 → JRNL-03; A49 → JRNL-04; A50 → JRNL-07, JRNL-10; A51 → TODAY-09; A52 → TODAY-03; A53 → OBS-12, PROB-04; A54 → BED-01, BED-02, BED-07; A55 → HARV-01, HARV-02; A56 → JRNL-11; A57 → SEED-01; A58 → SEED-02, SEED-05, SEED-07; A59 → SEED-02; A60 → CROP-07, PER-01; A61 → CROP-11, TODAY-05, UX-02; A62 → PROB-01; A63 → PLAN-18; A64 → JRNL-01, DATA-01; A65 → DATA-02, DATA-03; A66 → DATA-02; A67 → DATA-04; A68 → PLAN-18; A69 → CROP-01, UX-05; A70 → DATA-01; A71 → CROP-05; A72 → UX-04; A73 → OUT-01; A74 → HARV-08.

**G: grower communities (research 07)**

G1 → TODAY-03, JRNL-01, UX-01; G2 → JRNL-02; G3 → TODAY-07, UX-01; G4 → TODAY-12, UX-03; G5 → SOW-04, SOW-05; G6 → SOW-01; G7 → SOW-10; G8 → SOW-02; G9 → PLAN-03; G10 → PLAN-02; G11 → JRNL-07; G12 → JRNL-07; G13 → JRNL-05; G14 → JRNL-06; G15 → JRNL-08; G16 → SEED-07, SEED-10; G17 → JRNL-10; G18 → WX-01, OBS-10; G19 → SEED-06, PLAN-04; G20 → PLAN-04; G21 → WX-02; G22 → PLAN-09; G23 → PLAN-05; G24 → PLAN-08, HARV-07; G25 → PLAN-17; G26 → PLAN-06; G27 → SOW-07; G28 → SOW-11; G29 → WX-03; G30 → WX-06; G31 → SOW-09; G32 → WX-05; G33 → WAT-01, WAT-03; G34 → WAT-13; G35 → WAT-04, WAT-16; G36 → WAT-06, TODAY-11; G37 → SITE-07; G38 → SITE-08; G39 → WAT-14; G40 → MAP-12; G41 → MAP-03; G42 → MAP-11, PLAN-06; G43 → SEED-08, PLAN-15; G44 → MAP-08, MAP-11; G45 → PLAN-10; G46 → PROB-03; G47 → BED-01, BED-02; G48 → BED-07; G49 → MAP-13; G50 → MAP-14, MAP-15; G51 → WX-06, OBS-01; G52 → OBS-10, PER-06, JRNL-07; G53 → HARV-01; G54 → HARV-02; G55 → HARV-08; G56 → HARV-08; G57 → OBS-12, PROB-02, PROB-04; G58 → PROB-05; G59 → TODAY-08, PROB-07; G60 → OBS-04; G61 → JRNL-04; G62 → SEED-01; G63 → SEED-03, SEED-04; G64 → SEED-06; G65 → SEED-11; G66 → TODAY-13; G67 → TODAY-01, UX-03; G68 → PLAN-16, TODAY-11; G69 → GRD-02; G70 → SITE-02, SITE-03, SITE-04; G71 → DATA-04; G72 → JRNL-09; G73 → DATA-01, DATA-02; G74 → PLAN-18; G75 → HARV-05; G76 → TODAY-05, TODAY-06.

**F: feature teardown (research 08)**

F1 → MAP-01; F2 → MAP-02; F3 → MAP-17; F4 → MAP-18; F5 → MAP-04; F6 → MAP-10; F7 → MAP-13; F8 → CROP-10; F9 → TODAY-08, TODAY-10, GRD-03; F10 → MAP-05; F11 → MAP-16; F12 → MAP-17; F13 → MAP-15; F14 → OUT-02; F15 → MAP-19; F16 → SOW-05, SOW-06; F17 → MAP-11; F18 → PLAN-15; F19 → CROP-03, PLAN-15; F20 → MAP-17; F21 → PLAN-14; F22 → CROP-02; F23 → JRNL-06; F24 → CROP-05; F25 → CROP-07, PER-01; F26 → WX-01; F27 → WX-02; F28 → SOW-03; F29 → SOW-01, SOW-08; F30 → PLAN-01, PLAN-03; F31 → SOW-03; F32 → PLAN-04; F33 → CROP-06; F34 → PLAN-05; F35 → SOW-05, SOW-11, PLAN-05; F36 → PLAN-07; F37 → PLAN-08; F38 → PLAN-09, PLAN-13; F39 → MAP-08, MAP-09; F40 → PLAN-10; F41 → PLAN-11; F42 → PLAN-12; F43 → CROP-11; F44 → CROP-11; F45 → TODAY-01; F46 → TODAY-01, UX-02; F47 → TODAY-04; F48 → TODAY-08; F49 → TODAY-02, TODAY-05; F50 → TODAY-09, TODAY-10; F51 → TODAY-14; F52 → TODAY-02, TODAY-03; F53 → SOW-03; F54 → TODAY-15; F55 → WX-03; F56 → WX-07; F57 → WX-04, WX-05; F58 → WX-02; F59 → WAT-01, WAT-07; F60 → WAT-03; F61 → WAT-03, UX-02; F62 → WAT-08; F63 → WAT-09, WAT-10; F64 → WAT-02; F65 → WAT-13; F66 → WAT-18; F67 → WAT-19; F68 → BED-01; F69 → BED-03; F70 → BED-01; F71 → GRD-04; F72 → JRNL-01, UX-01; F73 → JRNL-02; F74 → JRNL-03, JRNL-05; F75 → CROP-08; F76 → OBS-02; F77 → OBS-06; F78 → OBS-03; F79 → OBS-03; F80 → OBS-08; F81 → OBS-09; F82 → OBS-12; F83 → OBS-13; F84 → OBS-10; F85 → HARV-01; F86 → HARV-02; F87 → HARV-08; F88 → JRNL-08, JRNL-09; F89 → SEED-01; F90 → SEED-03; F91 → SEED-04; F92 → SEED-05; F93 → SEED-07; F94 → OUT-04; F95 → PROB-01, PROB-05; F96 → PROB-02, PROB-03; F97 → OUT-04; F98 → PLAN-13; F99 → MAP-08, MAP-11, PLAN-13; F100 → OUT-03; F101 → DATA-03; F102 → PLAN-18; F103 → PLAN-18, SITE-07; F104 → DATA-01; F105 → DATA-01; F106 → TODAY-06; F107 → MAP-06; F108 → UX-04.

**Y: the allotment year (research 09)**

Y1 → TODAY-08; Y2 → PER-02; Y3 → PER-03; Y4 → PER-04; Y5 → PER-03; Y6 → PER-01; Y7 → PER-05; Y8 → TODAY-08; Y9 → WX-08; Y10 → CROP-09, TODAY-11; Y11 → TODAY-08; Y12 → SEED-09; Y13 → JRNL-09; Y14 → TODAY-10; Y15 → SOW-05, SOW-06; Y16 → SOW-07; Y17 → SOW-08; Y18 → SOW-09; Y19 → SOW-11; Y20 → SEED-04, SOW-10; Y21 → SOW-12; Y22 → SOW-07; Y23 → SOW-06; Y24 → CROP-09, SEED-01, SEED-03; Y25 → SEED-07; Y26 → SEED-08; Y27 → SEED-03; Y28 → SOW-14; Y29 → SEED-11; Y30 → JRNL-08; Y31 → GRD-03; Y32 → GRD-04; Y33 → GRD-05; Y34 → GRD-05; Y35 → BED-07; Y36 → BED-09; Y37 → BED-04; Y38 → PROB-09; Y39 → BED-05; Y40 → HARV-01; Y41 → OBS-04; Y42 → HARV-03; Y43 → HARV-04; Y44 → CROP-09, HARV-05; Y45 → HARV-07; Y46 → CROP-09, PLAN-17; Y47 → HARV-07; Y48 → HARV-08; Y49 → HARV-06; Y50 → HARV-05; Y51 → PROB-08; Y52 → PROB-07, PROB-08; Y53 → TODAY-08; Y54 → PROB-08; Y55 → PROB-06; Y56 → WAT-02, CROP-10; Y57 → TODAY-08; Y58 → TODAY-08; Y59 → OUT-05; Y60 → WAT-16; Y61 → WAT-03, WAT-04, WAT-05; Y62 → WAT-06; Y63 → WAT-07; Y64 → WAT-16; Y65 → SITE-07; Y66 → TODAY-12; Y67 → WAT-15; Y68 → SITE-01; Y69 → SITE-02; Y70 → SITE-03; Y71 → SITE-04; Y72 → SITE-05; Y73 → SITE-02; Y74 → PLAN-16; Y75 → TODAY-16; Y76 → HARV-08; Y77 → SITE-01; Y78 → GRD-01; Y79 → GRD-02; Y80 → GRD-02; Y81 → BED-08; Y82 → TODAY-08; Y83 → SITE-02; Y84 → MAP-14; Y85 → BED-06; Y86 → WAT-13; Y87 → CROP-07; Y88 → OUT-05; Y89 → SITE-06; Y90 → TODAY-16; Y91 → OUT-06; Y92 → JRNL-03, JRNL-04.

**H: growth stages and harvest prediction (research 10)**

H1 → CROP-08; H2 → OBS-01; H3 → OBS-03; H4 → OBS-03; H5 → OBS-03; H6 → OBS-04; H7 → SOW-13; H8 → OBS-05; H9 → OBS-05; H10 → OBS-05; H11 → OBS-05; H12 → OBS-05; H13 → WAT-07, TODAY-08, OBS-05; H14 → CROP-08, OBS-09; H15 → OBS-09; H16 → OBS-06; H17 → OBS-07; H18 → OBS-08; H19 → SOW-12, OBS-08; H20 → PLAN-04; H21 → OBS-10; H22 → PER-06; H23 → PER-05; H24 → OBS-05; H25 → PER-03; H26 → OBS-13; H27 → OBS-11; H28 → OBS-04, HARV-03; H29 → OBS-02; H30 → OBS-06; H31 → CROP-08.

## 5. Plan changes

What has to change in [`04-build-plan.md`](04-build-plan.md), [`03-architecture.md`](03-architecture.md) and [`02-design.md`](02-design.md) to deliver the rows marked Extends and New. Rows marked Covered need no change. Nothing in this section changes Release 1's shape: eight small additions go to packages being built now (5.1, marked **now**), and everything else is Release 2 or later.

### 5.1 Additions to existing packages

Each line gives the requirement ids a package takes on and the acceptance criteria to add to its entry in 04. "Now" means Release 1, while the package is still open. "Later" means a follow-up PR in that package's folders after its Release 1 work has merged, by the same thread where possible.

**F0. Foundations**
- Later, one contract PR ("Release 2 contract", section 5.3) before any new package starts: the optional fields, the five tables with a migration and migration test, export and import covering them, and the three extension points `taskSources`, `journalViews` and `cropSections`, each with a working example. Acceptance: a stub feature adds a task source, a Journal view and a crop-page section without touching files outside its folder; export then import on a fresh profile restores rows in all five new tables.
- MAP-06: Settings lists rows deleted in the last 30 days by kind and name. Acceptance: restoring a deleted bed brings back the bed and its plantings; the list is empty on a fresh profile.
- MAP-08: `repo.retire(table, id, date)` and layout queries that take a date. Acceptance: retiring a bed with plantings keeps them, `bedHistory` still returns its years, and the layout for a date before `retiredOn` includes it while today's does not.
- DATA-03: export offers "Spreadsheet files (zip)". Acceptance: the zip has one CSV per table with a header row, opens in a spreadsheet, and its row counts match the JSON export.

**C1. Crop, variety and problem data**
- Now. CROP-04: a custom variety saves with only a name; every other field shows the crop's value as its default. SEED-01: the seed box row shows variety, supplier, year and a four-step amount chip, set without the keyboard. SEED-02: adding a packet from a crop page takes two taps plus the variety name.
- Later. BED-09: at least mustard, phacelia, crimson clover, winter tares, field beans and grazing rye exist as green manures with sow windows, a cut-down care job and a four-week wait, each in the right rotation group. CROP-06: month, hardy and shade-tolerant filters on the catalogue. CROP-07: the common allotment flowers and herbs. CROP-09: seed life, yield range, storage and cure data on every crop, unreviewed where unsourced. WAT-07: critical watering milestones and the stop rule per crop. PER-02, PER-03, PER-05: yearly care by training form, age rules, grease bands and moth traps. The crop page collects `cropSections`.
- Could. CROP-11 companion notes with sources; PROB-09 disposal notes on problems.

**D2. Weather and frost**
- Later. WX-05: observed days are never pruned. Acceptance: after 400 simulated days the first observed day is still stored. WX-06: `seasonFrosts(weatherDays, notes, year)` returns the last spring and first autumn frost for each season from stored days, and a note with a frost sighting overrides the model for that date.

**D3. Water engine**
- Later. WAT-06: `allocateCans(bedWaters, plantings, crops, cans)` returns beds in the priority order of research 09 §7.3 and never allocates more than the cap. WAT-07: a logged first-flower milestone on peas or beans raises the critical-stage reason for the following two weeks; onions stop generating watering advice once bulbs have swelled. WAT-10: three soil checks that disagree with the estimate in the same direction propose a drying factor between 0.7 and 1.4, and the factor changes later estimates.
- Could. MAP-19 containers; WAT-17 irrigated beds.

**D4. Schedule and spacing engine**
- Later. CROP-10: a planting whose bed is under a rain-blocking cover on its sowing date resolves earlier by the plot's weeks for that cover, and the chain carries a cover reason. PLAN-14: two plantings marked as sharing ground overlap without reducing free space twice. PROB-07: each `Crop.protection` entry yields a protect job at its stage with an end date. BED-09, PER-02, PER-03: care jobs for green manures, pruning by form and age rules resolve to dated tasks.

**D5. Rotation and condition engine**
- Later. BED-04: untested or failed manure logged on a bed in the last twelve months gives a caution for the sensitive crops, naming the batch. BED-08: a bed with no planting between November and February yields one "choose a winter cover" job.
- Could. MAP-09 history from overlapping retired beds; PLAN-12 adjustable gaps.

**D6. Problem alerts**
- Later. PROB-06: mild, wet nights with seedlings or transplants under three weeks old raise a slug alert naming them. PER-05: a frost forecast raises a blossom alert only for trees and bushes logged in bloom or inside their usual bloom window. BED-06: exposed beds lower the wind threshold for staking alerts. PROB-07: flight-window alerts say when a cover can come off.

**D7. Suggestions engine**
- Later. PROB-04: a crop with a problem logged on that bed in the last three years carries a caution with what was done. BED-06: exposure and frost-pocket settings appear in reasons. Could: MAP-15 tall-crop shade.

**D8. Forecast and plan adjustment engine**
- Later. PER-03: perennials inside their establishment years forecast no harvest and say why. WAT-07 uses its milestones. Could: OBS-13 bolting risk and winter slowdown.

**P2. Map editor**
- Later. MAP-08: deleting an object that has plantings or logs offers "Remove from today, keep its history" (the default) and "It was never there". Could: MAP-16 to MAP-19.

**U1. Plantings**
- Now. SEED-02: the variety field lists seed-box packets for the crop first, and choosing one stores `seedPacketId`.
- Later. PLAN-14 "Share this ground" on the summary card. PLAN-17: the card shows the sizing sentence from `domain/outlook`. SOW-07: the card shows "No room on the windowsill that week" from `domain/nursery`. TODAY-06: "Just keep a record" switch. OBS-12: "It failed" asks for a cause in one tap. PROB-04 cautions. UX-05 sort order.

**U2. Layers and season scrubber**
- MAP-08: the scrubber and year switcher draw the layout as it was on the chosen date, including retired objects.

**U3. Bed sheet: water and condition**
- Later. BED-04: manure and compost entries take a source and a bean-test chip (passed, failed, not tested). WAT-10: the drying factor line and its reset. TODAY-07: "Also apply to…" on Watered and Condition opens a bed picker. WAT-16: amounts follow the watering method in force. Could: BED-05 barrow and bag units.

**U4. Today**
- Now. WAT-04: the "Needs water" card shows the visit total ("about 14 cans"). TODAY-04: when nothing is due the screen says so in one line and shows the next thing coming up.
- Later. Today collects `taskSources` and ranks their jobs with its own. TODAY-05: "Turn off jobs like this" on every job. TODAY-10: own jobs take a target, an every-n-days repeat, months and minutes. TODAY-11: time chips (15 min, 30 min, 1 hour, all) filter the list through `fitToTime`. TODAY-12: catch-up mode after ten idle days or an absence. TODAY-13: "Bring next time" list. BED-08, WAT-06, WAT-16. Could: WAT-05, WAT-18.

**U5. Plan tab**
- Now. PLAN-04: the sowing calendar groups crops as Still time, Getting tight, Overwinters and Not yet, and a crop past its last date shows "Too late this year: last sensible sowing was about 15 Jul. Chard or lettuce still fit". PLAN-11: in the rotation view, tapping a past-year cell sets a crop or family for that bed and year in two taps; entries are stored as cleared plantings for that year, count in rotation checks and raise no jobs.
- Later. The view switcher scrolls sideways once there are more than five views. SEED-05 seed-box filter on "sow now". UX-05. Could: PLAN-12, PLAN-18.

**U7. Journal and problems UI**
- Later. The Journal tab collects `journalViews`. HARV-02 totals by variety and bed and per square metre. JRNL-02 inbox. JRNL-03 notes on trees, structures, crops and the plot. JRNL-04 several photos at once. JRNL-05 filter and search. JRNL-06 timelines per bed, planting, tree and variety. WX-05 weather line beside each day. TODAY-07 multi-target log.

**U8, U9, X3, S1**
- U8: CROP-10, putting a cover on a bed offers "sow and plant earlier under this cover". U9: OBS-12 failure cause. X3: UX-03, the audit fails any screen that shows a streak, a score, a badge or a count of missed days. S1: TODAY-15 notification rules.

### 5.2 New packages

Eight packages, in the format of 04 §3. All are Release 2 except where a line says otherwise. All wait for the Release 2 contract PR (5.1, F0). None imports another feature: each plugs in through the extension points named.

---

### D9. Care jobs, time and workload

**Goal:** Today becomes the only list the grower needs, and time becomes a constraint the app respects. Delivers R30: BED-07, WX-08, PLAN-16, TODAY-08, TODAY-11, TODAY-12, HARV-04, HARV-06 (prompt), PER-04. Could: WAT-15, TODAY-14, TODAY-16, PROB-08, GRD-02.

**Owns:** `src/domain/care/`, `src/data/care/` (one file per rule), `src/features/care/` (its extension items only). **Needs:** D4, D2, C1, U4. Uses D8 observations and D3 bed water when present. **Plugs into:** `taskSources`, `planViews` ("Time"), `settingsSections` ("Jobs and time").

**Scope**
1. Contract PR for the derived types in 5.3 (`Task.minutes`, `Task.costOfDelay`, `Task.source`, new kinds and reasons).
2. A rule catalogue. A rule names what it applies to (crops, categories, structure kinds, area kinds, the plot), its trigger (a stage offset, a logged milestone, a yearly window, weather, a bed state), its window, a title, why, how, minutes and cost of delay. First rules, from research 09 §1, §6 and §9 and research 10 §3: earth up potatoes, pinch out broad beans when pods form, side-shoot and stop tomatoes, pinch climbing beans at the top of the canes, stake sprouts, blanch leeks and celery; feeding rhythms; protection on and off, including opening fruit covers at flowering; curing after lifting; cover standing roots before hard frost; wash the greenhouse, clean and store canes, weekly netting check in winter; ventilate covered structures on sunny days; paths, edges and grass; strawberry bed age and runner jobs.
3. Weather gates: `groundWorkable(weather, bedWater)` holds digging and planting when the ground is frozen or waterlogged; one hoeing suggestion on a dry, warm day.
4. Time: a table of default minutes per job kind, scaled by bed area or plant count; `fitToTime(tasks, minutes)` in the order of research 09 §8.3; `workloadByWeek(yearTasks, hoursPerWeek)`; `catchUp(tasks, lastActive, today)`.
5. The "Time" view (hours needed per week against hours available) and the settings section (hours a week, muted rules).

**Acceptance**
- Every rule has a unit test with one fixture that fires it and one that does not. No rule fires for a crop or structure that is not on the plot.
- Logging "pods forming" on broad beans raises "pinch out the tips" the same day; with no observation the job falls back to its stage offset.
- A frozen-ground fixture holds "plant bare-root tree" with a wait reason. A dry, warm day raises one hoeing suggestion, never two in a week.
- `fitToTime(tasks, 30)` on the summer fixture puts harvest that will spoil and water for seedlings ahead of weeding, never exceeds 30 minutes, and returns what was left out.
- The starter plot with a typical plan shows weeks in May over a two-hour budget and weeks in December under it. Screenshot at 390 px.
- After 14 idle days in June the catch-up list has at most seven jobs, none duplicated, and a line saying how many were dropped because their moment had passed.
- A muted rule produces no jobs until it is turned back on.

---

### U10. Seed box, stock and shopping list

**Goal:** know what seed is in the box, whether it is still good, what to sow from it now, and what to buy. Delivers R28: SEED-03, SEED-04, SEED-06 to SEED-10. Could: SEED-11.

**Owns:** `src/domain/seeds/`, `src/features/seeds/`. **Needs:** C1 (catalogue and the basic seed box), U1, U5, D4. **Plugs into:** `planViews` ("Seeds"), `todayCards`, `taskSources`, `cropSections`.

**Scope:** `viability(packet, crop, year)` giving a state and reasons; the damp-paper test prompt and its record; the step-down prompt after a sowing that names a packet; "sow this month from your box"; the unused-packet reminder; `seedNeeds(plan, crops, stock)` giving the shopping list with quantities (seed from plant counts, seeds per station and a margin; tubers, sets and cloves from row length and spacing, with editable counts per bag); buying-window jobs; verdict and stock side by side on the order screen; copy as text.

**Acceptance**
- A parsnip packet three years old shows "buy fresh" and a tomato packet of the same age shows "probably fine", each with its reason. Nothing is ever labelled dead.
- Logging a sowing that names a packet raises one step-down prompt; choosing "Some left" updates the packet; undo restores it.
- With 60 leeks planned and the packet marked empty, leek seed is on the shopping list; with the packet full it is not.
- Three metres of first early potatoes at 30 cm puts 10 tubers on the list.
- "Buy seed potatoes" appears once, in January, only when potatoes are planned.
- Playwright path at phone size: add a packet, sow from it, step it down, open the shopping list. Screenshot of the Seeds view at 390 px.

---

### U11. Nursery: raising plants

**Goal:** every tray and pot is known until it reaches its bed, and the plan never asks for more seedlings than there is room to raise. Delivers R29: SOW-05 to SOW-11. Could: SOW-14.

**Owns:** `src/domain/nursery/`, `src/features/nursery/`. **Needs:** D4, U1, D2. Uses D8 when present. **Plugs into:** route `#/nursery`, `todayCards`, `taskSources`, `settingsSections` ("Where you raise plants"), `sheetSections` for greenhouses and cold frames.

**Scope:** raising places with capacity in trays; the batch list by place; `trayDemand(plantings, crops, places)` per place per week and `fits(...)`; `modulesToSow(plantsNeeded, method)`; potting-on jobs and the leggy tip; `hardeningPlan(planting, crop, place, forecast)` as day steps; counts and one-tap "up"; spares.

**Acceptance**
- A plan with tomatoes, leeks and brassicas shows trays per place per week. Reducing the windowsill to two trays raises a warning that names the week and the batches.
- 24 leeks multisown four to a cell answers "sow 7 cells" and says the margin.
- Tomatoes with no cold frame get a hardening plan of 14 to 21 days. A forecast frost on day 9 inserts "bring in tonight" and extends the plan. Hardy brassicas get a shorter plan.
- "Leggy" on a batch shows the cure and brings potting on forward to today.
- Planting out a batch moves the same planting to its bed with counts kept (sown 30, up 26, planted 24, spares 2).
- Playwright path: sow, up, pot on, harden off, plant out. Screenshot of the nursery list at 390 px.

---

### U12. Harvest outlook and stores

**Goal:** enough to eat and not too much: see the year's harvest week by week, catch gluts and lean weeks early, and know what is left in store. Delivers R31: PLAN-17, HARV-03, HARV-05, HARV-06, HARV-07.

**Owns:** `src/domain/outlook/`, `src/features/stores/`. **Needs:** D8, D4, D7, U7, C1 (yield and storage data). **Plugs into:** `planViews` ("Outlook"), `journalViews` ("Stores"), `todayCards`, `taskSources`.

**Scope:** `weeklyOutlook(plantings, forecasts, crops, stores, year)` giving for each week and crop whether it comes from the bed or the store and a rough band (none, a little, plenty, glut); lean weeks with fillers from `suggest`; glut detection against household size; `sizing(crop, count, household, ownRecord)`; store items with keep-until dates from crop data, check reminders and "use first"; `pickNow(forecasts, crops, today)` ordered by how long each crop holds; standing crops as a living store.

**Acceptance**
- On the starter plot the outlook shows leeks and parsnips standing from December to February, purple sprouting broccoli in March and April, and flags lean weeks in May.
- Twelve courgette plants for a household of two flags a glut in the peak weeks with options; two plants do not.
- Storing "maincrop potatoes, sack, shed" sets a keep-until date from crop data and a check job every three weeks; "none left" ends them.
- Pick-now puts sweetcorn and calabrese ahead of leeks.
- A "too much" verdict last year lowers this year's suggested count, and the sizing sentence says why.
- Screenshots of Outlook and Stores at 390 px.

---

### U13. Season review and memory

**Goal:** next year starts from what this year taught. Delivers R32: SEED-10, JRNL-06 (variety history), JRNL-07 to JRNL-10, WX-06 (display). Could: HARV-08.

**Owns:** `src/domain/review/`, `src/features/review/`. **Needs:** U7, U1, C1. Uses D8 and U9 when present. **Plugs into:** `journalViews` ("Review", "Compare"), `todayCards`, `taskSources`, `cropSections` ("On your plot").

**Scope:** verdict chips from the planting row after its last harvest and inside the review; the guided review (each crop grown this year with its dates, harvest totals, problems and how the forecast did; four taps and an optional note); notes to next year and `resurface(notes, plan, today)`; "this time in earlier years" for a date or crop; `seasonPace(firsts, frosts)` in days against earlier years.

**Acceptance**
- A verdict takes at most four taps and then shows on the variety's crop page and beside its packet in Seeds.
- A note "sow two weeks earlier" set to "when sowing" appears on Today inside next year's sowing window for that crop and not before. Done hides it for that year.
- The review lists every crop grown with its facts. Any crop can be skipped, finishing marks the year reviewed, and nothing nags afterwards.
- With two seasons of fixtures, Compare shows the first pick of broad beans in both years and says "about 9 days later than last year".
- Screenshots of Review and Compare at 390 px.

---

### U14. Site, rules and ground

**Goal:** the plot as the site sees it: rules, cultivated share, inspections, water arrangements and the state of every piece of ground. Delivers R33: WAT-16, SITE-01 to SITE-05, GRD-01. Could: SITE-06, GRD-02.

**Owns:** `src/domain/site/`, `src/features/site/`. **Needs:** P2, M1, U4, D3. **Plugs into:** `settingsSections` ("My site"), `mapLayers` ("Ground"), `sheetSections` for areas, `todayCards`, `taskSources`.

**Scope:** the private site profile with typical defaults, all editable; `ruleChecks(profile, layout)` for structure footprint and height, tree height, things that need consent, bed and path widths; `groundStates(layout, plantings, today)` and `cultivatedShare`; the inspection checklist and notice countdown; `effectiveWatering(plot, profile, today)` for U3 and U4; site events.

**Privacy:** the profile appears in the owner's own export and nowhere else. Handover, share and print outputs never include it. Fixtures use made-up details.

**Acceptance**
- With a 75% threshold the starter plot's cultivated share is shown with what counts and what does not, and changes when a bed is set to fallow.
- A shed drawn at 2.5 m by 3 m against a 1.9 m by 2.6 m rule shows a caution with the rule's text, and the editor still saves.
- An inspection ten days ahead raises the checklist once. A notice entered today shows its 28-day deadline and a recovery list.
- "Cans only", or a ban whose dates include today, changes Today's watering suggestions to cans.
- A test asserts that handover and share outputs contain none of the profile's private fields.

---

### U15. Time away

**Goal:** leave the plot for a fortnight without losing crops, and come back to a short list. Delivers R34: SITE-07, SITE-08.

**Owns:** `src/domain/away/`, `src/features/away/`. **Needs:** D3, D4, U4. Uses D8, D9 and U11 when present. **Plugs into:** route `#/away`, `todayCards`, `taskSources`.

**Scope:** `awayPlan(absence, beds, bedWater, forecast, plantings, forecasts)` giving beds that will cope, beds to soak and mulch before leaving, helper visits by day with cans per bed, and what to pick first; normals beyond the 16-day forecast, said plainly; prep jobs in the last three days; the helper's handover as one page and one image, shared through the phone's share sheet or printed; proposals to move sowings and potting on around the dates.

**Acceptance**
- July fixture, ten dry days away: seedlings and courgettes need helper visits on named days; established onions and parsnips "will cope"; every line has a reason.
- The same fixture with 30 mm forecast in the middle needs fewer visits and names the rain.
- The handover fits one A4 page and one phone-height image, and contains bed names, cans, days and what to pick, and nothing else. Screenshots attached.
- A sowing due inside the dates produces a proposal to sow before or after, inside the crop's window. Dismissing leaves the plan alone.
- On the first day back, Today opens on the catch-up list once.

---

### U16. Compost and fertility supply

**Goal:** know how much compost there is, when it will be ready, and which beds get it. Delivers R35: GRD-03, GRD-04. Could: GRD-05.

**Owns:** `src/domain/fertility/`, `src/features/compost/`. **Needs:** U8, U3, D5. **Plugs into:** `sheetSections` for compost bays, route `#/compost`, `todayCards`, `taskSources`.

**Scope:** a bay's life (filling, resting, ready, empty) with dates and a ready window worded "about"; `compostNeed(beds, depthCm)` at 10 litres per square metre per centimetre; `baySupply(bays)`; the shortfall and a choice of beds, ranked by next year's hungry crops and time since the last compost, or "buy about n bags"; logging compost on a bed from a bay draws the bay down.

**Acceptance**
- Nine beds of 3.6 m² at 2.5 cm need about 810 litres. With one bay ready the screen shows the shortfall and proposes beds, each with a reason.
- Marking a bay full sets a ready window; turning it brings the window forward; "ready" raises one Today card.
- "Composted Bed 3, 90 litres from Bay 2" lowers the bay and writes the ledger line.
- Screenshots at 390 px.

---

### Order and threads

New packages start once the Release 2 contract PR has merged and the packages they need are on `main`. Suggested order by value to this owner: D9, U10, U11, U15, U12, U13, U14, U16.

| Thread | Already has | Then |
|---|---|---|
| 1 | F0, P2, X1 | Release 2 contract PR, then U14 |
| 4 | C1, D6, U7 | U10, then U13 |
| 5 | D2, U4, D8, U9 | D9 |
| 6 | D3, U3, U8 | U15, then U16 |
| 7 | D4, U1, U6 | U11 |
| 8 | D5, U5, D7 | U12 |

The additions in 5.1 marked "later" are done by the thread that owns the package, between its own packages. X3 (the audit) still goes last and covers the new screens.

## 6. Open questions for the owner

(to come)
