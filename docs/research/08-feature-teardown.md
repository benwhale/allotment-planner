# 08 — Feature teardown of existing tools

Research date: 23 Dec 2026. Builds on `01-existing-tools-and-pain-points.md` (overview and complaints). This document goes one level down: what each product actually does, feature by feature, so that every capability is consciously included or excluded.

## 0. How to read this (evidence quality)

- **Nothing here is hands-on.** No account was created in any product. Evidence is vendor feature pages, help centres, user guides, docs sites, App Store listings and version histories, read on 23 Dec 2026.
- **Read directly (strongest evidence):** the GrowVeg Garden Planner user guide PDF (62 pages, v2.5, read in full); Seedtime help-centre articles (18 read as raw text); Planter docs articles (9 read as raw text); Rachio's Weather Intelligence support article (raw text).
- **Read through a page-summarising fetch tool (good, but paraphrased):** every other vendor page cited. Wording is the tool's paraphrase, not a quote.
- **Search-snippet only, marked *(snippet)*:** Hydrawise, Planta/Greg, Smart Gardener, Growstuff's prediction code, Tend's yield-per-bed claim, GrowVeg's "130 new garden objects" video.
- **Could not reach:** Seedtime's public feature-request board (`seedtime.nextplease.io`, "suspended by its owner"); Tend's crop-planning page (404); Farmbrite (404); Garden Party's GitLab README (403); Jninty's source tree (GitHub access not available; the design doc on raw.githubusercontent.com was readable); Gardenize's feature page (404, the App Store listing was used instead); RHS Grow's web page (404, App Store used). No Canny/UserVoice boards were found for any product. No YouTube transcripts were reached. Agrivi and Heirloom were not reached.
- **The GrowVeg guide is old.** It describes the Flash-era planner (v2.5). The current planner has been rebuilt; the current marketing page confirms the same concepts still exist (layers, structures that shift dates, follow-on plans, succession view, rotation warnings, plant list, reminders) and adds locking, send-to-back and templates. Details below that come only from the old guide are marked *(guide v2.5)*.
- **Cell values in the matrix:** **Y** = stated by the vendor; **P** = partial, limited, paid-only or beta; **N** = vendor says no, or the docs make its absence clear; **–** = not mentioned in anything reached (this is *not* the same as "no").
- **Conflicts with doc 01**, found in this pass: Leaftide lifetime price is now £129 (the £99 offer has ended); Leaftide states it has **no offline mode** and **no seed inventory**; Vercro's own comparison page says rotation "is checked against each bed's history when you plan", whereas doc 01 recorded "explicitly no rotation" (treat as partial and unverified); Planter's App Store listing says 130+ plants and 2,400+ varieties while its website still says 80+ and 1,000+.

## 1. Feature matrix

Columns: **GV** GrowVeg Garden Planner + Journal · **VP** VegPlotter · **ST** Seedtime · **PL** Planter · **FR** Fryd · **LT** Leaftide · **VC** Vercro · **MP** myPatch · **PT** Plantelli · **JN** Jninty (open source).

Other products (Croppa, Seed to Spoon, Gardenize, RHS Grow, Hortisketch, Permapeople, Growstuff, Tend, Smart Gardener, Seed Keep) are covered in section 2 and named in the matrix notes where they are the best example.

### 1.1 Plot, beds, structures

| Feature | GV | VP | ST | PL | FR | LT | VC | MP | PT | JN |
|---|---|---|---|---|---|---|---|---|---|---|
| To-scale map of the whole plot | Y | Y | Y Layout module | P grid of squares; new shapes in 4.x | P per-bed planner | Y | P beds drawn to scale if sized; no drawing | N bed list | N named beds | Y |
| Non-rectangular beds | Y lines with curve handle, circles, triangles | Y rectangle, circle, irregular | P paid tiers only; free = 8 rectangles | P rounded, oval, tower | – | – | N | N | N | – |
| Trace over satellite or own overhead photo | N | N | N | P custom backgrounds (paid) | N | **Y** satellite or uploaded photo | N | N | P photographs beds, AI finds plants | N |
| Type exact dimensions; unit choice | Y edit box; metric or feet | **Y** mixed units typed ("10yards 3ft"), incl. rods, poles, perches; measure tool | Y width and length; metric | P | – | Y real sizes | P rough sizes | – | – | – |
| Layers, locking, edit layout without moving plants | **Y** 5 layers (structures, plants, text, irrigation, layout); lock; send to back | – | Y layers panel; "planting locations" vs "landmarks" | P layers menu toggles | – | – | n/a | n/a | n/a | – |
| Structure library | **Y** sheds, greenhouses, cold frames, grow bags, baskets, arbours, trellis, paths, beehives, coops; "130+ objects" *(snippet)* | P greenhouse, shed, fence, path (users want more) | P landmarks: house, tree, fence, custom shape and colour | N | – | P "garden features": compost bin, worm farm, water butt, cold frame, hens, each with own timeline and tasks | N | N | N | – |
| Protection structures shift a crop's dates | **Y** plant fully under a cloche, cold frame, row cover, greenhouse, polytunnel (heated or not) is tagged; weeks of extension editable per category | N | P winter algorithm: none / one cover / two covers | N | N | P indoor heat start changes dates | N | N | N | N |
| Irrigation layout and parts list | **Y** drip parts on own layer; parts list as count, length or area; "add 10%" advice | N | N | N | N | N | N | N | N | N |
| Water butts, compost bays as objects | Y (irrigation layer) | – | P as landmark | N | – | Y as garden feature with tasks | N | N | N | – |
| Pots and containers | Y | Y any bed can be a pot | P vertical planter set-up | P tower | Y balcony | **Y** pot designer, plants per pot, 10 free | – | Y containers, windowsills | Y | – |
| Compass orientation and plant-height indicators (shade planning) | N | N | N | **Y** short / medium / tall / extra tall, used with compass | P light is a score factor | N | N | N | N | N |
| Seed-tray layout for indoor sowings | N | N | N | **Y** tray sizes, seedling icons (paid) | N | N | N | N | N | N |
| Undo/redo, multi-select, copy and paste a bed | Y | P copy rows, duplicate plan | Y select tool | Y | – | P "select several" | n/a | n/a | n/a | – |
| Time control on the map | Y month drop-down *(guide v2.5)*; "succession view" today | **Y** month selector plus yearly timeline | **Y** date slider | – | P season overview | P seasonal views | P now / this autumn / next spring | N | N | P phase 3 "season layers" |
| Starter templates / done-for-you plans | Y five templates | N | Y "Garden Blocks" perpetual harvest plans | N | Y templates from experienced growers | N | N | N | N | N |
| Auto-fill empty space | N | N | N | N | **Y** "magic wand" fills gaps by conditions and season | N | N | N | N | N |

### 1.2 Plants, varieties, spacing

