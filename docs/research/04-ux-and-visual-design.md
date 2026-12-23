# 04 — UX, interaction and visual design best practice

Research date: 23 Dec 2026. Scope: a personal-use, mobile-first PWA for planning and operating a UK allotment.

**Evidence labels.** `[V]` = checked against the cited source in this session. `[P]` = source gives partial or indirect support. `[U]` = unverified (my own knowledge or a single weak source) — test before relying on it. Contrast ratios quoted for the palettes were computed in this session with the WCAG relative-luminance formula.

---

## 1. Touch-first spatial editing

### What the reference tools do

- **tldraw** publishes its touch tuning, and it is the best set of defaults to copy `[V]`: drag threshold 4 px for mouse vs **6 px for touch**; handle radius 12 vs **20 for coarse pointers**; long-press **500 ms**; double-tap window 450 ms; snap threshold **8 px**; edge-scroll starts after 200 ms. v5.2 opens the context menu on touch long-press and added **double-tap-and-drag zoom**. <https://tldraw.dev/sdk-features/options>, <https://tldraw.dev/releases/v5.2.0>
- **Map apps**: double-tap-then-drag gives one-handed zoom (Google Maps for years; later Apple Maps) `[P]`. <https://www.phonearena.com/news/Secret-Google-Map-gesture-lets-you-zoom-in-with-one-hand_id41440>
- **Excalidraw** removed its native iOS gesture handling because zoom did not centre on the pinch and touching chrome mid-gesture broke state `[P]` — a warning to implement pinch on Pointer Events, centred on the gesture midpoint. <https://lightrun.com/answers/excalidraw-excalidraw-mobile-support>
- **Floor-plan apps**: comparison reviews say Magicplan editing on a phone "can feel cramped" and that Planner 5D lacks snapping for precise placement `[P]` (vendor-written comparison, treat with care). <https://www.roomsketcher.com/?p=18860>
- **Garden planners — what users criticise:**
  - GrowVeg: staff themselves tell users the planner "isn't really practical" on phones and suggest printing a PDF for the garden `[V]`. <https://www.growveg.co.uk/guides/its-here-our-new-and-improved-garden-planner/>
  - Planter: one plant per square-foot cell, no labels for multiple varieties, no month-by-month plan for the same spot, "adding each plant does take several clicks"; dropping a plant on an occupied square displaces what was there `[P]`. <https://justuseapp.com/en/app/1542642210/planter-garden-planner/reviews>, <https://www.yahoo.com/tech/spade-check-pitchfork-check-app-035900935.html>
  - Gardena myGarden: tablet/desktop-optimised; zoom via +/- buttons `[P]`. <https://www.gardena.com/int/garden-life/garden-planner/faq/mygarden-studio-faq/>
  - Seedtime: a reviewer found its photo-based textures "strange, out-of-scale" `[P]`. <https://www.dailyherald.com/?p=1319007>
  - I found no independent phone-usability reviews of Fryd, VegPlotter or Figma/FigJam mobile `[U]`.

The gap is clear: no mainstream UK-relevant planner is good on a phone. That is our opening.

### Prescriptions

**Modes**
- DO ship two explicit modes: **View** (default; pan, zoom, tap to inspect, log actions) and **Edit layout** (move, resize, rotate, add, delete). Beds never move in View mode. Entering Edit changes the chrome visibly (tinted top bar, grid appears, "Done" button).
- DO let *planting* (what is in a bed) be editable from View via the bed sheet; only *geometry* needs Edit mode. Geometry changes a few times a year; planting changes weekly.
- DON'T make "drag a bed" available on first touch in the default mode. Accidental moves are the classic failure of touch canvases.

**Gestures (one meaning each)**
| Gesture | View mode | Edit mode |
|---|---|---|
| One-finger drag on canvas | Pan | Pan |
| One-finger drag on *selected* object | — | Move (after 6 px slop) |
| Pinch | Zoom about midpoint | Zoom about midpoint |
| Double-tap | Zoom to bed / fit plot | Same |
| Double-tap-drag | One-handed zoom | One-handed zoom |
| Tap | Select + open peek sheet | Select + show handles |
| Long-press 500 ms | Quick-action radial (water, log, note) | Context menu (duplicate, delete, lock) |
| Two-finger twist | — (map stays north-up) | Rotate selected object only, snapped |

