# 03. Architecture and data model

Evidence and alternatives are in [`research/05-technical-architecture.md`](research/05-technical-architecture.md) and [`research/03-weather-water-and-frost.md`](research/03-weather-water-and-frost.md). This document is the decision and the shared contract that parallel build threads rely on. **Changing anything in §4 (the data model) needs its own small PR that merges before dependent work.**

## 1. Shape of the system

```
Phone or laptop browser
┌───────────────────────────────────────────────────────────────┐
│ React app (static files, installed as a PWA)                  │
│                                                               │
│  features/  Today · Plot · Plan · Journal · Crops · Settings  │
│      │                                                        │
│  ui/        tokens, components        art/  glyphs, textures  │
│      │                                                        │
│  domain/    pure TypeScript: geometry, schedule, water,       │
│             frost, rotation, condition, problems, suggest     │
│      │                                                        │
│  db/        Dexie (IndexedDB) + repository + export/import    │
│  services/  weather (Open-Meteo), later sync                  │
└──────────────┬───────────────────────────────┬────────────────┘
               │ HTTPS, no key                 │ later, over Tailscale
        Open-Meteo APIs                 Sync server (Hono + SQLite)
```

- **Static, local-first, no backend in Release 1.** All data lives in IndexedDB on the device. Weather comes straight from Open-Meteo in the browser (open CORS, no key, CC BY 4.0).
- **State is derived, not stored.** We store facts (weather days, watering events, plantings, amendments) and compute bed state by pure functions. A better algorithm then needs no data migration, and corrections propagate automatically.
- **The domain layer is pure.** No DOM, no database, no `Date.now()`. Every function takes its inputs and `today` as arguments. This is what lets many threads build and test in parallel.

## 2. Stack

Versions were the npm `latest` on 23 Dec 2026 and were smoke-tested together. They are newer than most model training data, so **read the installed package's types and docs instead of guessing an API**. Use these versions or newer patch releases.

| Concern | Choice |
|---|---|
| Language, build | TypeScript 7.1 (`strict`, `noUncheckedIndexedAccess`), Vite 8.4 with `base: './'` |
| UI | React 19.3 single-page app, `react-router` 8.5 with `HashRouter` |
| PWA | `vite-plugin-pwa` 2.0 (precache app shell, `registerType: 'prompt'`) |
| Storage | Dexie 4.4 with `dexie-react-hooks` (`useLiveQuery`) |
| Validation | Zod 4.6 (entities, import files, crop data) |
| UI state | Zustand 5.1 for transient state only (camera, selection, mode, scrubber date) |
| Styling | Tailwind CSS 4.3 driven by CSS custom properties in `ui/tokens.css` |
| Components | Base UI 1.10 primitives (dialog, drawer, popover, tabs), wrapped in `src/ui/` |
| Motion, icons | Motion 15, `lucide-react` |
| Ids, dates | `uuid` v7; dates as `YYYY-MM-DD` strings in plot-local time, `date-fns` for arithmetic |
| Map rendering | React-managed SVG with an imperative camera and native Pointer Events (§6) |
| Tests | Vitest 5 (+ `fake-indexeddb`, Testing Library), Playwright 1.66 with iPhone (WebKit) and Pixel (Chromium) projects |
| Lint, format | Biome 2.6 |
| CI, deploy | GitHub Actions: `ci`, `deploy` (main → `gh-pages`), `preview` (each PR → `gh-pages/pr-preview/pr-N/`) |

Adding a dependency needs its own PR, because `package-lock.json` is the likeliest merge conflict.

## 3. Repository layout

```
src/
  app/              shell, routes, providers, tab bar, error boundary
  domain/           pure TS, one folder per module, each with index.ts + *.test.ts
    types.ts        entity types and Zod schemas (THE contract, §4)
    geometry/  schedule/  spacing/  water/  frost/  rotation/
    condition/  problems/  suggest/  tasks/
  db/               schema.ts, migrations/NNN-*.ts, repo.ts, export.ts, seed.ts
  data/
    crops/          one file per crop (carrot.ts …), auto-registered
    problems/       one file per problem
    tables/         soil.ts, kc.ts, trees.ts (default parameter tables)
  services/         weather/ (client, cache, provider interface), sync/ (later)
  art/              glyphs/ (one file per family archetype), textures/, structures/
  ui/               tokens.css, components, gallery
  features/
    today/  plot/  plot-edit/  bed/  plantings/  plan/  journal/
    crops/  settings/  onboarding/
e2e/                Playwright specs, one per feature
server/             sync server (Release 3)
docs/               this folder
```