| Feature | GV | VP | ST | PL | FR | LT | VC | MP | PT | JN |
|---|---|---|---|---|---|---|---|---|---|---|
| Built-in library (vendor figures) | 408 plants, 21,657 varieties | – | 2,670+ veg/herb varieties, 37 flowers | 130+ plants, 2,400+ varieties (App Store) | "4,000+ varieties" | 1,300+ plants, 1,500+ varieties | 300+ crops, 1,700 varieties | 240+ UK crops | 12 plant types | built-in guides |
| Custom plants and varieties with own spacing and dates | Y variety of a generic icon; half-month sow/plant/harvest boxes | P capped 1 / 3 / unlimited by tier | P paid | **Y** free | Y | P 5 free | – | – | – | Y |
| Supplier catalogue varieties and buy links | Y | N | Y own store | P variety tags | – | P suppliers (paid) | N | N | N | P supplier field |
| Row spacing vs block spacing, plant count computed | **Y** two spacings per plant; count shown while dragging | Y single, row or SFG block by context; handles stretch to bed edge | Y stretch footprint, plants added by spacing | P per-square counts; row option | – | Y | – | Y spacing data | N | – |
| Square-foot mode | Y | Y | P | Y core model | – | N | N | N | N | N |
| Intercropping in one space | P overlap allowed | – | – | Y (4.x) | Y mixed culture | – | – | – | N | – |
| Perennials, fruit trees and bushes as long-lived objects | P placed and carried over; no care routine | Y scheduled by month, stay year to year | P paid custom perennials; fruit not built in | – | – | **Y** species care routines, pruning windows, age, pollination and chill-hour tools | – | – | P hedge example | – |
| Plant info card: family, soil, position, frost tolerance, feeding, companions, harvest signs, troubleshooting | **Y** *(guide v2.5)* | Y | Y "How-to" tab with videos per task | Y incl. germination temperature | Y | Y | Y | Y checked against named sources | Y | Y |

### 1.3 Calendar, frost, succession, rotation, companions

| Feature | GV | VP | ST | PL | FR | LT | VC | MP | PT | JN |
|---|---|---|---|---|---|---|---|---|---|---|
| Dates from local frost dates, overridable | **Y** nearest of 5,000+ stations; map pin; manual edit | Y frost + monthly climate; per-plan location | Y | Y | P | Y | Y | Y | P zone and region | Y |
| Climate-based windows (not just frost offsets) | N | P | N | **P beta**: daily normals, frost odds, soil temperature, heat and cold tolerance per plant | N | **Y** WorldClim normals, day length | N | P soil temperature at seed depth | N | N |
| Sow indoors / harden off / plant out as separate steps | P indoors and outdoors bars; no harden-off step | P sow indoors, sow outside, plant out, harvest, remove | Y seeding, bed prep, transplant, cultivate, harvest | P | – | **Y** sown, germinated, potted up, hardened off, planted out | P "started indoors" stage | P | N | P |
| Year timeline (Gantt) | P plant-list bars, half-month resolution | Y | **Y** monthly, yearly and horizontal timeline; drag to move | P growing calendar | P | P per-plant season timeline | N | N | P season calendar | Y |
| "What can I sow now" | Y filter by sow / plant / harvest month | Y | P AI suggestion | Y plus "in my seed box" filter | Y sowing calendar | P "is it too late" tool | **Y** Still time / Tight / Overwinters / Not yet | Y | – | – |
| Succession as a repeat series | P manual "in-ground" months per plant + month view | P spreads sowings across months | **Y** "add succession" at the crop's default interval; link series and drag them together | N ("coming") | P pre- and post-crops | – | P next crop queued behind "Out yet?" | – | N | – |
| Bed-becomes-free prompt | N | N | N | N | N | P "clearing" stage | **Y** "Out yet?" with "Yes, lifted / Not yet" | N | N | N | 
| Overwintering crops carry into next year | **Y** auto-copied to follow-on plan from January | Y | Y copy calendar | – | – | Y | Y record does not reset | Y | P overwintering list | P |
| Rotation warning from history | **Y** up to 5 linked plans; area flashes red when the plant is picked up; fades with age; can be ignored or switched off | Y "clash warnings", sensitivity setting | N | N | P "coming soon"; a factor in the score | Y per bed: warns inside 3 years, keeps 10 | P *(conflicting sources)* | Y family history by bed | N | N |
| Rotation is spatial (area-based, not bed-id based) | **Y** | – | n/a | n/a | – | N per bed | – | N | n/a | n/a |
| Back-fill earlier years to seed rotation history | **Y** explicit tip in guide | P | n/a | n/a | – | – | – | – | n/a | n/a |
| Companion indicators | Y heart button filters list to evidence-backed companions only ("502 studies") | Y | Y | **Y** green/red circles between neighbours; red has a darker core for colour-blind users | **Y** 0–100% score from neighbours, soil, light, space, season | Y checker | – | Y | N | P planned |

### 1.4 Tasks, weather, watering, soil

| Feature | GV | VP | ST | PL | FR | LT | VC | MP | PT | JN |
|---|---|---|---|---|---|---|---|---|---|---|
| Tasks generated from the plan | P twice-monthly email; Journal shows next two weeks | Y unlimited on all tiers | Y | Y paid | Y paid | Y | Y from 300-crop rule catalogue | Y | Y | Y rule engine |
| Custom and recurring tasks attached to a bed, structure or planting | N | **Y** repeat every n days/weeks/months/years (tier-capped) | P paid custom tasks | Y | Y | Y custom routines; can turn built-ins off and re-add | – | – | – | **Y** rules: relative to last/first frost, seasonal, fixed date; filter by species/tags |
| Short daily list with a reason per job | N | N | N | N | N | P "Coming up" today + 7 days | **Y** about five jobs, grouped by place, "Why today?", "done for the day" | Y | **Y** ordered, grouped by bed, reason under each | P |
| Moving one date moves its dependants | N | – | **Y** move seeding → all follow; move transplant → bed prep and cultivating follow; bed prep moves alone | P "tasks that follow date updates" (4.1.01) | – | Y | P | – | n/a | N |
| Completing late re-flows the schedule | N | – | **Y** | – | – | **Y** confirm a stage and later dates shift | P | – | n/a | N |
| "Not yet" / snooze / turn off per prompt | N | P | P | P edit due date | P "thin out the task list" | **Y** Confirm / Not yet (+7 days) / Turn off | Y | – | Y "Checked, still moist" | Y dismissedAt |
| Evening or time-of-day jobs | N | N | N | N | N | N | **Y** "tonight" jobs, e.g. slugs at dusk | N | N | N |
| Notification channel | email | – | – | push | push | push + email digest (weekly free, daily paid) | email only, max twice a week; no push | – | – | push |
| Forecast shown | Y (Journal) | N | P paid: forecast and history | N | P tasks use live weather | Y | Y | Y + historical comparison | Y | Y widget |
| Frost alert that names the plants at risk | N | N | N | N | – | **Y** dashboard card + push, email fallback | P protect jobs | Y | Y with suggested actions | P frost push |
| Other severe-weather flags (heat, wind, hail, heavy rain) | N | N | N | N | – | N | – | – | **Y** | N |
| Per-bed water balance from rain and ET0 | N | N | N | N | N | N | N | P watering reminders from forecast | **Y** 7-day rain, 48-hour forecast rain, 3-day ET0 against a weekly need in mm per bed | N |
| Verdict shows its numbers | n/a | n/a | n/a | n/a | n/a | n/a | n/a | – | **Y** "17 mm short", litres and minutes on the wand | n/a |
| Manual "watered" log, one / group / all | P Journal "last watered" | N | N | N | – | **Y** plus a page of last-watered per item | – | – | Y "Watered it" | P journal activity |
| Rain counted as watering | N | N | N | N | N | P asks "did it rain?", one tap | N | P | **Y** automatic | N |
| Covered beds excluded from rain; tree-root or shade effects | N | N | N | N | N | N | N | N | P "established, deep-rooted plants get adjusted needs" | N |
| Soil temperature | N | N | N | P climatological (beta dates) | N | P claimed | N | **Y** at seed depth | N | N |
| Amendment / feeding log per bed | N | N | P bed-prep tasks; amendments in inventory | N | P soil and fertiliser tips | P fertilising log; custom fertilisers and soil mixes (paid); yearly compost estimate | P "did" records by bed | – | P N-P-K rate by plant type; pH flag | P activity types |
| Soil test or pH record | N | N | N | N | N | N | N | N | N | N |