- DO require **select first, then drag** in Edit mode. An unselected object under the finger pans the canvas.
- DO provide a visible button alternative for every gesture (zoom +/-/fit, rotate 90°, nudge arrows, delete). WCAG 2.5.7 (dragging movements) and 2.5.1 (pointer gestures) both require single-pointer, non-drag alternatives `[U: criteria cited from memory; confirm wording at w3.org]`.

**Handles and snapping**
- Handles: visual 12–16 px dot, **hit area ≥ 44 px** (tldraw uses radius 20 = 40 px for coarse pointers `[V]`). Put the rotate handle outside the bounding box, offset 32 px, so it does not sit under the finger that is resizing.
- Offset the dragged object's live dimension label *above* the finger (occlusion). Show "1.2 m × 2.4 m" while resizing.
- Snap to: grid (default **0.1 m**, coarser 0.25/0.5 m when zoomed out), neighbouring edges and centres, equal path widths (suggest 0.45–0.6 m), and plot boundary. Snap threshold 8 screen px `[V]`. Show guide lines and fire a haptic tick on snap. Rotation snaps to 15°, with a strong detent at 0/90°.
- DO offer **numeric entry** for width/length/position in the sheet. Allotment beds are measured with a tape; exact numbers beat fiddly dragging. Direct manipulation for rough placement, forms for precision.
- **Undo/redo**: always-visible pair in Edit mode, unlimited within session, persisted history of at least 50 steps. Every destructive action gets an "Undo" toast (5–8 s) instead of a confirm dialog.

**Panels**
- Use a **bottom sheet with three detents**: peek (~96 px: name, crop chips, moisture), half (~50%), full. NN/g guidance `[V]`: support Back to dismiss, include a visible Close button (not swipe-only), **never stack sheets**, keep them for short interactions, choose modal vs non-modal deliberately — non-modal at peek so the map stays live, modal when expanded. <https://www.nngroup.com/articles/bottom-sheet/>
- NN/g also notes sheets do **not** inherently improve reach; the screen middle is easiest to tap `[V]`. So: primary actions sit in the lower-middle, not the extreme bottom corners.
- When a sheet opens, pan the canvas so the selected bed stays visible above it.

**One-handed reach**
- Hoober's observation study: ~49% one-handed, 36% cradled, 15% two-handed; people touch and look at the centre; put secondary actions at edges `[P]`. <https://addyosmani.com/blog/touch-friendly-design/>
- DO: bottom tab bar (4 tabs max), floating primary action bottom-centre/right, mode switch and overflow at top. DON'T: put frequent actions top-left.

**Implementation notes**
- Pointer Events + `touch-action: none` on the canvas only (never on the page); own the pinch maths. Legacy reports show iOS ignoring `touch-action` for double-tap zoom in some versions `[P, dated 2020]` — keep a non-passive `touchmove`/`gesturestart` `preventDefault()` fallback and test on a real iPhone. <https://bugs.webkit.org/show_bug.cgi?id=218015>
- Render with SVG or Canvas at 60 fps; during pinch, transform a cached layer and re-rasterise on gesture end.

---

## 2. Information architecture: plan vs operate

### Findings
- **Seedtime** separates a calendar (month and year views), a horizontal **timeline** (one row per planting, seed/transplant markers, harvest bar; dragging a planting shifts linked dates) and a connected layout `[P, vendor copy]`. <https://seedtime.us/pages/features-calendar>, <https://seedtime.us/>
- **VegPlotter** sells a "month-by-month approach" plus a monthly job list `[P]`. <https://apps.apple.com/us/app/-/id6695760911>
- **GrowVeg** derives a plant list with sow/plant/harvest windows from the plan `[V]`. <https://www.growveg.com/guides/using-the-garden-planner-to-make-the-most-of-your-garden/>
- **Things 3**'s "Magic Plus" button: tap to add, or drag it into the list to insert exactly there `[P]`. <https://apps.apple.com/gb/app/things-3/id904237743>

### Recommended structure (4 tabs)

1. **Today** (default landing in season) — the operating surface.
2. **Plot** — the map; View/Edit modes; layer switcher; time scrubber.
3. **Plan** — crop timeline (Gantt), sowing calendar, rotation, seed list.
4. **Journal** — harvest log, notes, photos, problems, history; settings behind an avatar/cog.