Rules that keep parallel threads from colliding:

1. **Dependency direction is one-way.** `features → ui, art, domain, db, services`. `domain` imports only from `domain` and `data`. Features never import each other; anything shared moves down in its own PR.
2. **One file per crop, problem, migration, glyph and route module**, registered with `import.meta.glob`. Adding one never edits a shared index.
3. **Feature routes self-register.** Each feature exports `routes` from `features/<name>/routes.tsx`; the shell globs them. Each feature may also export `todayCards`, `bedSheetSections` and `mapLayers` from `features/<name>/extensions.tsx`, which the Today screen, bed sheet and map collect the same way. This is how a feature adds a card or a section without editing another feature's files.
4. **All writes go through `db/repo.ts`**, which stamps sync metadata. No feature calls a Dexie table's `put` directly.
5. **World units are integer centimetres.** Display converts to metres.

## 4. Data model (the contract)

Defined once in `src/domain/types.ts` as Zod schemas with inferred types. Summarised here; field names are normative.

Every stored row carries:

```ts
interface SyncMeta {
  id: string;               // UUIDv7
  createdAt: number;        // epoch ms
  updatedAt: number;        // epoch ms, bumped on every write
  deletedAt: number | null; // tombstone
  rev: number;              // local write counter
}
type ISODate = string;      // 'YYYY-MM-DD' in the plot's time zone
```

### 4.1 Place

```ts
interface Plot extends SyncMeta {
  name: string;
  widthCm: number; heightCm: number;
  boundary?: Polygon;                 // defaults to the rectangle
  northBearingDeg: number;            // 0 = north is up
  ground: 'grass' | 'soil' | 'woodchip' | 'gravel' | 'paving';
  location?: { lat: number; lon: number; elevationM?: number; label?: string; timezone: string };
  frost?: FrostSettings;              // §5.2; computed stats and user overrides
  defaults: { soil: SoilType; wateringMethod: 'can' | 'hose' | 'drip'; canLitres: number; hoseLitresPerMin: number };
}

type Shape =
  | { type: 'rect'; x: number; y: number; w: number; h: number; rotationDeg?: number }
  | { type: 'polygon'; points: [number, number][] }
  | { type: 'circle'; cx: number; cy: number; r: number };

interface Bed extends SyncMeta {
  plotId: string; name: string; shape: Shape; z: number;
  use: 'annual' | 'perennial' | 'nursery' | 'fallow';
  soil: SoilType;                     // 'sand' | 'sandy-loam' | 'loam' | 'clay-loam' | 'clay' | 'silt' | 'compost-mix'
  soilDepthCm: number | null;         // null = open ground
  raised: boolean; edging?: 'timber' | 'none' | 'brick';
  cover: 'open' | 'fleece' | 'mesh' | 'cloche' | 'coldframe' | 'polytunnel' | 'greenhouse';
  mulch: 'none' | 'compost' | 'straw' | 'woodchip' | 'membrane';
  exposure: 'sheltered' | 'normal' | 'exposed';
  slope: boolean;
  needsConfirm?: boolean; locked?: boolean; notes?: string;
}

interface Area extends SyncMeta {     // non-growing ground and linear features
  plotId: string; name?: string; shape: Shape; z: number;
  kind: 'path' | 'grass' | 'hedge' | 'fence' | 'pond' | 'other';
  surface?: 'grass' | 'woodchip' | 'gravel' | 'paving' | 'soil';
  heightCm?: number;                  // hedges and fences: shade, rain shadow, root strip
  evergreen?: boolean;
  needsConfirm?: boolean;
}

interface Tree extends SyncMeta {     // trees and large shrubs
  plotId: string; name: string; cropId?: string;   // e.g. 'apple'
  x: number; y: number;
  canopyRadiusCm: number; heightCm: number;
  rootstock?: string;                 // 'M27' | 'M9' | 'M26' | 'MM106' | 'MM111' | 'M25' | free text
  rootFactor?: number;                // root radius = factor × canopy radius; default from data/tables/trees.ts
  evergreen: boolean; plantedYear?: number;
  needsConfirm?: boolean;
}

interface Structure extends SyncMeta {
  plotId: string; name: string; shape: Shape; z: number;
  kind: 'shed' | 'greenhouse' | 'polytunnel' | 'coldframe' | 'compost' | 'waterbutt' | 'tap'
      | 'fruitcage' | 'bench' | 'gate' | 'stump' | 'other';
  heightCm?: number;
  butt?: { capacityL: number; roofStructureId?: string; roofAreaM2?: number; levelL: number; levelAt: ISODate };
  needsConfirm?: boolean;
}
```