### 1.5 Journal, growth, harvest, seeds, problems

| Feature | GV | VP | ST | PL | FR | LT | VC | MP | PT | JN |
|---|---|---|---|---|---|---|---|---|---|---|
| Notes and photos linked to a planting or bed | P Journal is a separate product from the planner | Y on plantings and jobs (5/yr free) | Y tags, search, link to planting | Y notes and events on a plant (paid) | Y photos and voice notes | Y | Y bed-by-bed "Record" | P grow-log photos | – | **Y** 3-tap photo-first quick log |
| Growth stages tracked per planting | N | N | N | N | P "seed to harvest" | **Y** nine stages; separate set for perennials (bud break, flowering, fruiting, leaf fall) | Y started indoors / growing / worth a look / picking / resting / finished | – | P four health states drawn on the plant | P milestones: first sprout, flower, fruit, peak harvest |
| Stage prompts ("is it flowering yet?") | N | N | N | N | N | **Y** | Y "worth a look", "is this still going?" | N | N | N |
| Predictions re-flow from confirmed stages or actual dates | N | – | Y from task completion | P | – | **Y** | P | – | n/a | N |
| Temperature-driven harvest prediction | N | P "harvest prediction" (timing only, method not stated) | P winter slowdown by zone and covers ("experimental") | N | N | **Y** growing degree days from 1970–2000 monthly normals, max capped at 30 °C, day-length check; "a typical year" — *not* this year's weather | N | P timings count from sowing | N | N |
| Failure / outcome recorded | N | N | N | N | – | Y "flowering failed" cancels later predictions | – | – | P | Y thrived / ok / failed / unknown |
| Season review | Y progress reports, year-end summary | N | Y analytics | P garden summary | – | Y season review, plant by plant | P | Y season totals | N | P year-over-year |
| Harvest log with quantity | Y (units unverified) | P as a note | Y oz or lb; "final harvest?" flag; logged from the harvest task (top tier) | N | – | **Y** items, g, kg, lb, bunches + quality rating | **Y** "Picked some" / "Picked the last of them", weight or count | Y weight | N | P weight on journal entry |
| Harvest value against shop prices | N | N | **Y** default price per crop, editable; ROI total | N | N | N | N | Y | N | N |
| Harvest charts | P | N | **Y** weekly bars, by-crop ring, top crop, best harvest, harvest streak | N | N | P totals | – | P | N | N |
| Seed inventory | N "coming soon" | N | Y top tier | **Y** free | P "seed manager" *(listing only)* | **N** stated | – | – | N | **Y** |
| Seed fields | – | – | name, category, quantity, expiry date, linked crop and tasks, store name and website, calendar | year bought or saved, fullness (full / mostly full / nearly empty / empty), source, notes | – | – | – | – | – | quantity + unit (packets, g, oz, count), purchase and expiry dates, own germination %, cost, storage location, brand, supplier |
| Stock decremented when a sowing is completed | N | N | **Y** prompt for quantity used | N | – | N | N | N | N | P plant links to seed |
| Plan filtered by seeds owned | N | N | – | **Y** "in my seed box" filter on plants and calendar | – | N | N | N | N | – |
| Shopping list from the plan | **Y** plant list with counts and buy links; parts list | N | P | Y garden summary to PDF or CSV | – | – | N | N | N | – |
| Pest and disease guides | Y | Y | P | Y incl. beneficials | Y | P | Y rules | Y | **Y** least-harm treatment ladder, pre-harvest intervals | Y |
| Photo diagnosis | N | N | N | N | N | N | Y "describes, does not diagnose" | N | Y with confidence % | N |
| Problem recorded against a bed and fed into rotation | N | N | N | N | N | P sighting logged | P confirmed problem becomes a job | N | N | N |

### 1.6 AI, sharing, data, platform, price

| Feature | GV | VP | ST | PL | FR | LT | VC | MP | PT | JN |
|---|---|---|---|---|---|---|---|---|---|---|
| AI | N | N | Y credits: seeding-date and companion suggestions | N | P magic wand | N | **Y** rules decide, AI only explains and answers; monthly caps | N | Y photo → beds; diagnosis | N "coming soon" |
| Read-only share link | Y publish to web, re-publish | Y | – | P screenshot | community | Y public garden page | – | – | N | N |
| Second person can edit | N one household | **Y** one other person (top tier) | N | N | N | N | N | N | N | P self-host sync |
| Print | **Y** fit to n pages, custom scale, high contrast | Y snapshot | Y calendar and journal | Y summary PDF/CSV | – | – | – | – | – | – |
| Full data export | N image or PDF only | N | N ("planned") | P CSV summary | – | **Y** JSON/CSV zip with photos | – | – | – | **Y** ZIP backup and restore |
| Import from other tools | N | N | N | N | N | N stated | N | N | N | N planned |
| Copy forward to next year | **Y** choose layout / text / all plants / perennials only | Y duplicate plan | Y copy calendar and layout | Y copy, archive | Y | Y continuous history | Y | Y | – | Y seasons |
| Offline | N | N | N | – | – | **N** stated | – | **Y** PWA | P data on device | **Y** |
| No account needed | N | N | N | N | N | N | N | N | **Y** | **Y** |
| Platforms | web | web, iOS, Android | web, iOS, Android (layout web-first) | iOS, Android, Fire, web (paid) | iOS, Android, web | web, iOS, Android | web (home-screen), iOS, Android | PWA, iOS | iOS, Android, web | PWA |
| Price (as listed) | £25/yr recurring or £35 one year; 5 plans/yr; 7-day trial | free capped; two paid tiers | free capped; $84/yr; $168/yr | free 1 garden; £24.99/yr | free; £9.99/mo, £44.99/yr, £179.99 lifetime | free capped; £5/mo; £129 lifetime (closed) | free 3 plots; £4.99/mo or £39/yr | free 2 beds; £0.99/mo or £7.99/yr | free, donations | free self-host; $49.99/yr sync |