Season-aware default: Nov–Feb open on **Plan**; Mar–Oct open on **Today**. User can pin either.

**Today screen, top to bottom**
1. Weather strip: now, rain last 7 days vs need, next 48 h, **frost warning** banner when forecast min ≤ 2 °C.
2. "Needs water" card: thirsty beds as chips, one tap **Water all** / per bed, long-press for "half can".
3. Jobs generated from the plan (sow indoors, harden off, plant out, sow direct, feed, net, harvest window opens), grouped *Overdue / Today / This week*. Swipe right = done, swipe left = snooze 1 day / 1 week / skip. Each has a button equivalent.
4. "Ready to harvest" with quick-log.
5. Suggestions (succession gap in Bed 4 from 15 Jul; fill with …).

**Quick-log rules (muddy hands, bright sun)**
- ≤ **2 taps, 0 typing** for the top five actions: watered, harvested, sowed, planted out, problem spotted.
- Steppers and preset chips instead of keyboards (harvest: "handful / bowl / trug" or +100 g steps; exact weight optional later).
- Targets **≥ 56 px** high on Today, 12 px gaps; full-width rows.
- Optimistic UI: state changes instantly and queues offline; never a spinner between tap and tick.
- Photo-first problem logging: camera → pick bed → optional tag. Text later.
- Voice note / dictation is a cheap win via the OS keyboard — no custom work.
- Screen Wake Lock toggle ("Keep screen on while I work") — supported on iOS 16.4+, installed web apps from 18.4 `[V]`. <https://firt.dev/notes/pwa-ios/>

**Progressive disclosure and defaults**
- Adding a crop asks only: *what* and *where*. Variety, spacing, dates, sow method are pre-filled from the crop database and last-frost date, shown as an editable summary line ("Sow indoors mid-Mar → plant out late May → harvest Jul–Sep").
- Advanced detail (soil pH, manure history, root competition zones) lives in the full-height bed sheet, under collapsed sections.
- Every number has a default; every default is visible and overridable.

**Onboarding: value in under 60 seconds**
1. Postcode (or "use my location") → weather + frost dates. Skippable.
2. Choose template: **Full plot ≈ 250 m² (10 rods)**, **Half plot ≈ 125 m²**, quarter plot, or custom W × L. (Sizes vary by site; show a typical 5 m × 25 m half plot and let the user edit.) `[U: dimensions conventional; confirm with the domain research doc]`
3. Choose a starter layout: "8 beds + shed + compost", "4-bed rotation", or blank.
4. Land on the Plot with a single coach mark: "Tap a bed to plant it."
- DON'T force an account, a tutorial carousel, or full plot accuracy up front.

**Empty states** — each one does a job: illustration + one sentence + one primary action ("No jobs today. Next up: sow broad beans in 9 days." / "Nothing planted yet — add your first crop").

---

## 3. Time as a dimension

### Findings
- GrowVeg: set in-ground dates per plant, then **view the plan in any month** to see gaps; rotation warnings paint areas **red** where the same family grew, looking back up to 5 years `[V]`. <https://www.growveg.co.uk/guides/its-here-our-new-and-improved-garden-planner/>
- Seedtime: timeline rows with stage bars; drag to reschedule `[P]`. I found **no** evidence of a continuous date scrubber in Seedtime `[U]`.
- VegPlotter: month-by-month plan; a "new timeline feature" was described as coming in Feb 2026 — shipped state unknown `[U]`. <https://www.trustpilot.com/review/vegplotter.com>
- (Not Boring) Weather: scrub through the day and watch the scene change like a time-lapse `[P]`. <https://apps.apple.com/us/app/id1531063436>

Month-granular views are the norm. A smooth, week-level scrubber driving a living map would be a genuine differentiator.