### 4.2 Growing

```ts
interface Planting extends SyncMeta {
  plotId: string; bedId: string | null;      // null = planned but unplaced, or in pots at home
  cropId: string; varietyId?: string; varietyName?: string;
  methodId: string;                           // which CropMethod of the crop
  region?: Shape;                             // part of the bed, in plot coordinates; absent = whole bed
  layout: 'rows' | 'block' | 'single' | 'broadcast';
  spacing?: { inRowCm: number; betweenRowCm: number };   // override of crop default
  rowDirectionDeg?: number;
  plantCount?: number;                        // computed default, overridable
  seasonYear: number;                         // the harvest year it belongs to for rotation
  successionGroupId?: string; successionIndex?: number;
  plan: Partial<Record<StageKey, { from: ISODate; to: ISODate }>>;   // resolved windows, user-editable
  actual: Partial<Record<StageKey, ISODate>>;                         // what happened
  status: 'planned' | 'sown' | 'hardening' | 'growing' | 'harvesting' | 'cleared' | 'failed';
  seed: number;                               // for stable glyph variation
  notes?: string;
}
type StageKey = 'sowIndoors' | 'prickOut' | 'hardenOff' | 'plantOut' | 'sowDirect'
              | 'firstHarvest' | 'lastHarvest' | 'clear';

interface CustomCrop extends SyncMeta { crop: Crop }        // user-defined, same shape as built-in
interface CustomVariety extends SyncMeta { variety: Variety }
interface SeedPacket extends SyncMeta {                     // the seed box
  cropId: string; varietyName: string; supplier?: string; sowBy?: ISODate; quantity?: string; notes?: string;
}
```

### 4.3 Events (append-only facts)

```ts
interface WateringEvent extends SyncMeta {
  bedId: string; date: ISODate;
  amount: { kind: 'soak' } | { kind: 'litres'; litres: number } | { kind: 'mm'; mm: number };
  method: 'can' | 'hose' | 'drip'; sourceButtId?: string;
}
interface SoilCheck extends SyncMeta { bedId: string; date: ISODate; state: 'wet' | 'moist' | 'dry' }
interface RainReading extends SyncMeta { plotId: string; date: ISODate; mm: number }   // user's rain gauge
interface Amendment extends SyncMeta {                    // the bed condition ledger
  bedId: string; date: ISODate;
  kind: 'manure' | 'compost' | 'leafmould' | 'lime' | 'fertiliser' | 'mulch' | 'green-manure-sown'
      | 'green-manure-dug-in' | 'dug' | 'forked' | 'weeded' | 'covered' | 'uncovered' | 'ph-test';
  material?: string;                                      // 'well-rotted horse manure', 'fresh', 'Growmore' …
  fresh?: boolean; amount?: string; ph?: number; notes?: string;
}
interface Harvest extends SyncMeta {
  plantingId: string; bedId: string; date: ISODate;
  quantity: { kind: 'g'; g: number } | { kind: 'count'; n: number } | { kind: 'rough'; size: 'handful' | 'bowl' | 'trug' };
  notes?: string;
}
interface ProblemLog extends SyncMeta {
  bedId?: string; plantingId?: string; date: ISODate;
  problemId?: string; title: string; severity: 1 | 2 | 3; photoIds?: string[]; notes?: string; resolvedAt?: ISODate;
}
interface Note extends SyncMeta { date: ISODate; text: string; bedId?: string; plantingId?: string; photoIds?: string[] }
interface Photo extends SyncMeta { blob: Blob; width: number; height: number; takenAt: number }   // resized to ≤ 1600 px
interface TaskState extends SyncMeta {                    // user decisions about generated tasks
  taskKey: string;                                        // stable key, e.g. `${plantingId}:plantOut` or `alert:frost:2027-04-18`
  state: 'done' | 'snoozed' | 'dismissed'; until?: ISODate; doneAt?: ISODate;
}
interface CustomTask extends SyncMeta { title: string; due?: ISODate; bedId?: string; doneAt?: ISODate; repeat?: 'weekly' | 'monthly' | 'yearly' }
```

