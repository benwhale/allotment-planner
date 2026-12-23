# 01 — Existing tools and user pain points

Research date: 23 Dec 2026. Scope: garden/allotment planning and operating tools, what users complain about, and what "best in class" means for a personal UK allotment PWA.

## How to read this (evidence quality)

- **Checked directly**: vendor pages, App Store review pages, Trustpilot pages, one permies thread, one Straight Dope thread, the HN Algolia API. Quotes below are short excerpts returned by a page-fetch tool; they are faithful to what it returned but I did not see the raw HTML, so treat wording as near-verbatim.
- **Could not reach**: Reddit (login wall / blocked for every route tried), chat.allotment-garden.org and the Grow Your Own "Grapevine" forum (HTTP 403), Feefo (403), Google Play review bodies (truncated), Washington Post (403). Anything from these is from **search-result snippets only** and is marked *(snippet, unverified)*. **No Reddit evidence is included in this document** — that is a real gap; a human with a browser should skim r/Allotment and r/UKAllotments.
- Many "best app" roundups are written by competing vendors (Leaftide, Percy, Vernelia, GrowMore CookMore, CropsBook). I used them for facts about competitors (prices, limits), not for rankings.
- Prices and free-tier limits change often; all are "as listed Dec 2026".

## 1. Landscape survey

### 1.1 Comparison table