### Prescriptions
- **Season scrubber** docked above the tab bar on the Plot: a 12-month ruler, week snapping, haptic tick per week, month labels, "Today" pill to return. Dragging re-renders every bed for that date: crops at the right growth stage, bare soil where empty.
- Annotate the ruler itself: frost-risk band (hatched blue) up to last-frost date and after first-frost date; a marker for today.
- **Succession gaps**: when scrubbing, empty beds show a dashed outline and "free 6 wks". A "Gaps" layer lists every bed-window ≥ 3 weeks with a suggested filler.
- **Bed timeline** (in the bed sheet): one horizontal lane per bed strip; bars segmented *sown indoors (dotted) → in ground (solid) → harvest (thick/striped)*. Tapping a bar selects the crop; dragging its ends is Edit-only.
- **Plan tab Gantt**: rows grouped by bed or by crop (toggle); sticky first column; pinch to zoom time; today line; frost lines.
- **Year compare**: a year switcher (2025 · 2026 · 2027) and a **"ghost" overlay** that prints last year's family initials faintly in each bed; a per-bed rotation strip of four family-coloured squares ("B · L · R · P") with a warning glyph on repeats.
- Past dates show *actuals* (what was logged); future dates show *plan*. Mark the difference: solid vs outlined.

---

## 4. Visual design directions

### Production without an illustrator
- **Procedural SVG is the primary route.** Define a small *icon grammar*: each plant family gets a silhouette archetype drawn top-down, parameterised by size and growth stage (0 seed dot → 1 seedling pair → 2 juvenile → 3 mature → 4 fruiting/bolting).
  - Brassicas: overlapping rounded rosette. Alliums: thin radiating strokes. Legumes: paired leaflets on a cane dot. Roots: feathery top with a coloured shoulder ring (orange/purple/white). Cucurbits: large lobed leaves on a trailing vine. Solanaceae: compound leaf + fruit dots. Leaves/salads: frilly rosette. Potatoes: mounded ridge with tufts. Fruit bush: scalloped canopy + berry dots. Tree: big canopy with dashed **root-zone ring**.
  - Variation from a seeded PRNG (per planting id) so rows look organic but stable between renders.
- **Open sets — viability**

| Set | Licence | Verdict |
|---|---|---|
| open-crop-icons (OpenFarm) | **CC0** `[V]` <https://github.com/openfarmcc/open-crop-icons> | Viable for list/chip icons; SVG at 24/32/64 px; coverage and consistency uneven, project looks dormant — audit before use |
| Kenney packs | **CC0** `[P]` <https://www.kenney.nl/assets/game-icons-expansion> | Viable legally; style is "game", use only for props (tools, barrels) if it matches |
| Twemoji (jdecked fork) | Graphics **CC-BY 4.0**, code MIT `[V]` <https://github.com/jdecked/twemoji> | Viable with an About-page credit; good veg coverage via Unicode, but limited crops (no parsnip, leek, courgette…) |
| Noto Emoji | Fonts OFL 1.1; images/tools **Apache 2.0** `[V]` <https://github.com/googlefonts/noto-emoji> | Viable; same Unicode coverage limits |
| OpenMoji | **CC BY-SA 4.0** `[V]` <https://github.com/hfg-gmuend/openmoji> | Avoid as a base for derived art: share-alike applies to adaptations; fine for personal use, awkward if ever distributed |
| Phosphor | MIT `[V]` <https://github.com/phosphor-icons/core> | UI icons (has duotone weight) — recommended for chrome |
| Lucide | ISC `[V]` <https://github.com/lucide-icons/lucide> | UI icons, 2000+ |
| Tabler | MIT `[V]` <https://github.com/tabler/tabler-icons> | UI icons, ~7,000 |

- Recommendation: **Phosphor** for interface icons; **own procedural SVG** for the map; open-crop-icons/Noto only as fallback for crops without a bespoke glyph. Emoji sets cap out at roughly 20 vegetables — not enough for a UK crop list.
- **Textures**: procedural, not photographic (see the Seedtime criticism). SVG `<pattern>` + `feTurbulence` noise baked to small tiles: soil crumb, woodchip flecks, grass tufts, gravel dots, slab joints, straw mulch dashes. Scale textures in world units so they stay true to size when zooming.