### 4.4 Caches (not synced)

```ts
interface WeatherDay { key: string /* `${lat2},${lon2}:${date}` */; date: ISODate; kind: 'observed' | 'forecast';
  rainMm: number; et0Mm: number; tMinC: number; tMaxC: number; rainProb?: number; gustKmh?: number;
  soilTemp6cmC?: number; humidHours90?: number; fetchedAt: number }
interface ClimateStats { key: string; computedAt: number; years: number;
  lastFrostDoy: number[]; firstFrostDoy: number[]; lastGrassFrostDoy: number[] }   // one entry per year
interface Setting { key: string; value: unknown }
```

Dexie tables: `plots, beds, areas, trees, structures, plantings, customCrops, customVarieties, seedPackets, wateringEvents, soilChecks, rainReadings, amendments, harvests, problemLogs, notes, photos, taskStates, customTasks, weatherDays, climateStats, settings, outbox`. Index `plotId`, `bedId`, `date` and `updatedAt` where present.

The database name is `allotment` plus an optional build-time namespace (`VITE_DB_NAMESPACE`) so that PR previews on the same origin never touch real data.

### 4.5 Reference data (in the bundle, not the database)

```ts
interface Crop {
  id: string;                       // kebab-case, stable: 'purple-sprouting-broccoli'
  name: string; aliases: string[]; binomial?: string;
  family: Family;                   // botanical
  rotationGroup: 'brassica' | 'legume' | 'allium' | 'solanaceae' | 'umbellifer' | 'chenopod'
               | 'cucurbit' | 'flexible' | 'perennial' | 'green-manure';
  category: 'veg' | 'herb' | 'fruit' | 'green-manure' | 'flower';
  lifecycle: 'annual' | 'biennial' | 'perennial';
  hardiness: 'hardy' | 'half-hardy' | 'tender';
  glyph: GlyphKey; colour: string;  // art archetype and accent
  methods: CropMethod[];            // at least one
  daysToMaturity: [number, number]; maturityFrom: 'sow' | 'transplant';
  harvest: { style: 'once' | 'pick-over' | 'cut-and-come-again' | 'store'; durationDays: number };
  spacing: { inRowCm: number; betweenRowCm: number; blockCm?: number; perStation?: number };
  height: { cm: number; needsSupport: boolean }; spreadCm: number;
  water: { need: 'low' | 'medium' | 'high'; kc: [number, number, number]; rootDepthCm: number; depletionP: number; criticalStages: string[] };
  feed: 'light' | 'moderate' | 'heavy';
  manure: 'wants' | 'ok' | 'avoid-fresh'; ph?: [number, number]; limeBefore?: boolean;
  sun: 'full' | 'part';
  succession?: { intervalDays: number; maxSowings: number };
  goodAfter: string[]; goodBefore: string[];       // crop ids or rotation groups
  problems: { problemId: string; severity: 1 | 2 | 3 }[];
  protection: { type: 'fleece' | 'mesh' | 'netting' | 'collar' | 'cloche'; why: string; fromStage?: StageKey }[];
  care: { name: string; afterStage: StageKey; offsetDays: number; note?: string }[];   // earth up, pinch out, stake, thin
  varieties: Variety[];
  notes: string; sources: string[]; quality: 'reviewed' | 'unreviewed';
}
interface CropMethod {
  id: 'indoor-sow' | 'direct-sow' | 'sets' | 'tubers' | 'crowns' | 'bare-root' | 'plants';
  label: string;
  anchor: 'last-frost' | 'first-frost' | 'fixed';
  sowWeeks?: [number, number];        // relative to anchor (negative = before); for 'fixed' use sowDates
  sowDates?: [string, string];        // 'MM-DD' pairs for day-length-driven crops (garlic, overwintering onions)
  weeksToTransplant?: number; hardenOffDays?: number;
  plantOutWeeks?: [number, number];
  minSoilTempC?: number;
  frostShift: 'with-frost' | 'against-frost' | 'none';   // spring sowings move later with a later frost; post-solstice ones move earlier
}
interface Variety { id: string; name: string; type?: string; daysToMaturity?: [number, number];
  overrides?: Partial<Pick<Crop, 'spacing' | 'hardiness' | 'height'>>; resistances?: string[]; agm?: boolean; notes?: string }
interface Problem { id: string; name: string; kind: 'pest' | 'disease' | 'disorder';
  affects: string[];                  // rotation groups or crop ids
  activeMonths: number[]; trigger?: 'hutton' | 'frost' | 'heat' | 'wet-mild' | 'dry-spell' | 'wind';
  prevention: string[]; signs: string; whatToDo: string; soilPersistenceYears?: number; sources: string[] }
```