| Tool | Platform | Price (as found) | Does well | Notable gaps for our use |
|---|---|---|---|---|
| **GrowVeg Garden Planner** (Growing Interactive, UK; also sold as the Old Farmer's Almanac planner; RHS/Suttons white-labels *unverified this session*) | Web (says it works on phones) | £25/yr recurring, £35 one year, £60 two years; 7-day trial, no free tier; 5 plans/yr | To-scale plot map, colour-coded rotation history, succession view by month, sow/plant-out email reminders, frost dates from 5,000+ weather stations, ~21,600 varieties, companion data "based on 502 studies", free Journal | Web-first, phone use criticised; subscription gates access to your plans; no watering model; no tree-root or shade modelling; print rather than export |
| **VegPlotter** (UK) | Web, iOS, Android | Free: unlimited layouts, 40 (or 20 — page is inconsistent) plantings/yr, 5 journal entries/yr, 1 custom plant; Essentials/Advanced paid | Month-by-month plan that changes through the year; allotment-shaped; rotation warnings free; paths/structures | iOS reviews call it slow / "not smartphone friendly"; glitches; structure library thin; caps on journal and custom plants |
| **Planter** (Percula, US) | iOS, Android, Fire; web is Premium | Free 1 garden (ads); $24.99/yr or $99.99 lifetime | Fast, friendly square-foot grid; companion/combative flags; seed box | Square-foot only, fixed spacing; no rotation; weak variety depth; US-oriented dates |
| **Seedtime** (US) | Web, iOS, Android | Free: 1 calendar, 1 layout, 8 rectangular beds; $84/yr and $168/yr tiers (UK App Store IAPs £9.99/mo–£179.99/yr) | Best-in-class calendar/timeline; draggable successions; tasks; journal | Calendar-first, layout secondary; expensive; no rotation listed; US-centric; billing complaint |
| **Fryd** (DE) | iOS, Android, web | Free basics; Super Fryd €10/mo or €40/yr (UK IAPs up to £179.99 lifetime) | Attractive drag-and-drop beds; companion-led planting; templates; community | Rotation suggestions, reminders, to-dos paywalled; English/German only; sign-up/freeze bugs in UK reviews; no weather/watering |
| **Seed to Spoon** (Park Seed, US) | iOS, Android, web | Free limited; Premium $4.99/mo or $46.99/yr | Beginner guidance, pest photo ID, chatbot, videos | Built around US ZIP codes; UK users must hand-set frost dates; glitches; clutter |
| **Gardenize** (SE) | iOS, Android, web (Plus) | Free (1 photo/plant); Plus £31.99/yr | Long-term photo journal of plants/areas/events; spreadsheet export | No drawn map, no sowing calendar, manual reminders |
| **RHS Grow** (UK) | iOS, Android | Free limited; £3.99/mo or £39.99/yr | Trusted UK advice, 35k+ plants, ID | Not a veg/plot planner; notes reportedly vanish after 12 months; no export; over-long task lists |
| **Hortisketch / Garden Manager** (Garden Savvy / True Leaf Market, US) | Web (desktop-leaning) | ~$44.99/yr or $7.99/mo | Free-form drawing, calendar, inventory | Desktop/tablet oriented; US data; learning curve |
| **Smart Gardener** (US) | Web + companion app | Subscription required after registration | Early "smart plan + to-do" pioneer | US-only data; current activity *unverified* |
| **Croppa** | iOS, Android | Subscription (price not captured) | Succession planting, harvest logging with weights/photos, visual beds | Small user base; login complaints *(snippet)*; cloud-dependent |
| **Leaftide** | Web, iOS, Android | Free (30 permanent plants, 15 seasonal plantings/season); Pro £5/mo or £99 lifetime | Plot designer over satellite imagery; climate-derived windows; growing-degree-day harvest prediction; 10-year bed history; frost alerts that name plants to protect; perennials/fruit trees as first-class | Per-bed rotation only; one garden; no import; no watering model stated |
| **Vercro** (UK) | Web, iOS, Android | Free up to 3 plots; Pro £4.99/mo or £39/yr | Short daily "Today" list from postcode forecast with a reason per job; plan for now / autumn / next spring | Explicitly no rotation planning or warnings; watering/frost not described as features |
| **myPatch** (UK) | PWA + iOS | Free 2 beds / 5 plantings; £0.99/mo or £7.99/yr | Offline PWA "works without signal"; postcode weather + soil temperature; frost warnings; watering task when no rain forecast for 3 days; rotation by family | No map mentioned; very new (1 rating) |
| **VegLog** (UK dev) | iOS | IAP £4.99–£69.99 | Beds to scale in any shape; year slider; own frost dates; polytunnels | iOS only; tiny user base |
| **Plantelli** | iOS, Android, web | Free | **Per-bed water balance** from Open-Meteo (7-day rain, ET0, forecast) → "water now / water light / skip" *with the millimetres shown*; severe-weather flags; data kept on device | No map editor or rotation described; not UK-specific |
| **Garden Connect / Beetario / Sow** | Mobile | Various | FAO-56 water balance per zone; soil + root depth; rainfall vs historical average | Irrigation-focused, not allotment planners (vendor claims, untested) |
| **Planta / Plant Parent** | iOS, Android | Subscription | Polished houseplant care reminders | Schedules ignore rain; reminders can't be fully disabled (see pain points) |
| **Tend** | Web/mobile | *Not verified this session* | Market-garden crop planning | Aimed at commercial growers |
| **Gardenate** | Web, iOS, Android | Free web; £1.99 app | "What to sow this month" by climate zone, includes UK | No map, rotation or records |
| **Percy** | Web, iOS, Android | Free to end 2027 then $39/yr | Voice/text diary with weather auto-attached; searchable history | No beds or rotation |

### 1.2 Open source and open data

- **OpenFarm** — shut down April 2025 after ~10 years; repo archived (github.com/openfarmcc/OpenFarm). Do not depend on its API.
- **Growstuff** — open-data crop/harvest tracking community; current status *unverified*.
- **Permapeople** — open plant database (8,000+ plants) plus a landscape designer; non-commercial; current status *unverified*.
- **Garden Party** (GitLab, Rails, MIT) — layout mapping, tasks, harvest tracking; updated Jan 2026.
- **Jninty** (github.com/HapiCreative/jninty) — offline-first PWA: garden map, seed bank with sow-by dates, task rules, journal, frost push alerts; free to self-host, optional paid sync. Closest architectural cousin to what we are building.
- **phillipdupuis/garden-planner** (Django/React, square-foot; stale since 2023), **open-garden-planner** (GPL, CAD-like), **GrowGrid** (offline-first small-farm management), **FarmBot web app** (praised for UX, lacks horticultural data).
- Takeaway: no open-source project combines a good phone map editor, UK crop timing, and a weather-driven water model. Nothing to fork wholesale; Jninty and Garden Party are worth reading for data models.

### 1.3 What the market looks like in one paragraph

GrowVeg is still the functional benchmark (to-scale map + rotation memory + succession + local frost data) but is a web planner with a rental model. Planter and Fryd win on approachability and looks but are grid/companion toys for a real allotment. Seedtime wins on calendar. A 2025–26 wave of small UK apps (Vercro, myPatch, VegLog, Leaftide, Plottie) is converging on "postcode weather → short daily job list", and a separate set (Plantelli, Garden Connect, Beetario) does genuine water-balance maths. **Nobody found in this survey joins the two halves**: an accurate plot map *and* a per-bed operational state (moisture, amendments, history) driven by weather. **No tool found models tree-root water competition or shade from trees/structures.**

## 2. Pain points (with sources)

### P1. Map editors are poor on phones
- GrowVeg Feefo reviewer: hard to navigate on a small phone, switches to desktop view for most tasks *(snippet, unverified — Feefo 403)* — https://www.feefo.com/en-GB/reviews/growing-interactive
- Leaftide's roundup notes GrowVeg's sign-up page claims phone support while an older user guide said phone screens are too small — https://leaftide.com/learn/best-garden-planning-apps/
- VegPlotter iOS review titled "Not smartphone friendly": "This app is extremely slow." Developer later blamed an iOS touch-handling issue — https://apps.apple.com/us/app/id6695760911?see-all=reviews
- permies user on GrowVeg: "The actual layout part where you drop your plants and draw your garden is a little clunky." — https://permies.com/t/141020/checked-GrowVeg-Garden-Planner
- VegPlotter Trustpilot (3★, Dec 2025): "there are so many tech glitches (like plants refusing to be slotted in an area of the garden for no known/ reason given)" — https://www.trustpilot.com/review/vegplotter.com

### P2. Subscriptions, paywalls and renting your own data
- GrowVeg: no free plan; when a subscription lapses you can't view or edit plans (Journal stays free), per Leaftide's check of GrowVeg's terms — https://leaftide.com/learn/best-garden-planning-apps/
- Seed to Spoon: "I was willing to upgrade to premium but not for $50/yr!!" — https://apps.apple.com/us/app/id1312538762?see-all=reviews
- RHS Grow: "I'm not paying twice." (member angry the app costs extra) and "Not worth the subscription" — https://apps.apple.com/gb/app/id1672078225?see-all=reviews
- Seedtime Trustpilot 1★ (Dec 2026), "Bad billing practices": "I cancelled the renewal in August. And yet, they sent the renewal through anyway in December." — https://www.trustpilot.com/review/seedtime.us
- Fryd and Vercro/VegPlotter put rotation help, reminders or journal volume behind tiers — https://www.growmorecookmore.com/best-grow-your-own-apps/ , https://vegplotter.com/pricing

### P3. Plans don't survive contact with the season ("what actually happened")
- permies user on GrowVeg succession schedules: once weather or location shifts days-to-maturity the plan needs constant updating; "In the summer it just made me constantly feel behind, off-schedule, and a little stressed." and "I just don't think the benefit was much more for me than playing garden on the computer." — https://permies.com/t/141020/checked-GrowVeg-Garden-Planner
- Planter reviewer wants to label each plant with the date it was actually planted — https://apps.apple.com/gb/app/planter-garden-planner/id1542642210?see-all=reviews
- Seed to Spoon reviewer wants estimated sprouting/harvest dates tied to the calendar; RHS Grow reviewer wants fruit and veg harvest tracking — App Store URLs above.

### P4. Data loss, lock-in, no export
- RHS Grow: garden notes "are disappearing after 12 months."; reviewer asks for archive/export to spreadsheet or PDF; another hit "a limit of 49" collections — https://apps.apple.com/gb/app/id1672078225?see-all=reviews
- Planter (2021): plants — "half have disappeared" — https://apps.apple.com/gb/app/planter-garden-planner/id1542642210?see-all=reviews
- Leaftide admits plans can't be imported from other apps; Seed to Spoon reviewer asks for CSV import of custom plants.
- Jninty deletes cloud copies 30 days after cancellation (local data stays) — a reminder that local-first matters — https://jninty-web.pages.dev/

### P5. US-centric or simply wrong timing data
- Seed to Spoon is built around US ZIP codes; UK gardeners must set custom frost dates — https://www.growmorecookmore.com/best-grow-your-own-apps/
- Planter UK review: "so many of the flower sow outside dates are wrong" — App Store GB URL above.
- Seedtime 1★ reviewer also reported inaccurate AI planting dates; Seedtime acknowledged fixing one issue — https://www.trustpilot.com/review/seedtime.us
- Naming: Planter reviewer wants specific crops (zucchini rather than "squash"); UK users additionally need courgette/swede/broad bean naming (inference).

### P6. Thin variety and custom-plant support
- Planter: only "about 5 to 10" varieties; "I wish we could add our own plants and our own icons" — App Store URLs above.
- Seedtime Trustpilot (4★, Dec 2026): "Hope to see more plant varieties added and calendar tasks tied to inventory." — https://www.trustpilot.com/review/seedtime.us
- VegPlotter free tier allows 1 custom plant — https://vegplotter.com/pricing

### P7. Rigid geometry and spacing
- Planter: "the room that each plant takes up is fixed" (opposite complaint from a different user: not compatible with their spacing method); another wants customizable bed dimensions for small or irregular gardens — App Store URLs above.
- Seedtime free tier: rectangular beds only. Allotments have odd-shaped beds, paths, fruit cages.
- VegPlotter (4★, Apr 2026): "I really wish there was more options for garden structures." — https://www.trustpilot.com/review/vegplotter.com

### P8. Watering reminders are dumb about rain
- Plant Parent reviewers: no way to log several rainy days; request for a "rain" option or to mark a whole "site" as watered — https://apps.apple.com/us/app/plant-parent-plant-care-guide/id1612792132 *(via search summary; wording unverified)*
- Planta: can't turn watering reminders off entirely; schedules don't adapt when you actually water more often — https://apps.apple.com/us/app/planta-plant-garden-care/id1410126781?see-all=reviews *(via search summary; unverified)*
- None of the map-based planners (GrowVeg, VegPlotter, Planter, Fryd, Seedtime) describe any soil-moisture model.

### P9. Task overload and generic advice
- RHS Grow: "having over 100 things to do each month isn't realistic."; care tips can't be edited or deleted — https://apps.apple.com/gb/app/id1672078225?see-all=reviews
- Planter reviewer couldn't find the promised task reminders at all.
- Seed to Spoon reviewer wants to hide videos, chatbot and blog — clutter.

### P10. Reliability and friction
- Fryd UK: "Can't get past sign up :(" (screen freezing); "Won't let me select plants to put in the beds." — https://apps.apple.com/gb/app/id1492138640?see-all=reviews
- VegPlotter: no way to set/reset a password after paying (since fixed) — https://apps.apple.com/us/app/id6695760911?see-all=reviews
- RHS Grow: frozen on login; "My Garden" sometimes empty.
- VegPlotter Trustpilot: "Don't love: the learning curve."

### P11. Offline at the plot
- No user complaint found in reachable sources, but vendors now market it explicitly (myPatch: PWA "works without signal"; Jninty, Sprout Check) — https://apps.apple.com/gb/app/mypatch/id6761283635 . GrowVeg and VegPlotter pages do not mention offline. Treat as a known need, evidence indirect.

### P12. Many allotmenteers still prefer paper or a spreadsheet
- chat.allotment-garden.org threads *(snippets, unverified)*: members use Excel with cells resized to a 1 m grid and one sheet per year so they know what went where, plus a diary tab; others sketch in pencil; some found planner programs frustrating; GrowVeg fans value follow-on plans that flag rotation clashes — https://chat.allotment-garden.org/index.php?topic=133993.0 , https://chat.allotment-garden.org/index.php?topic=121636.0 , https://chat.allotment-garden.org/index.php?topic=86451.0
- Grapevine thread (2013) *(snippet, unverified)*: planner is top-down only; no shade or seasonal change — https://www.growfruitandveg.co.uk/grapevine/forum/off-topic/grapes-recommendations/56033-garden-design-software-packages
- Straight Dope (Apr 2020): GrowVeg-derived planners were "a clunky old Flash app" (now historical — it has since been rebuilt); FarmBot's UX was "more like what I'm looking for" but lacked horticultural information — https://boards.straightdope.com/t/vegetable-garden-planning-software-that-doesnt-suck/851561
- HN comment (Aug 2024): "There are ZERO user friendly garden planning software options that account for climate, soil type, partner plants, and rotation schedule." — https://news.ycombinator.com/item?id=41325378
- HN "Any good apps for allotments management?" (Jun 2024, no replies): wanted soil-moisture/temperature sensor integration and remote monitoring — https://news.ycombinator.com/item?id=40780073

The bar to beat is therefore **a spreadsheet plus a notebook**: zero cost, never lost, fully flexible, works with no signal.

## 3. What "best in class" means

### 3.1 Table stakes (must not miss)

1. To-scale plot map with free-form beds (not only rectangles), paths, and structures: shed, greenhouse/polytunnel, water butts, compost bays, fruit cage, trees.
2. UK crop library with UK names, varieties, spacing (row and block), and windows for sow indoors / harden off / plant out / direct sow / harvest.
3. Dates shifted by local last/first frost, user-overridable.
4. Plantings with a time dimension: month/year slider showing what is in each bed when, and gaps.
5. Succession sowing as a first-class repeat ("every 3 weeks × 5").
6. Rotation history by crop family per bed, with warnings.
7. Custom plants and varieties, unlimited.
8. A short, relevant task list; every task editable, snoozable, dismissible.
9. Journal/log with photos and harvest quantities.
10. Works on a phone, one-handed, in poor signal; no data loss; full export.

### 3.2 Differentiators, ranked

1. **Per-bed water state that explains itself.** Daily water balance from local rainfall + ET0 + forecast, with manual "watered" marks (per bed or whole plot), covered beds (polytunnel = no rain), and a visible reason in mm. Plantelli proves the model is feasible; no map-based planner has it. Directly answers P8.
2. **Tree and structure influence zones.** Root-competition radius around trees/hedges that raises a bed's water demand, plus rain shadow/shade. Not found in any surveyed tool — genuinely novel.
3. **A phone-first map editor that is actually good.** Pinch/zoom, snapping, dimensions typed in metres, big touch targets, undo. The most repeated complaint (P1, P7) and where the incumbent is weakest.
4. **Plan vs actual as one timeline.** Tap "sown today" and downstream dates (harden off, plant out, harvest, next succession) re-flow from the real date and from weather, instead of leaving the user "constantly behind" (P3).
5. **Bed condition ledger.** Manure, compost, lime, mulch, green manure, dig/no-dig, pH — dated per bed, feeding suggestions (e.g. no fresh manure before carrots; lime before brassicas, not with potatoes). No surveyed tool treats amendments as structured data.
6. **Local-first, no account, export everything.** JSON/CSV export and import, printable plan. Answers P2/P4 and matches the spreadsheet's durability. Fits self-hosting over Tailscale.
7. **"Today at the plot" view capped to a handful of jobs with reasons**, driven by forecast (frost tonight → fleece the named crops; dry week → water these beds). Vercro/myPatch/Leaftide show the pattern; RHS Grow shows the failure mode (P9).
8. **Rolling last-frost estimate**, combining climatology for the location with the live forecast, shown with uncertainty rather than a single date.
9. **Problems tied to place and time.** Pest/disease log per bed and crop that feeds rotation and next-year suggestions (e.g. clubroot or white rot recorded in a bed → long exclusion), plus seasonal risk prompts (blight weather, carrot fly, pigeons).
10. **Suggestions that use everything above:** "what could go here now" for empty beds (Vercro has a version), gap-filling catch crops, follow-on crops.
11. **Beautiful rendering** with seasonal growth states — Fryd and Planter show looks drive adoption, but accuracy must come first.

## 4. Implications for our design

- **Design for the phone in the field first, desktop second.** The incumbent is the reverse. Editing geometry must be comfortable with a thumb; consider a separate "arrange" mode vs a default "operate" mode so taps on beds log actions rather than accidentally moving things.
- **Two modes, one model: Plan and Operate.** Planning (winter, sofa) and operating (summer, plot) are different jobs; most tools only serve the first. Logging "sown / planted / watered / harvested / manured" must be one or two taps from the map.
- **Bed is the unit of state.** Each bed carries geometry, soil/amendment history, moisture estimate, cover type, crop-family history, problems, and current/planned plantings. Trees and structures are map objects with influence radii.
- **Always show the reason.** Watering calls, frost warnings and rotation warnings should expose their inputs (mm rain, ET0, family last grown in 2025). Trust is the missing ingredient in generic reminders.
- **Never be the source of stress.** Re-flow schedules from actuals; cap daily tasks; let the user edit or mute any rule.
- **Local-first PWA with offline cache and optional sync to a self-hosted backend.** Weather fetched when online and cached; water model continues from last known data. Export/import from day one.
- **UK data is a feature.** UK crop names and varieties, metric units, UK frost climatology, UK pests (blight, allium leaf miner, carrot fly, clubroot), allotment conventions (half/full plots, rods optional).
- **Do not paywall or cap anything** — this is a personal tool; unlimited custom plants, varieties and journal entries are a free win over every competitor.
- **Geometry freedom:** polygons and rotated rectangles, rows and blocks, custom spacing per planting, generous structure library (the VegPlotter wish).
- **Open questions for later research docs:** best UK frost/climate data source; ET0 and crop coefficients for the water model; how to parameterise tree root zones; licensing of crop data now that OpenFarm is gone.

## 5. Gaps in this research

- Reddit, the two UK allotment forums, Feefo and Google Play review text were unreachable; forum evidence is snippet-level only.
- Tend, Smart Gardener status, Growstuff/Permapeople status, Croppa pricing, and RHS/Suttons GrowVeg white-labels were not verified.
- No tool was hands-on tested; feature claims come from vendor pages and reviews.