### Direction A — "Seed Packet" (heritage print)
- **Mood**: vintage seed catalogue, linocut, off-register spot colour on cream paper.
- **Palette**: paper `#F3EAD7`; ink `#2B2A26` (12.0:1 on paper); bottle green `#1F4D3A` (8.1:1); terracotta `#A4471F` (5.0:1); dusty blue `#35607F` (5.6:1); beet `#7A2E4A` (7.6:1); mustard `#C8962E` (fill only — 2.2:1 on paper, carry text in ink at 5.4:1).
- **Type**: Fraunces (display, variable, soft/wonk axes) + Newsreader (OFL `[V]`) or Figtree for UI. Fraunces/Figtree are on Google Fonts, which ships only OFL 1.1 or Apache 2.0 fonts `[P]`. <https://github.com/arrowtype/Fraunces>, <https://github.com/productiontype/Newsreader>
- **Rendering**: beds as ink-outlined blocks with hatch fill; plants as two-colour stamps; water state as blue hatch density; structures as engraved plan symbols.
- **Risk**: gorgeous in stills, weaker at conveying live state; hatch-on-hatch gets noisy on a small screen.

### Direction B — "Plotting Paper" (cartographic)
- **Mood**: OS map meets architect's plan. Calm, precise, data-first.
- **Palette**: sheet `#F4F6F3`; ink `#16202A` (15.2:1); survey blue `#1D4E89` (7.7:1); contour green `#2F6A41` (5.9:1); signal orange `#C2410C` (4.8:1); magenta `#A21C5B` (6.8:1); muted text `#5B6770` (5.3:1); grid `#C9D3CC`.
- **Type**: IBM Plex Sans + IBM Plex Mono for dimensions `[U: OFL from memory]`.
- **Rendering**: beds as crisp outlines with dimension ticks; plants as map symbols at true spacing; water as isoline/choropleth; structures as standard plan symbols; trees with dashed canopy and root circles.
- **Risk**: superb legibility, but does not deliver "amazing graphics"; feels like a tool, not a garden.

### Direction C — "Living Plot" (soft top-down diorama) — **recommended**
- **Mood**: a hand-painted top-down miniature of *your* plot that reflects today's weather, light and season. Flat shapes, soft long shadows, gentle grain. Think premium weather app applied to a map.
- **Light palette**: parchment `#F6F1E7`; ink `#1F2A22` (13.2:1); leaf (primary) `#2F6B3C` (5.7:1; white on leaf 6.4:1); water `#1F6FA8` (4.8:1; white on it 5.4:1); deep water text `#0B3C5D` (10.3:1); amber text `#9A4B00` (5.5:1); alert `#B3261E` (5.8:1); muted text `#5A6B5E` (5.0:1). Map-only fills: soil `#6B4A33`, wet soil `#4A3223`, dry soil `#A07D5E`, grass `#9DBF7A`, woodchip `#C9A46B`.
- **Dark palette**: night `#121A15`; surface `#1B2620`; text `#E8EFE6` (15.1:1); leaf `#7FCB8B` (9.1:1); water `#6DB7E8` (8.1:1); amber `#F0B354` (9.5:1); alert `#FF8A80` (7.8:1).
- **Type**: Fraunces for headings and big numerals (warmth); **Inter** or Figtree for UI text with tabular numerals `[U: Inter OFL from memory]`. Minimum body 16 px; labels 13 px+.
- **Beds**: rounded-corner soil rectangles with a timber-edge stroke for raised beds, 2–4 px soft drop shadow cast by a global sun vector; soil texture changes with condition (manured = darker with flecks; mulched = straw dashes; covered = fabric weave; weedy = scattered tufts).
- **Plants**: procedural family glyphs at true spacing, growing with the scrubber; rows vs blocks drawn as actually planted. Below ~12 px per plant, collapse to a tinted crop swatch + label (level-of-detail).
- **Water state**: soil tone lightens and cracks appear as it dries; darkens with a subtle sheen after rain or watering; *plus* a droplet gauge badge (see §5) so state never depends on tone alone.
- **Structures**: shed and greenhouse as roofs seen from above with ridge line and shadow; water butts as lidded circles with fill-level arc; compost bays as slatted squares; paths in grass/woodchip/slab; trees as translucent canopies with a dashed root-competition ring.
- **Ambience**: map tint follows time of day (cool dawn, neutral noon, warm dusk, deep-blue night with lit shed window); weather layer shows drifting cloud shadows, rain streaks + ripple rings on water butts, frost sparkle on a frost morning; seasonal trees (blossom, leaf, bare).
- **Motion**: 150–250 ms ease-out for UI; growth morphs 400 ms; rain as ≤ 60 particles on one canvas layer; everything gated by `prefers-reduced-motion` and an in-app "Calm" toggle; pause ambience when the tab is hidden or battery saver is on.