## 5. Domain modules

Each is a folder in `src/domain/` exposing pure functions. Signatures are indicative; the build thread refines them but keeps them pure. Parameter tables come from research 03 §2.5 and §3.2 and live in `src/data/tables/`.

### 5.1 `geometry`
Shape area, bounds, centroid, point-in-shape, shape intersection area (sampled grid is fine), distance from point to shape, rotate, snap, camera maths (`screenToWorld`, `worldToScreen`, `applyPinch`), free-space finding inside a bed.

### 5.2 `frost` and the weather service
- `services/weather` fetches one Open-Meteo forecast call (`past_days=92`, `forecast_days=16`, daily rain, ET0, min and max temperature, rain probability, gusts; hourly temperature, humidity and 6 cm soil temperature) and stores `WeatherDay` rows. Refetch at most every three hours; handle 429 with backoff; work offline from cache and show "weather updated 5 h ago". A provider interface allows another source later. Coordinates are rounded to two decimals before sending.
- Once per year (and on location change) it fetches 30 years of daily minimum temperature from the archive API and stores per-year frost days in `ClimateStats`.
- `frostDates(stats, microclimate)` returns the median and 90%-safe last frost, median first autumn frost, and a grass-frost (2 °C) safe date. `microclimate` is a user nudge (frost pocket, average, sheltered or urban) of a few days either way. The user may override any date.
- `frostOutlook(forecast, today)` gives short-range warnings (air frost at 0 °C or below, ground frost risk at 2 °C or below with light wind).
- `rollingLastFrost(stats, forecast, today)` narrows the estimate as spring progresses: once the 16-day forecast is frost-free and the date is past the 90% date, it says "probably over".

### 5.3 `water`
The per-bed daily bucket from research 03 §2.2: `computeBedWater(bed, plantings, weatherDays, events, influences, today) → { series, depletionMm, tawMm, rawMm, state, daysUntilWater, needLitres, reasons[] }`.
- Inputs in: rain (user gauge reading beats the API), watering events (1 litre on 1 m² is 1 mm), nothing for covered beds.
- Out: reference evapotranspiration × crop coefficient by stage × stress factor × mulch factor, plus tree and hedge uptake.
- A `SoilCheck` resets the state ("wet" to field capacity, "dry" to the stress point).
- States from depletion relative to readily available water: Wet, Fine, Water soon, Water today. New sowings and transplants use a shallow surface bucket for their first fortnight.
- `wateringAdvice(bedWater, forecast)` applies the hold-off rule when rain is likely.
- `reasons[]` are structured facts (`{ kind: 'rain', mm, days }`, `{ kind: 'tree', treeId, sharePct }`) that the UI turns into sentences.