## 2. Products outside the matrix (short notes)

- **Croppa** (App Store): visual multi-bed layouts; view past, present or future garden states; harvests with weights and photos; succession; "Plant Progress" across gardens; "What to plant now"; copy planting; back-date gardens up to 180 days; perennials added 2026; free gardens capped at 20×20 ft; subscription listed at $24. No weather, reminders or seed inventory mentioned. https://apps.apple.com/us/app/croppa/id6743822052
- **Seed to Spoon** (App Store): visual planner with companion alerts; indoor seed-starting mode; estimated sprouting *and* harvest dates per planting; frost and heat-wave alerts; Growbot photo ID and chat; own photo as the plant icon; vertical planter presets; "blank space" bed fill (grass, dirt, mulch); recipes and preserving tips; health-benefit filters. Premium $46.99/yr. https://apps.apple.com/us/app/id1312538762
- **Gardenize** (App Store): journal of plants, areas and events with custom activity types; recurring reminders; **draw on photos** (mark where bulbs are); wishlist; spreadsheet export (Plus); AI care notes; share garden outside the app. No map, no sowing calendar. https://apps.apple.com/us/app/gardenize-garden-plant-journal/id1118448120
- **RHS Grow** (App Store): plant ID; 35,000-plant finder with UK-native and pollinator filters; ChatBotanist with voice; plant collections with care tips; journal; "Around the garden" grouping of routine care (added after task-overload complaints); biodiversity badges. Not a veg planner. https://apps.apple.com/gb/app/id1672078225
- **Hortisketch + Garden Manager** (Garden Savvy): free-draw "create tool"; lockable structures; plans up to 12 acres; calendar that covers indoor sowing, hardening off and transplanting and updates with the layout; inventory manager for plants and seeds; favourite suppliers; in-plan shop; GardenAI. Free = one 15×15 ft plan; $59.99/yr. https://gardensavvy.com/hortisketch/
- **Permapeople**: 8,500+ CC BY-SA plant profiles with JSON API; designer with seven permaculture layers and guild palettes; trace over satellite or drone image; export to PDF and XLSX with plant counts; journals with year-over-year comparison; seed and cuttings exchange; sketch without an account. https://permapeople.org/
- **Growstuff** (open source, since 2012): crops, plantings, harvests, saved-seed listings with trade preference; open data and API; new "planting suggestions" by latitude and season. Its code predicts first and last harvest as *planting date + the crop's median days observed across members*, and shows a percentage-grown progress bar *(snippet from source code)*. https://www.growstuff.org/
- **Tend** (market garden): crop library pre-filled with spacing, days to maturity and expected yield; notes convert to tasks; plan changes update linked tasks; offline mode; harvest logged against a planting in a bed gives yield per row-foot *(snippet)*; seed-to-sale traceability. https://www.tend.com/
- **Smart Gardener** *(snippet)*: generates a plan from household size; weekly to-do email; ticking a to-do time-stamps it into the journal automatically. https://www.smartgardener.com/home/to_dos
- **Seed Keep** (iOS, free): scan a seed packet to fill in details; shows days to maturity, seed-saving suitability and **estimated remaining storage life**; sort by estimated viability; groups, favourites, archive; "recently deleted" for 30 days; CSV export; frost dates from 15 years of local weather; toxicity warnings. https://apps.apple.com/us/app/-/id6745489290
- **AI newcomers**: App Store search shows a crowd of "AI garden design" apps that restyle a photo of a garden; only one listing ("AI Garden Planner: Grow Smart") claims bed layouts plus a planting calendar. None was found that turns a photo into a planting plan. Plantelli's "photograph your beds and the AI finds each bed and plant" is the most relevant AI onboarding idea. *(listings only, unverified)*
- **Not reached / status unknown**: Kitchen Garden Planner (Gardener's Supply), Almanac planner (a GrowVeg white-label per doc 01), Garden Party, Farmbrite, Agrivi, Heirloom, OpenFarm (shut down per doc 01).

## 3. Best implementation of each area, and why

**Map drawing — GrowVeg, with VegPlotter's unit handling.** GrowVeg's layer model is the part to copy: every object knows its layer, and choosing a layer dims the rest so you cannot grab a plant while moving a bed. On a phone this matters even more than on a desktop. Its curve-handle lines, exact-dimension edit box and "move everything by x, y" when the plot is resized are small things that remove real pain. VegPlotter adds allotment-native units (rods, poles, perches) and typed mixed units, a measure tool, and row handles that stretch to the bed edge. Leaftide and Permapeople let you trace over a satellite or uploaded photo, which is the fastest honest way to get a first plot outline.

**Structures — GrowVeg.** Not for the icon count but for one idea: a protection structure is a *rule*, not a picture. A plant wholly under a cloche, cold frame or polytunnel gets its sow, plant and harvest dates shifted by a per-category number of weeks the user can tune. Leaftide's "garden features" add the complementary idea that a water butt, compost bay or cold frame has its own timeline and tasks.

**Plant data and spacing — GrowVeg for structure, Planter for access.** GrowVeg stores two spacings per crop (in-row × between-row, and equidistant for blocks) and shows the plant count live while you drag; varieties can override spacing and dates at half-month resolution. Planter gives unlimited custom plants and varieties free, and its beta climate-based dates model each plant's heat ceiling, cold stall point and germination soil temperature rather than a single frost offset.

**Calendar — Seedtime.** Tasks hang off each other (bed prep and cultivating depend on transplanting; everything depends on seeding), so dragging one bar moves exactly the right dependants. Each schedule exposes the six numbers that matter: sow offset from frost, days to transplant, days to maturity, harvest-window length, spacing, succession interval. Marking a task done late shifts the rest.

**Succession — Seedtime for the calendar, Vercro for the plot.** Seedtime's "add succession" clones a planting at the crop's default interval and lets you link a series and drag it as one. Vercro's "Out yet?" prompt closes the loop at the bed: when a crop is due to finish it asks, shows what is queued for that bed, and frees the space on "Yes, lifted". GrowVeg's in-ground months plus month view are the original but entirely manual.

**Rotation — GrowVeg.** History is spatial (where on the plot, not which bed id), up to five years, and the warning appears at the moment of decision: pick up a brassica and the places brassicas grew light up, fainter for older years. It can be ignored or turned off, and the guide tells users to back-fill past years. Leaftide's rule is simpler to explain (warn within 3 years, keep 10) but per bed only.

**Companions — Planter for display, GrowVeg for honesty.** Planter draws a green or red dot *between* two neighbours, with a darker core on red for colour-blind users, so the relationship is shown where it applies. GrowVeg restricts itself to pairings with published evidence. Fryd's single 0–100% "fit" score folds neighbours, soil, light, space and season together; attractive, but it hides the reason.

**Daily tasks — Vercro and Plantelli.** Both cap the day to a handful of jobs grouped by place, each with a reason, and both treat "nothing to do" as a successful outcome ("you're done for the day"; a correct skip keeps the streak). Vercro is explicit that rules decide and AI only explains, and limits email to twice a week.

**Watering — Plantelli; Leaftide for logging.** Plantelli is the only product found with a per-bed water balance: rain over the last 7 days, forecast rain for 48 hours and ET0 for 3 days against a weekly need in mm, giving "water now / water light / skip" *with the shortfall in mm, litres and time on the hose*, plus a "checked, still moist" answer that corrects the model. Leaftide has the better manual flow: water one plant, a group or everything, and a one-tap "yes it rained" that counts as watering. Nobody models covered beds, tree roots or shade.

**Growth tracking and prediction — Leaftide.** Nine named stages, prompts in the next-seven-days list ("is your tomato flowering?"), Confirm / Not yet (+7 days) / Turn off, later dates shift on confirmation, a logged failure cancels downstream predictions, and confirmed dates are kept per variety for next year. Its growing-degree-day model is climatology only ("what a typical year would give"). **No product found updates a harvest prediction from this season's actual temperatures, or from an observation such as plant height or first flower date.** That is the open ground for this project.

**Harvest — Vercro for capture, Seedtime for review.** Vercro's two buttons ("Picked some", "Picked the last of them") capture the fact that matters for the plan — is the bed still occupied — as well as the weight. Seedtime asks "is this your final harvest?" on task completion, then gives weekly bars, a by-crop ring and a value total. Leaftide adds a quality rating and flexible units (items, bunches, kg).

**Seed inventory — Jninty's fields, Planter's interaction, Seedtime's linkage.** Jninty has the fullest record (quantity with unit, purchase and expiry dates, own germination %, cost, storage location, supplier). Planter's four-step fullness estimate (full / mostly full / nearly empty / empty) is the right level of effort for a packet, and its "in my seed box" filter turns stock into planning input. Seedtime decrements stock when the sowing task is completed. Seed Keep estimates remaining storage life and sorts by it. Nobody combines all four, and nobody links low stock to a shopping list.

**Journal — Jninty and Fryd for capture, GrowVeg for the look-back.** Three taps, photo first; voice notes; then a year-end summary that feeds next year's plan. Gardenize's draw-on-photo is a neat extra.

**Data ownership — Leaftide and Jninty.** One zip of JSON/CSV with photos (Leaftide); local-first with a restorable backup and no account (Jninty). GrowVeg, Seedtime and VegPlotter offer print or image only.

## 4. Ideas worth stealing from adjacent domains

**Smart irrigation controllers**

- **Rachio: one skip per cause, each with a number.** Rain skip sums observed rain for the last 24 h and forecast rain for the next 24 h against a user threshold (default 1/8 inch, range 1/16 to 3/4). Freeze skip compares observed temperature with a threshold (default 0 °C). Wind skip has its own. Saturation skip runs a soil-moisture balance from ET and skips when the balance will stay above the allowed depletion until the next run. The user sees *which* rule fired. Source: https://support.rachio.com/en_us/rachio-weather-intelligence-B153wIJKD
- **Rachio: check twice.** The forecast is checked 12 hours and again 1 hour before; a decision can be reversed and the user is told. For us: recompute on app open and show "changed since this morning because the forecast dropped from 6 mm to 1 mm".
- **Rachio: honest FAQ about wrong forecasts** ("it skipped and it didn't rain"), a sensitivity setting, and a choice of weather source that "self-heals" to the next station after three days of silence, with a notice. For us: show the weather source and its age; fall back and say so.
- **Rachio: the soil is a sponge / a fuel tank with miles left.** A plain metaphor for field capacity and allowed depletion. The moisture graph is: previous balance + irrigation + rain − crop evapotranspiration = today *(snippet from Rachio community)*.
- **Hydrawise: "water saved" against a three-year baseline** *(snippet)*. For us: "rain did 23 of your last 30 waterings" is a satisfying, true summary. https://www.hydrawise.com/node/91
- Gardena was not reached.

**Plant-care apps**

- **Plantelli: "checked, still moist" is a first-class answer**, and the streak counts correct skips. Doing nothing, correctly, is rewarded. https://plantelli.com/
- **Planta: watering interval resets from the actual watering date, early or late** *(snippet)*; snooze returns in two days *(snippet)*. Known failure: an accidental "watered" tap cannot be undone *(snippet, user review)* — every log needs undo.
- **Planta: a light meter using the phone camera** *(snippet)*. For us: at most a per-bed sun-hours note; low value.

**Brewing trackers (Brewfather)**

- **Batch lifecycle with fixed statuses** (planned → brewing → fermenting → conditioning → completed → archived), and archived batches become read-only. A planting is a batch: planned → sown → germinated → planted out → cropping → cleared → archived.
- **Estimated and measured values live side by side**, and a dashboard shows "overdue planned" and "bottling soon (7 days)". For us: planned date, predicted date and actual date on one row; "harvest starting soon (7 days)".
- **Readings over time on a chart with a predicted end point.** For us: height or leaf-count observations plotted against the expected curve.
- **Cost per litre once inventory costs are set.** For us: optional cost per kg; low priority. Source: https://docs.brewfather.app/batches

**Farm tools**

- **Tend: yield per bed-metre from harvest logged against a planting in a bed** *(snippet)*, and a crop profile that carries an *expected* yield so plan and actual can be compared.
- **Tend: notes convert to tasks**; offline field entry.
- **Growstuff: predictions from observed medians.** After two or three seasons, our own records per variety are a better predictor than any catalogue figure.

**Citizen science**

- **Fryd Lab "How did your veg grow?" with Garden Organic** (App Store notes): structured end-of-season questions per crop. For us: a two-minute per-crop review ("grow again? more / same / less; earlier / later?") that feeds next year's suggestions.

## 5. Candidate requirements

Class: **TS** table stakes (most serious tools have it) · **D** differentiator (one or two tools do it well) · **N** novelty (no tool found does it). Value is for a single-user UK allotment tool. "Best" names the strongest example found; where nobody does it, the nearest relative is given.

| id | Requirement (capability) | Who does it best | Class | Value |
|---|---|---|---|---|
| F1 | Draw the plot to scale with beds as rectangles, rotated rectangles, circles and free polygons | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | high |
| F2 | Type exact sizes and positions for any object; accept metres, feet and (optionally) rods/poles | VegPlotter — https://vegplotter.com/features | TS | high |
| F3 | Measure tool: tap two points, read the distance | VegPlotter — https://vegplotter.com/features | D | medium |
| F4 | Trace the plot over an uploaded overhead photo or sketch (kept on device) | Leaftide — https://leaftide.com/features/ | D | medium |
| F5 | Separate "arrange" from "operate": layout objects cannot be moved unless the layout layer is being edited; lock per object | GrowVeg — https://www.growveg.co.uk/garden-planner-intro.aspx | D | high |
| F6 | Layer visibility toggles (structures, plants, labels, water, history overlay) | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | medium |
| F7 | Structure library sized for allotments: shed, greenhouse, polytunnel, cold frame, cloche, fruit cage, compost bay, water butt, trough/tap, path, fence, hedge, tree, stump, bench | GrowVeg — https://www.growveg.co.uk/garden-planner-intro.aspx | TS | high |
| F8 | Protection structures act as rules: a planting wholly under a cloche, cold frame or tunnel has its windows shifted by an editable number of weeks | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | D | high |
| F9 | Non-plant features (water butt, compost bay, cold frame) have their own log and recurring tasks | Leaftide — https://leaftide.com/guide/ | D | medium |
| F10 | Undo and redo for every edit and every log entry, including accidental "watered" or "harvested" taps | GrowVeg (edits only; no tool found undoes log entries) — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | high |
| F11 | Multi-select, duplicate and copy a whole bed with its contents | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | medium |
| F12 | Resize the plot and shift all objects by a typed offset | GrowVeg — same | D | low |
| F13 | Compass on the map and plant-height classes, so tall crops can be placed to avoid (or give) shade | Planter — https://planter.garden/docs/gardens/plant-height-indicators | D | medium |
| F14 | Drip-line / hose layout with a parts list (lengths, counts) | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | D | low |
| F15 | Pots and containers as growing spaces with plants-per-pot guidance | Leaftide — https://leaftide.com/ | TS | low |
| F16 | Seed-tray / module-tray layout for indoor sowings, tracked until planted out | Planter — https://planter.garden/docs/gardens/seed-tray | D | medium |
| F17 | Date scrubber on the map: see the plot on any date, past or future | Seedtime — https://help.seedtime.us/en/articles/8201946-adding-and-editing-crops-in-your-layout | TS | high |
| F18 | Place a crop as a single plant, a row or a block; count computed live from spacing | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | high |
| F19 | Two spacings per crop (in-row × between-row, and equidistant), overridable per variety and per planting | GrowVeg — same | TS | high |
| F20 | Row handles that snap to the bed edge or the next row at correct spacing | VegPlotter — https://vegplotter.com/features | D | medium |
| F21 | Intercropping: two plantings may share space and time without a false clash | Planter — https://apps.apple.com/gb/app/planter-garden-planner/id1542642210 | D | medium |
| F22 | Unlimited custom crops and varieties with own spacing, windows, days to maturity and notes | Planter — https://planter.garden/ | TS | high |
| F23 | Variety record remembers performance notes and past dates across years | Leaftide — https://leaftide.com/learn/stage-prompts-garden-attention/ | D | high |
| F24 | Crop card with family, position, hardiness, feeding, harvest signs and common problems | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | high |
| F25 | Perennials, fruit trees and bushes persist across years with pruning and feeding windows | Leaftide — https://leaftide.com/learn/best-garden-planning-apps/ | D | high |
| F26 | Sowing, planting and harvest windows derived from local frost dates, with manual override of the dates and per-crop override of the offsets | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | high |
| F27 | Windows also respect each crop's germination soil temperature and heat/cold limits, not only frost offsets | Planter (beta) — https://planter.garden/docs/growing-calendar/planting-dates | D | medium |
| F28 | Each planting schedule exposes editable: sow offset, days to transplant, days to maturity, harvest-window length, succession interval | Seedtime — https://get.seedtime.us/features | D | high |
| F29 | Separate dated steps for sow indoors, pot on, harden off, plant out, direct sow | Leaftide — https://leaftide.com/features/ | TS | high |
| F30 | Year timeline of all plantings, draggable, at day resolution | Seedtime — https://help.seedtime.us/en/articles/5715460-rescheduling-and-editing-tasks | TS | high |
| F31 | Moving one step moves only its dependants (sowing moves all; planting out moves bed prep; bed prep moves alone) | Seedtime — same | D | high |
| F32 | "What can I sow now" sorted into still time / tight / overwinters / not yet | Vercro — https://www.vercro.com/ | D | high |
| F33 | Filter the crop list by "can sow / plant / harvest in month X", easy, shade-tolerant, frost-hardy | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | medium |
| F34 | Succession as a series: "every n weeks × k" created in one action, shown and moved as a linked group | Seedtime — https://help.seedtime.us/en/articles/5643715-linking-crop-planting-schedules | D | high |
| F35 | Quantity per sowing recorded on each succession | Seedtime (requested) — https://help.seedtime.us/en/collections/4147859-questions-and-answers | D | medium |
| F36 | "Out yet?" prompt when a crop is due to finish, showing what is queued for that space; one tap frees the bed | Vercro — https://vercro.com/how-it-works | D | high |
| F37 | Gap finder: list beds and date ranges with free space, with crops that would fit the gap | Fryd (magic wand) — https://fryd.app/en-gb/garden-planner | D | high |
| F38 | Overwintering crops carry into the next year's plan automatically | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | high |
| F39 | Rotation history stored spatially (by ground area), so it survives beds being moved or resized | GrowVeg — same | D | high |
| F40 | Rotation warning shown at the moment of placing: affected ground highlighted, weaker for older years, with the reason; can be overridden | GrowVeg — same | TS | high |
| F41 | Back-fill previous years quickly (family per bed per year) to seed rotation history | GrowVeg — same | D | high |
| F42 | Adjustable rotation sensitivity (years per family) and per-warning dismissal | VegPlotter — https://apps.apple.com/us/app/id6695760911 | D | medium |
| F43 | Companion and antagonist marks drawn between the two neighbours concerned, not by colour alone | Planter — https://planter.garden/docs/gardens/indicators | TS | medium |
| F44 | Only evidence-backed companion pairs by default, each with its source | GrowVeg — https://www.growveg.co.uk/garden-planner-intro.aspx | D | medium |
| F45 | Tasks generated from the plan by a rule catalogue; AI never decides a task | Vercro — https://vercro.com/how-it-works | TS | high |
| F46 | Today list capped to about five jobs, grouped by bed, each with a one-line reason and a longer "why today" | Vercro — https://www.vercro.com/ | D | high |
| F47 | Explicit "done for the day" state; a correct "nothing needed" counts as done | Plantelli — https://plantelli.com/ | D | medium |
| F48 | Evening / time-of-day jobs (slug patrol at dusk, close the greenhouse) | Vercro — https://www.vercro.com/ | D | low |
| F49 | Per-prompt actions: Done, Not yet (returns in n days), Turn off this rule | Leaftide — https://leaftide.com/guide/ | D | high |
| F50 | Custom tasks attached to plot, bed, structure or planting, repeating every n days/weeks/months/years | VegPlotter — https://vegplotter.com/features | TS | high |
| F51 | User-editable task rules with triggers relative to last frost, first frost, a stage or a fixed date | Jninty — https://raw.githubusercontent.com/HapiCreative/jninty/main/docs/plans/Jninty-Design-v1.md | D | medium |
| F52 | Completing a task time-stamps it into the journal automatically; completion date editable | Planter — https://planter.garden/docs/tasks/change-dates | TS | high |
| F53 | Completing a step late (or early) re-flows all later predicted dates for that planting | Seedtime — https://get.seedtime.us/features | D | high |
| F54 | Quiet notifications: a digest at most a couple of times a week, plus urgent frost alerts only | Vercro — https://vercro.com/faq | D | medium |
| F55 | Frost alert that names the plantings at risk and the action (fleece, bring in) | Leaftide — https://leaftide.com/features/ | D | high |
| F56 | Other weather flags with actions: heat spike, strong wind, heavy rain, hail | Plantelli — https://plantelli.com/ | D | medium |
| F57 | Forecast and recent weather shown with source and age; weather history kept for season comparison | myPatch — https://apps.apple.com/gb/app/mypatch/id6761283635 | TS | medium |
| F58 | Soil temperature at sowing depth used to gate "sow now" advice | myPatch — same | D | medium |
| F59 | Per-bed water balance from observed rain, forecast rain and ET0 against the crop's need | Plantelli — https://plantelli.com/ | D | high |
| F60 | Watering verdict (water now / light / skip) shows shortfall in mm and an amount in litres or watering-cans | Plantelli — same | D | high |
| F61 | One skip reason per cause with its number and threshold (rain in last/next 24 h, saturation, frost) | Rachio — https://support.rachio.com/en_us/rachio-weather-intelligence-B153wIJKD | D | high |
| F62 | Mark watered for one bed, a group or the whole plot, with optional amount | Leaftide — https://leaftide.com/guide/ | TS | high |
| F63 | "Checked, still moist" / "drier than you think" feedback that corrects the bed's estimate | Plantelli — https://plantelli.com/ | D | high |
| F64 | Rain counted automatically as watering for uncovered beds; covered beds get none | Plantelli (rain); covered beds: nobody | N | high |
| F65 | Tree, hedge and stump root zones raise the water demand of nearby beds; shade lowers it | nobody; nearest: Plantelli "deep-rooted" adjustment — https://plantelli.com/ | N | high |
| F66 | Tell the user when a verdict changed since last view and why (forecast revised) | Rachio — https://support.rachio.com/en_us/rachio-weather-intelligence-B153wIJKD | D | medium |
| F67 | "Rain did x of your last y waterings" summary; butt level estimate from roof area and rain | Hydrawise (savings idea) — https://www.hydrawise.com/node/91 | N | low |
| F68 | Structured amendment log per bed: manure, compost, lime, mulch, green manure, feed, with date, product and amount | nobody; nearest: Leaftide fertilising log — https://leaftide.com/guide/ | N | high |
| F69 | Amendment rules: warn on fresh manure before roots, lime with potatoes; suggest lime before brassicas | nobody | N | high |
| F70 | Soil test and pH record per bed with date | nobody | N | medium |
| F71 | Yearly compost / mulch volume estimate from bed areas | Leaftide — https://leaftide.com/features/ | D | low |
| F72 | Quick log in about three taps from the map: photo first, then bed and type | Jninty — https://jninty-web.pages.dev/ | TS | high |
| F73 | Voice-note or dictated journal entries | Fryd — https://apps.apple.com/gb/app/fryd-vegetable-garden-planner/id1492138640 | D | medium |
| F74 | Journal entries tagged, searchable, linked to bed, planting and variety; photo timeline per planting | Seedtime — https://get.seedtime.us/features | TS | high |
| F75 | Growth stages per planting (sown, germinated, potted on, hardened off, planted out, flowering, setting, cropping, cleared), each with predicted and actual date | Leaftide — https://leaftide.com/features/ | D | high |
| F76 | Stage prompts in the daily list ("are the broad beans flowering?") with Confirm / Not yet | Leaftide — https://leaftide.com/learn/stage-prompts-garden-attention/ | D | high |
| F77 | Measured observations (height, leaf count, first flower, first pod) stored as dated readings and charted against the expected curve | nobody; nearest: Brewfather readings — https://docs.brewfather.app/batches | N | high |
| F78 | Harvest prediction from accumulated temperature using this season's actual weather plus forecast, not only climate normals | nobody; nearest: Leaftide (normals only) — https://leaftide.com/learn/harvest-predictions-gdd/ | N | high |
| F79 | Prediction re-anchors on each confirmed stage or reading and shows a window ("about 12 to 20 June"), with the reason for any shift | Leaftide (re-anchor); window and reason: nobody | N | high |
| F80 | When a crop runs late or early, propose plan changes: delay the follow-on, swap in a faster variety, start the successor in modules | nobody; nearest: Vercro "Out yet?" — https://vercro.com/how-it-works | N | high |
| F81 | Cropping period per planting: expected length of harvest window, "picked some / picked the last", and a prompt if still cropping past the window | Vercro — https://vercro.com/how-it-works | D | high |
| F82 | Record failure or partial failure with cause; cancels downstream predictions and feeds next year's advice | Leaftide — https://leaftide.com/guide/ | D | medium |
| F83 | Winter slowdown: maturity stretched in low light and cold, adjusted by cover level | Seedtime — https://help.seedtime.us/en/articles/5643597-using-the-winter-gardening-algorithm | D | medium |
| F84 | After two seasons, predictions for a variety use the user's own recorded intervals in place of catalogue days | Growstuff (crowd medians) — https://www.growstuff.org/ | N | medium |
| F85 | Harvest log by weight, count or bunches, with optional quality rating and photo, entered from the harvest task | Leaftide — https://leaftide.com/learn/garden-harvest-tracking-yield-recording/ | TS | high |
| F86 | Harvest review: totals by crop and week, yield per square metre of bed, best and worst varieties | Seedtime (charts); yield per area: Tend — https://help.seedtime.us/en/articles/14471915-records-analytics-harvest-tracking | D | medium |
| F87 | Harvest value against editable shop prices | Seedtime — same | D | low |
| F88 | End-of-season two-minute review per crop (grow again? more or less? earlier or later?) feeding next year's plan | GrowVeg year-end summary; Fryd Lab — https://www.growveg.co.uk/garden-planner-intro.aspx | D | medium |
| F89 | Seed inventory: variety, supplier, year packed or saved, sow-by, fullness (four steps) or count, storage place, cost, notes | Jninty + Planter — https://planter.garden/docs/track-seeds/how-to-add | D | high |
| F90 | Estimated remaining viability from crop type and packet year; sort and warn by it; record own germination rate | Seed Keep — https://apps.apple.com/us/app/-/id6745489290 | D | medium |
| F91 | Completing a sowing offers to reduce the stock of the linked packet | Seedtime — https://help.seedtime.us/en/articles/11759009-connecting-inventory-items-and-your-crops | D | medium |
| F92 | "Only seeds I have" filter on crop list and sow-now view | Planter — https://apps.apple.com/gb/app/planter-garden-planner/id1542642210 | D | high |
| F93 | Shopping list: plants and seed needed by the plan minus stock in hand, exportable | GrowVeg plant list (no stock) — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | N | high |
| F94 | Add a packet by photographing it (text read on device or typed) | Seed Keep — https://apps.apple.com/us/app/-/id6745489290 | D | low |
| F95 | Pest and disease notes per crop with least-harm-first actions and UK seasonal risk prompts | Plantelli — https://plantelli.com/ | TS | medium |
| F96 | Log a problem against a bed and planting; soil-borne problems (clubroot, white rot) create a long exclusion in rotation | nobody; nearest: Vercro problem → job — https://vercro.com/compare/vercro-vs-leaftide | N | high |
| F97 | Draw on a photo to mark where something is | Gardenize — https://apps.apple.com/us/app/gardenize-garden-plant-journal/id1118448120 | D | low |
| F98 | Follow-on plan for next year: choose what to copy (layout, structures, perennials, overwintering crops, notes) | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | high |
| F99 | Continuous history: nothing resets in January; any past date can be viewed on the map | Vercro — https://vercro.com/how-it-works | TS | high |
| F100 | Draft / "what if" copy of a plan to compare layouts before committing | VegPlotter — https://vegplotter.com/features | D | medium |
| F101 | Full export of everything (JSON and CSV in one zip, photos included) and full restore | Leaftide; Jninty — https://leaftide.com/features/ | D | high |
| F102 | Print or PDF: plot map on one or several pages, sowing calendar, task list, plant list | GrowVeg — https://www.growveg.co.uk/downloads/gardenplanneruserguide.pdf | TS | medium |
| F103 | Read-only share link or image of the plan | Leaftide — https://leaftide.com/guide/ | TS | low |
| F104 | Works fully offline at the plot; weather and sync catch up later | myPatch; Jninty — https://apps.apple.com/gb/app/mypatch/id6761283635 | D | high |
| F105 | No account required; data on the device | Plantelli; Jninty — https://plantelli.com/ | D | high |
| F106 | Tracking mode per planting: "follow it through the year" (prompts and predictions) or "just keep a record" | Leaftide — https://leaftide.com/guide/ | D | medium |
| F107 | Recently deleted bin (30 days) for plantings, beds and entries | Seed Keep — https://apps.apple.com/us/app/-/id6745489290 | D | medium |
| F108 | Accessibility settings: reduce motion, high contrast, larger text, tap mode in place of drag | Planter — https://apps.apple.com/gb/app/planter-garden-planner/id1542642210 | TS | high |

### Capabilities seen and recommended to leave out (for a single-user tool)

| Capability | Seen in | Why leave out |
|---|---|---|
| Community feed, forums, following, plan gallery | Fryd, Gardenize, GrowVeg, Growstuff | No value for one user; privacy cost |
| Seed shop, marketplace, buy-now links | GrowVeg, Seedtime, Hortisketch, Seed to Spoon | Commercial clutter (pain point P9 in doc 01) |
| General chatbot | Seed to Spoon, RHS Grow, Hortisketch | Needs a hosted model; rule-based reasons already explain |
| Hosted photo diagnosis | Vercro, Plantelli, Seed to Spoon | Needs a hosted model; photos leave the device. Revisit later as opt-in |
| Composite "fit score" | Fryd | Hides the reason; conflicts with "explain everything" |
| Streaks and badges | Seedtime (harvest streak), RHS Grow, Plantelli | Risk of nagging; at most a quiet seasonal summary |
| Square-foot mode as a separate mode | GrowVeg, Planter, VegPlotter | Block planting with spacing (F18) covers it |
| Team task assignment, traceability, sales | Tend | Commercial scope |
| Recipes, health-benefit filters | Seed to Spoon | Outside scope |
| Light meter | Planta | Low accuracy outdoors; a typed sun-hours note is enough |

## 6. What this pass changes or adds to doc 01

1. **Plan-versus-actual re-flow already exists** in Seedtime (task dependencies) and Leaftide (stage confirmation). It is a differentiator to match, not a novelty. The novelty is one step further: prediction from *this season's* weather and from *measured observations*, a stated window, and *proposed plan changes* (F77–F80). Nobody found does these.
2. **The watering model has one real precedent** (Plantelli) and a mature explanatory pattern from irrigation controllers (Rachio). Covered beds, root competition and shade remain unclaimed (F64, F65).
3. **Seed inventory is done piecemeal by four tools**; a joined-up version (stock → "only what I have" → sow → decrement → shopping list) would be the best available (F89–F93).
4. **Amendments, soil tests and problem-driven rotation exclusions are absent everywhere** (F68–F70, F96).
5. **GrowVeg's two quiet strengths are under-copied**: structures as date-shifting rules (F8) and spatial rotation history (F39).
6. **Leaftide is the closest all-round competitor** but is online-only, per-bed for rotation, has no seed inventory and no water model.

## 7. Gaps and follow-ups

- No hands-on use: interaction quality (the thing reviews complain about most) is not assessed here.
- Feature-request boards were not reachable for any product; the "what users ask for" signal comes only from Seedtime's 139-article Q&A collection (titles read, a sample of bodies read) and from doc 01's reviews.
- Current GrowVeg help (post-Flash) was not found as a single document; the irrigation, Journal report and phone details should be re-checked in a trial account.
- Fryd's help articles list titles only; task, weather and rotation mechanics are unverified.
- Gardena, Greg, Farmbrite, Agrivi, Heirloom, Kitchen Garden Planner and Garden Party were not reached.
- Vendor pages change often; every price, limit and count is "as listed on 23 Dec 2026".