**Why C**: it is the only direction that makes the map itself the reward, communicates state at a glance, and is achievable with procedural SVG/Canvas. Borrow B's dimension ticks and symbols for Edit mode, and A's paper warmth for the chrome. Keep the *interface* quiet (parchment, ink, one green) so the map carries the colour.

---

## 5. Bed-state data visualisation on the map

- **One overlay at a time**, chosen from a chip row/layer button: *Natural* (default), *Moisture*, *Rotation family*, *Soil condition*, *Sun/shade*, *Days to harvest*, *Gaps*. When an overlay is on, desaturate the base art ~60% so the data reads.
- **Legend always visible** as a compact strip above the scrubber; tap to expand with definitions. Never show a colour without its legend.
- **Never colour alone** (WCAG 1.4.1) and keep boundaries/glyphs at ≥ 3:1 against neighbours (WCAG 1.4.11) `[P]` <https://dvac.netlify.app/>. Every encoding is doubled:

| Layer | Colour | Second channel |
|---|---|---|
| Moisture (5 steps) | Single-hue blue ramp, light → dark | Droplet glyph with 0–4 fill levels + label "Dry / OK / Wet"; days-since-water number |
| Rotation family | Categorical, Okabe–Ito based | Family letter in a badge (B, L, R, A, S, C, P) + distinct pattern (dots, stripes, cross-hatch) |
| Soil condition | Brown ramp | Icons: manure fork, mulch, cover, lime; year stamp "M '26" |
| Sun/shade | Yellow → slate ramp | Hours label "6 h"; shade shown as hatched polygon |
| Days to harvest | Sequential green → gold | Number in bed + ring progress |
| Gaps | Neutral | Dashed outline + "free 6 wks" |

- **Colour-blind-safe categorical set** (Okabe–Ito) `[P]`: `#E69F00`, `#56B4E9`, `#009E73`, `#F0E442`, `#0072B2`, `#D55E00`, `#CC79A7`, `#000000`. <https://siegal.bio.nyu.edu/color-palette/>. Seven rotation groups fit exactly. Yellow `#F0E442` needs a dark outline on parchment.
- Sequential ramps: monotonic lightness, 5 bins maximum; avoid red–green diverging scales. Bind status words to fixed colours app-wide (water = blue, warning = amber, problem = red, done = green).
- Tapping a bed in any overlay shows the *reason*: "Dry: 1.2 mm rain in 6 days; apple roots take ~30%".
- Provide a list view of the same data (sortable "Beds by dryness") — the accessible and often faster alternative to the map.

---

## 6. Accessibility and outdoor usability

- **Target size**: WCAG 2.2 SC 2.5.8 (AA) requires ≥ **24 × 24 CSS px** or sufficient spacing; SC 2.5.5 (AAA) asks for **44 × 44** `[V]` <https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html>. Android guidance: **48 dp** (~9 mm) with ≥ 8 dp separation `[V]` <https://support.google.com/accessibility/android/answer/7101858>. Apple's 44 pt figure `[U: HIG page did not render]`.
  - Our rule: 48 px minimum everywhere, 56–64 px on Today, ≥ 8 px gaps, nothing important within 16 px of screen edges (case lips, wet edges).
- **Sunlight**: reflected ambient light crushes display contrast and brightness alone does not fix it `[P]` <https://thisisglance.com/learning-centre/how-should-i-design-apps-for-construction-workers>.
  - DO: target **7:1** for body text and key numerals (AAA), 4.5:1 absolute floor; solid fills not hairlines; 2 px+ strokes; no light-grey-on-cream; no text over textured map without a solid label plate.
  - DO: offer a **"Bright sun" high-contrast theme** (near-white `#FFFFFF`/near-black `#000000`, ambience off, thicker outlines), one tap from Today; honour `prefers-contrast: more`.
  - Dark mode is for evenings; default to light outdoors regardless of system theme (make "Auto / Light / Dark / Bright sun" explicit).