### 5.4 Influences (trees, hedges, structures)
`influencesOnBed(bed, trees, areas, structures, plot) → { extraUptakeMmPerEt0, interceptionFrac, shadeFrac, sources[] }` using the root-disc model in research 03 §3.2: root radius = factor × canopy radius, full uptake under the canopy with linear decay to the root edge, 60% of it taken from the vegetable root zone, leaf season only for deciduous trees. Hedges use a strip. Rain shadow applies within half a metre of the lee side of tall structures. Shade is a simple estimate from height, distance and bearing for the growing season and reduces evapotranspiration. The same geometry is drawn on the map as the influence zones.

### 5.5 `schedule` and `spacing`
- `resolveMethod(crop, variety, method, frostDates, year) → plan windows` turns relative weeks into dates, honouring `frostShift`.
- `reflow(planting, crop, today)` recomputes later windows from actual dates (sown late means harvest late).
- `successionPlan(crop, method, firstSow, frostDates, n, intervalDays)` generates repeat sowings and stops at the crop's last viable sowing date.
- `tasksForPlanting(planting, crop, weather, today) → Task[]` with soil-temperature and frost gates ("soil 8 °C, wait") and hardening-off started the right number of days before plant-out.
- `spacing.fit(regionShape, crop spacing, layout, rowDirection) → { positions[], count }` gives true plant positions for drawing and counts; `bedOccupancy(bed, plantings, date)` gives free space and gaps over time.

### 5.6 `rotation` and `condition`
- `bedHistory(bedId, plantings) → { year → groups[] }` and `rotationCheck(bed, candidateCrop, history, problemLogs, year) → { level: 'ok' | 'caution' | 'avoid', reasons[] }` using per-group minimum gaps (default 3 years; 4 or more for alliums after white rot, 7 for brassicas after clubroot, and so on from research 02 §3). Perennial and flexible groups are exempt.
- Optional template: assign beds to a 3 or 4 year scheme and show next year's suggestion.
- `conditionOf(bed, amendments, today) → badges[]` and `conditionRules(bed, amendments, candidateCrop, today) → advice[]` (no fresh manure before carrots and parsnips; lime before brassicas; do not lime within three months of manure; cover or sow green manure on beds empty over winter; feed heavy feeders).

### 5.7 `problems`
`alerts(plantings, crops, problems, weather, frost, today) → Alert[]`, always gated on what is actually planted: Hutton blight periods (two consecutive days with minimum 10 °C or more and at least six hours of 90% humidity) for potatoes and tomatoes; frost for tender plants that are out; carrot fly, allium leaf miner, leek moth and cabbage white flight windows ("cover now", "safe to uncover"); wind for staking and netting; heat and dry spells for bolting and blossom end rot.

### 5.8 `suggest` and `tasks`
- `suggestForBed(bed, date, context) → Suggestion[]` ranks crops that can be sown or planted in the free window, scoring season fit, rotation, condition, water demand versus the bed's influences, sun, and what the user has seeds for. Each suggestion lists its reasons.
- `gaps(beds, plantings, year)` finds empty bed-windows of three weeks or more and proposes fillers and follow-ons, back-scheduling module sowings so plants are ready when the bed clears.
- `tasks.today(allInputs, today) → { overdue, today, thisWeek }` merges planting tasks, watering, alerts, condition jobs, tree care and custom tasks, applies `TaskState`, and caps what is shown (the rest sit behind "Show more").

### 5.9 Water butts
`buttLevel(butt, roofArea, weatherDays, wateringEvents)`: harvest = roof area × rain × 0.85, minus watering drawn from it, capped at capacity. `buttAdvice(plot, structures, beds)` suggests where to add a butt (roofs with no butt, distance from roofs to the thirstiest beds) and what size is worth having.

## 6. Map rendering

- A pure function `buildScene(entities, date, layer, options) → SceneNode[]` turns records into a flat, ordered list of drawables. SVG components only draw that list. If profiling on a real iPhone shows trouble, a canvas renderer can consume the same list.
- Layers bottom to top: ground, areas (paths, grass), beds, structures, plantings, trees and hedges, influence zones, overlays, selection and handles, then a screen-space HUD.
- Camera `{ x, y, zoom }` lives in Zustand. During a gesture the transform is written straight to the camera group in a `requestAnimationFrame` callback; the store is updated when the gesture ends.
- No SVG `<filter>` in the live scene. Shadows are extra shapes. Textures are small pre-rendered tiles in `<pattern>`, with a flat-colour fallback setting. Glyphs are `<use>` instances of shared `<symbol>`s. Below a zoom threshold glyphs collapse to swatches.
- The editor surface sets `touch-action: none`; the rest of the page scrolls normally.
- **Early risk check:** the first map PR must be opened on the owner's phone through its preview link with a stress scene (60 beds, 400 glyphs, textures on).

## 7. Delivery and phone access

- `deploy.yml` builds `main` and publishes `dist/` to the root of the `gh-pages` branch. `preview.yml` publishes every PR to `gh-pages/pr-preview/pr-<n>/` with its own database namespace, and comments the link on the PR. `ci.yml` runs Biome, `tsc`, Vitest, build and Playwright.
- **Primary address (needs one setting from the owner):** `https://benwhale.github.io/allotment-planner/`, once GitHub Pages is set to "Deploy from a branch: `gh-pages` / root" in the repository settings. This gives a proper origin, so the PWA installs to the home screen and storage persists.
- **Fallback that needs nothing:** `https://raw.githack.com/benwhale/allotment-planner/gh-pages/index.html`. Look-only: it shares an origin with other projects and cannot run a service worker, so data there should be treated as disposable.
- Therefore the build must work under any sub-path: relative asset URLs, hash routes, and a service worker that registers only when its scope allows.
- Data moves between origins and devices by export and import (a single JSON file, with photos optional) until sync exists.
- Safari may evict storage for sites not on the home screen after seven days without use. Mitigations: an install coach on iOS, `navigator.storage.persist()`, a visible "last backup" age, and a weekly backup nudge.

## 8. Self-hosting and sync (Release 3)

- `server/`: Hono on Node with SQLite. It serves `dist/` and two endpoints, `POST /api/sync/push` and `GET /api/sync/pull?since=`, with last-write-wins per record on `updatedAt` and a server sequence number as the pull cursor. Append-only event tables merge by id. Photos sync as blobs by id.
- Run with `docker compose up` or `node server`, exposed with `tailscale serve` to get HTTPS on the tailnet (required for service workers). Access control is the tailnet plus a shared token.
- The client's repository already writes an outbox, so sync is an addition, not a rewrite. First sync from a device offers "merge" or "replace".
- With a server present, it can also proxy weather and send push notifications.

## 9. Testing and quality gates

- Every domain function has unit tests, including worked examples from the research docs (for example the apple-tree uptake example: 2 m canopy, 5 m roots, 4 mm ET0 gives about 0.75 mm a day extra under the canopy).
- Each feature has at least one Playwright path at phone size on both projects, run against a build served under a sub-path.
- Crop data is validated against the Zod schema in a test; every crop must resolve to a sensible calendar for a sample frost date (a snapshot table that reviewers can read).
- Every schema change ships with a Dexie migration and a migration test.
- Playwright captures screenshots of key screens on every PR for the reviewer.

## 10. Risks

| Risk | Mitigation |
|---|---|
| SVG pan and zoom not smooth on iPhone | Swappable renderer behind `SceneNode[]`, level of detail, no filters, early on-device check |
| Storage eviction on iOS | Install coach, persist request, backup nudges, then sync |
| Open-Meteo rate limits or outage | Cache, backoff, provider interface, model keeps running on last data and says so |
| Crop data wrong or thin | Sources and a `quality` flag per crop, calendar snapshot review, user overrides everywhere |
| Model says "fine" when soil is dry | Soil check overrides, reasons shown, prompt for a check after long gaps |
| Parallel threads collide | One-way dependencies, self-registration, contract-first PRs, one file per item |
| Versions newer than model knowledge | Read installed types; pin versions; smoke-tested scaffold |