- **Wet or gloved fingers**: capacitive screens misread water as touches. Prefer taps over precise drags; avoid edge swipes; no double-tap-only or long-press-only actions; generous undo; debounce duplicate taps (300 ms); confirm nothing by "hold".
- **Reduced motion**: `prefers-reduced-motion: reduce` disables rain, parallax, growth morphs and sheet springs (use fades).
- **Haptics**: see §7 — treat as enhancement only; always pair with a visual tick.
- **Screen readers**: the map needs a parallel structure — beds as a list of buttons with labels like "Bed 3, 1.2 by 3 metres, onions and carrots, dry, last watered 5 days ago". Sheets trap focus when modal.
- Text scales with OS font size up to 200% without clipping; never disable page zoom outside the canvas.

---

## 7. PWA specifics, late 2026

**Install**
- iOS: no install prompt and no `beforeinstallprompt`; the user goes Share → Add to Home Screen `[V]`. Since **iOS/iPadOS 26, every site added to the Home Screen opens as a web app by default** (toggle "Open as Web App"), even without a manifest; a manifest still supplies name, icons, start URL `[V]`. <https://firt.dev/notes/pwa-ios/>, <https://documentation.onesignal.com/docs/en/web-push-for-ios>
- iOS supports only `standalone` display; provide `apple-touch-icon` or the icon becomes a page screenshot; installed app storage is **isolated from Safari** `[V]`. <https://web.dev/learn/pwa/installation>
- Android Chrome: installable PWAs get a WebAPK and Chrome can show an install dialog `[V]` (same source).
- DO show our own install coach sheet with platform-specific steps after the first meaningful action, not on first load.

**Storage and eviction**
- Safari ITP deletes all script-writable storage (IndexedDB, LocalStorage, service-worker registrations and caches) after **7 days of Safari use without interaction** with the site. Home Screen web apps keep their own day counter and WebKit says first-party data there should not be deleted `[V]`. <https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/>
- Script-set cookies are still capped at 7 days even when installed `[P, 2022 bug thread]` <https://bugs.webkit.org/show_bug.cgi?id=237350> — don't keep auth in JS cookies.
- WebKit grants `navigator.storage.persist()` by heuristics such as being opened as a Home Screen web app; a standalone app has the same quota as the browser (origin up to 60% of disk since Safari 17) `[V]`. <https://webkit.org/blog/14403/updates-to-storage-policy/>
- web.dev: call `persist()` when saving critical data, ideally on a user gesture `[V]`. <https://web.dev/articles/persistent-storage>
- **Consequence**: because Safari-tab storage and installed-app storage are separate and the tab copy can be evicted, local-only data is unsafe. Sync to the server as the source of truth, treat IndexedDB as a cache + offline queue, and offer JSON export.

**Push**
- iOS: Web Push only for Home Screen web apps (16.4+), plus App Badging; Declarative Web Push since 18.4; **no Background Sync / Periodic Sync** `[V]` (firt.dev). <https://webkit.org/?p=16535>
- Ask permission from a button tap after explaining value ("Frost warnings and watering nudges"). Flush the offline queue on app open/`visibilitychange`, not via Background Sync.

**Layout and gestures**
- `dvh/svh/lvh` supported in Chrome 108, Firefox 101, Safari 15.4 `[V]` <https://web.dev/blog/viewport-units>. Use `100dvh` for the app shell; `svh` for elements that must not jump.
- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` and pad with `env(safe-area-inset-*)`; bottom tab bar = 56 px + bottom inset `[U: standard practice, not re-verified]`. One report says insets misbehave in iPadOS 26 windowed mode `[U]` <https://dev.to/reinhart1010/pwa-in-ipados-26-is-a-joke-38g1>.
- Status bar: `apple-mobile-web-app-status-bar-style` is deprecated in favour of `theme-color`, but `black-translucent` remains the only way to draw under the status bar `[V]` (firt.dev).
- Pull-to-refresh/overscroll: `overscroll-behavior` is supported in Safari 16+ `[V]` <https://caniuse.com/css-overscroll-behavior>; `none` also removes bounce `[V]` <https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior>. Set `overscroll-behavior: none` on `html, body` and make the shell non-scrolling with inner scroll areas. Whether this fully suppresses pull-to-refresh in Chrome-Android standalone and rubber-banding in iOS standalone needs a device test `[U]`.
- Don't set `user-scalable=no` (accessibility); confine custom pinch to the canvas with `touch-action: none`.

**Haptics**
- `navigator.vibrate()` needs user activation and is not Baseline `[V]` <https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate>; iOS lacks the Vibration API `[V]` (firt.dev). Works on Chrome Android `[U]`.
- iOS workaround: toggling a hidden `<input type="checkbox" switch>` via its label fires a system tick; it is a hack that Safari could remove `[V]` <https://azukiazusa.dev/en/blog/ios-safari-web-haptics>. One tool site claims Apple patched programmatic use in iOS 26.5 `[U]` <https://rapidtoolset.com/en/tool/ios-haptics-tester>.
- Prescription: wrap in a `haptic(kind)` helper; Android gets 8–15 ms pulses; iOS gets nothing unless a real switch is being toggled. Never depend on it.

---

## 8. Delight details that transfer

- **Speed as the feature (Linear)**: optimistic local writes, background sync; target < 100 ms tap-to-feedback `[P, third-party analysis]` <https://www.925studios.co/blog/linear-design-breakdown-saas-ui-2026>.
- **Glanceable "smart states" (Flighty)**: the top card changes with context — frost tonight; rain did the watering; harvest window opened; nothing to do, enjoy `[P]` <https://blakecrosley.com/de/guides/design/flighty>.
- **Scrubbable living scene ((Not Boring) Weather)**: the season scrubber *is* the toy `[P]`.
- **Insert exactly here (Things)**: drag the + button onto a bed to plant there; tap for the generic add menu `[P]`.
- **Completion moments (Things/Duolingo)**: a satisfying tick, soil visibly darkening when you mark watered, a small leaf burst on first harvest of a crop `[U]`. Keep streaks *gentle* — "watered when needed 12 times" rather than guilt-driven daily streaks; gardens don't need daily input.
- **Reflection (Apple Journal style)**: auto-built season recap — total harvest, best bed, first/last frost, photos on a timeline; "this week last year" on Today `[U]`.
- **Plain-language weather**: "Rain did your watering — 9 mm since Tuesday."
- **Skeletons shaped like the plot**, not spinners; the last-known map appears instantly from cache.
- **Honest sync state**: a small cloud glyph — synced / queued (3) / offline — never a blocking error.
- **Easter eggs with restraint**: robin on the shed in December, bees in June; all off under reduced motion.

---

## Implications for our design

1. **Phone-first map editor is the differentiator.** Incumbents concede phones (GrowVeg tells users to print). Build View/Edit modes, select-then-drag, 44 px+ handles, 0.1 m snapping, numeric entry, persistent undo, and a three-detent non-stacking bottom sheet with a Close button and Back support.
2. **Four tabs: Today · Plot · Plan · Journal**, with a season-aware default. Today is a generated job list plus one-tap watering/harvest logging with 56 px targets, no typing, and optimistic offline writes.
3. **Time scrubber on the map** with week snapping, frost bands, growth-stage rendering, gap highlighting and prior-year ghosting. Nobody appears to do this continuously; it doubles as the signature "wow".
4. **Adopt "Living Plot"** (direction C): procedural top-down SVG/Canvas art with a per-family glyph grammar and five growth stages, procedural textures at true scale, sun-vector shadows, weather/time-of-day ambience, quiet parchment-and-ink chrome, Fraunces + Inter/Figtree, Phosphor UI icons. Budget level-of-detail and a "Calm"/reduced-motion path from day one.
5. **Overlays double-encode everything**: colour + glyph/letter/pattern/number, Okabe–Ito categoricals, 5-step single-hue ramps, visible legend, and a list alternative.
6. **Outdoor mode**: explicit "Bright sun" theme, 7:1 text, 48 px minimum targets, no gesture-only actions, wake-lock toggle.
7. **PWA architecture follows the platform constraints**: server is the source of truth (Safari's 7-day eviction for non-installed use, and installed storage being separate from the tab); IndexedDB cache + outbox flushed on open; `persist()` on first save; install coach for iOS Share → Add to Home Screen; push only after install on iOS; `100dvh`, `viewport-fit=cover`, safe-area padding, `overscroll-behavior: none`, canvas-only `touch-action: none`; haptics as progressive enhancement.
8. **Test on real devices early** for the items marked `[U]`: pull-to-refresh suppression in standalone, iOS pinch/double-tap interception, iOS haptic workaround, safe-area behaviour, and font licences (Inter, IBM Plex, Figtree, Fraunces OFL files) before bundling.
