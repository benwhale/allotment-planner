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
    geometry/  schedule/  spacing/  water/  influences/  frost/  rotation/
    condition/  problems/  suggest/  tasks/  reasons/
  db/               schema.ts, migrations/NNN-*.ts, repo.ts, export.ts, seed.ts
  data/
    crops/          one file per crop (carrot.ts …), auto-registered
    problems/       one file per problem
    tables/         soil.ts, kc.ts, trees.ts (default parameter tables)
  services/         weather/ (client, cache, provider interface), sync/ (later)
  art/              glyphs/ (one file per family archetype), textures/, structures/
  ui/               tokens.css, components, gallery
  map/              shared map core: scene builder, camera, map store, pointer routing,
                    <PlotMap> component, layer and tool interfaces (§6). Not a feature.
  features/
    today/  plot/  plot-edit/  bed/  plantings/  plan/  journal/  crops/
    suggest/  structures/  settings/  onboarding/
e2e/                Playwright specs, one per feature
server/             sync server (Release 3)
docs/               this folder
```

Rules that keep parallel threads from colliding:

1. **Dependency direction is one-way.** `features → map, ui, art, domain, db, services`; `map → ui, art, domain`. `domain` imports only from `domain` and `data`. Features never import each other; anything shared moves down in its own PR.
2. **One file per crop, problem, glyph and route module**, registered with `import.meta.glob`. Adding one never edits a shared index. Database migrations are the exception: they are numbered, so only contract PRs add them, one at a time.
3. **Features plug in through extension points, never by editing each other.** Each feature exports `routes` from `features/<name>/routes.tsx`; the shell globs them (and `src/**/dev-routes.tsx` for developer galleries such as `#/dev/art`). Each feature may also export any of the following from `features/<name>/extensions.tsx`, each item carrying an `order` number. F0 defines these interfaces in `src/app/extensions.ts` with one working example of each.

   | Extension point | Collected by | Item shape (indicative) |
   |---|---|---|
   | `todayCards` | Today screen | `{ id, order, Component }` |
   | `sheetSections` | Bed, tree and structure sheets | `{ id, order, appliesTo: 'bed' \| 'tree' \| 'structure' \| 'area', title, Component({ target }) , peek?: Component }` |
   | `sheetActions` | Sheet action row and long-press menu | `{ id, order, appliesTo, label, icon, run({ target }) \| Component }` |
   | `mapSources` | The map | `{ id, order, useLooks(layout, date) → { plants?, beds? } }`, typed as `MapSource` in `src/map/types.ts`: what grows where, and how each bed looks (moisture, condition, spoken words) |
   | `mapLayers` | Map layer chips | `{ id, order, label, Legend, useNodes(scene) → SceneNode[] }`, typed as `MapLayer` in `src/map/types.ts`. `useNodes` is called as a hook, so a layer can read its own data. |
   | `mapTools` | Map pointer routing | `{ id, order, isActive(state), onPointer, onTap, onLongPress, onKey, WorldOverlay, ScreenOverlay }` (Edit mode, region drawing), typed as `MapTool` in `src/map/types.ts` |
   | `settingsSections` | Settings | `{ id, order, title, Component }` |
   | `planViews` | Plan tab segmented control | `{ id, order, label, Component }` |
4. **All writes go through `db/repo.ts`** (`import { repo } from '@/db'`), which stamps sync metadata and keeps derived current-value fields in step (§4.6). No feature calls a Dexie table's `put` directly.
5. **World units are integer centimetres.** Display converts to metres.

## 4. Data model (the contract)

Defined once in `src/domain/types.ts`: Zod schemas with inferred types for everything stored or imported, plain types for values that are only computed. Summarised here; field names are normative. Schemas are strict, so an unknown field is an error rather than silently lost.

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
  frost?: FrostSettings;              // §4.7; user overrides and microclimate
  rotationScheme?: { years: 3 | 4; startYear: number; groups: string[][] };   // optional template; beds point at it with rotationSlot
  defaults: { soil: SoilType; wateringMethod: 'can' | 'hose' | 'drip'; canLitres: number; hoseLitresPerMin: number };
}

type Shape =
  | { type: 'rect'; x: number; y: number; w: number; h: number; rotationDeg?: number }
  | { type: 'polygon'; points: [number, number][]; rotationDeg?: number }
  | { type: 'circle'; cx: number; cy: number; r: number };
// A rect's x, y and a polygon's points are before rotation. Both turn clockwise about the centre of
// their bounding box, so a turned bed of any shape carries its bed-local plantings.

interface Bed extends SyncMeta {
  plotId: string; name: string; shape: Shape; z: number;
  use: 'annual' | 'perennial' | 'nursery' | 'fallow';
  soil: SoilType;                     // 'sand' | 'sandy-loam' | 'loam' | 'clay-loam' | 'clay' | 'silt' | 'compost-mix'
  soilDepthCm: number | null;         // null = open ground
  raised: boolean; edging?: 'timber' | 'none' | 'brick';
  rotationSlot?: number;              // position in the plot's rotation scheme, if one is used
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
  region?: Shape;                             // part of the bed, in BED-LOCAL coordinates (0,0 is the top-left of the bed's bounding box before rotation; convert with geometry's toBedLocal, toWorld and regionToWorld), so plantings travel with the bed; absent = whole bed
  layout: 'rows' | 'block' | 'single' | 'broadcast';
  spacing?: { inRowCm: number; betweenRowCm: number };   // override of crop default
  rowDirectionDeg?: number;
  plantCount?: number;                        // computed default, overridable
  seasonYear: number;                         // the harvest year it belongs to for rotation
  successionGroupId?: string; successionIndex?: number;
  plan: Partial<Record<StageKey, { from: ISODate; to: ISODate }>>;   // resolved windows, user-editable
  actual: Partial<Record<StageKey, ISODate>>;                         // what happened
  failed?: boolean;                           // status is NOT stored: derive it with schedule.statusOf(planting, today)
  seed: number;                               // for stable glyph variation
  needsConfirm?: boolean;                     // set when a smaller bed clipped its region
  notes?: string;
}
type StageKey = 'sowIndoors' | 'prickOut' | 'hardenOff' | 'plantOut' | 'sowDirect'
              | 'firstHarvest' | 'lastHarvest' | 'clear';

interface CustomCrop extends SyncMeta { crop: Crop }        // user-defined, same shape as built-in
interface CustomVariety extends SyncMeta { cropId: string; variety: Variety }
interface SeedPacket extends SyncMeta {                     // the seed box
  cropId: string; varietyName: string; supplier?: string; sowBy?: ISODate; quantity?: string; notes?: string;
}
```

### 4.3 Events (append-only facts)

```ts
interface WateringEvent extends SyncMeta {
  bedId: string; date: ISODate;
  kind: 'soak' | 'light' | 'cans' | 'litres' | 'minutes';   // what the user tapped
  litres: number;                                            // always stored, resolved at log time (a soak = litres to refill the bed then)
  method: 'can' | 'hose' | 'drip'; sourceButtId?: string;
}
interface SoilCheck extends SyncMeta { bedId: string; date: ISODate; state: 'wet' | 'moist' | 'dry' }
interface RainReading extends SyncMeta { plotId: string; date: ISODate; mm: number }   // user's rain gauge
interface Amendment extends SyncMeta {                    // the bed condition ledger
  bedId: string; date: ISODate;
  kind: 'manure' | 'compost' | 'leafmould' | 'lime' | 'fertiliser' | 'mulch' | 'mulch-removed' | 'green-manure-sown'
      | 'green-manure-dug-in' | 'dug' | 'forked' | 'weeded' | 'covered' | 'uncovered' | 'ph-test';
  cover?: Bed['cover']; mulch?: Bed['mulch'];              // required for 'covered' and 'mulch': what was put on
  material?: string;                                      // 'well-rotted horse manure', 'fresh', 'Growmore' …
  fresh?: boolean; amount?: string; ph?: number; notes?: string;
}
interface Harvest extends SyncMeta {
  plantingId?: string; treeId?: string; bedId?: string; date: ISODate;   // one of plantingId or treeId
  quantity: { kind: 'g'; g: number } | { kind: 'count'; n: number } | { kind: 'rough'; size: 'handful' | 'bowl' | 'trug' };
  final?: boolean;                                        // "that was the last of it": repo also sets Planting.actual.lastHarvest
  notes?: string;
}
interface Observation extends SyncMeta {                  // growth observations: exactly one of plantingId or treeId, and at least one of milestone, heightCm, vigour, notes
  plantingId?: string; treeId?: string; bedId?: string; date: ISODate;
  milestone?: MilestoneKey; heightCm?: number; vigour?: 'behind' | 'on-track' | 'ahead';
  photoIds?: string[]; notes?: string;
}
type MilestoneKey = 'germinated' | 'true-leaves' | 'established' | 'first-flower' | 'full-flower' | 'fruit-set'
  | 'pods-filling' | 'bulbing' | 'heading' | 'tasselling' | 'tops-falling' | 'dying-back' | 'colouring' | 'bolting' | 'cropping-slowing';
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
  soilTemp6cmC?: number /* at 09:00 */; humidHours90?: number; weatherCode?: number /* WMO */; sunHours?: number;
  rainByHourMm?: number[] /* 24 values, value h = rain from h:00 to h+1:00; today and the next two days only */;
  night?: { minC: number; cloudPct?: number; windKmh?: number } /* 18:00 the evening before to 09:00 on this date; mean cloud and wind */;
  fetchedAt: number }
interface ClimateStats { key: string; computedAt: number; years: number;
  lastFrostDoy: (number | null)[]; firstFrostDoy: (number | null)[]; lastGrassFrostDoy: (number | null)[];   // one entry per year; null = no frost that year
  normals?: { tMinC: number[]; tMaxC: number[]; rainMm: number[]; et0Mm: number[] } }   // 12 monthly values each: mean daily minimum and maximum, mean monthly total of rain and ET0
interface Setting { key: string; value: unknown }
```

Dexie tables: `plots, beds, areas, trees, structures, plantings, customCrops, customVarieties, seedPackets, wateringEvents, soilChecks, rainReadings, amendments, harvests, observations, problemLogs, notes, photos, taskStates, customTasks, weatherDays, climateStats, settings, editHistory`. There is no outbox table: sync (Release 3) finds changes by `updatedAt` against a per-server cursor kept in `settings`. Index `plotId`, `bedId`, `date` and `updatedAt` where present. A migration is a file in `src/db/migrations/` with an optional pure `upgradeRow(table, row)`, which upgrades both the device's database and backup files made by older versions.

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
  harvest: { style: 'once' | 'pick-over' | 'cut-and-come-again' | 'store'; durationDays: number;
             readyWhen?: string };          // the signs to look for
  spacing: { inRowCm: number; betweenRowCm: number; blockCm?: number; perStation?: number };
  height: { cm: number; needsSupport: boolean }; spreadCm: number;
  water: { need: 'low' | 'medium' | 'high'; kc: [number, number, number]; stageDays: [number, number, number, number];   // initial, development, mid, late
           rootDepthCm: number; depletionP: number; criticalStages: string[] };   // the crop file is the only home of Kc; data/tables holds per-group fallbacks used when a custom crop omits them
  perennial?: { harvestWindows: [string, string][];           // 'MM-DD' pairs each year, e.g. rhubarb ['04-01','07-31']
                yearsToFirstHarvest: number; yearlyCare: { name: string; window: [string, string]; note?: string }[] };   // prune, feed, mulch, thin fruit
  feed: 'light' | 'moderate' | 'heavy';
  manure: 'wants' | 'ok' | 'avoid-fresh'; ph?: [number, number]; limeBefore?: boolean;
  sun: 'full' | 'part';
  succession?: { intervalDays: number; maxSowings: number };
  goodAfter: string[]; goodBefore: string[];       // crop ids or rotation groups
  problems: { problemId: string; severity: 1 | 2 | 3 }[];
  protection: { type: 'fleece' | 'mesh' | 'netting' | 'collar' | 'cloche'; why: string; fromStage?: StageKey }[];
  care: { name: string; afterStage: StageKey; offsetDays: number; note?: string }[];   // earth up, pinch out, stake, thin
  milestones?: { key: MilestoneKey; label: string; daysToFirstHarvest: [number, number]; note?: string }[];   // e.g. broad bean first-flower: about 35 to 50 days before first picking
  thermal?: { baseC: number; gddToMaturity: [number, number] };   // growing degree days, only where a sourced figure exists
  varieties: Variety[];
  notes: string; sources: string[]; quality: 'reviewed' | 'unreviewed';
}
interface CropMethod {
  id: 'indoor-sow' | 'direct-sow' | 'sets' | 'tubers' | 'crowns' | 'bare-root' | 'plants'
    | 'autumn-indoor-sow' | 'autumn-direct-sow' | 'autumn-sets' | 'autumn-plants';   // unique within a crop; autumn methods crop the following year
  label: string;
  anchor: 'last-frost' | 'first-frost' | 'fixed';   // FrostDates.lastSafe | FrostDates.firstMedian | calendar dates
  sowWeeks?: [number, number];        // window for the method's FIRST STAGE (types.ts firstStageOf: sowing for seed, planting for the rest), relative to anchor (negative = before)
  sowDates?: [string, string];        // the same window as 'MM-DD' for 'fixed', used by day-length-driven crops (garlic, overwintering onions)
  depthCm?: number; germinationDays?: [number, number];
  weeksToTransplant?: number; hardenOffDays?: number;
  plantOutWeeks?: [number, number];   // only when plants are moved, from indoors or from a seedbed (leeks)
  minSoilTempC?: number;
  lastSowWeeks?: number;              // latest viable sowing, weeks relative to FIRST autumn frost (negative = before); or use lastSowDate
  lastSowDate?: string;               // 'MM-DD'
  frostShift: 'with-frost' | 'against-frost' | 'none';   // a label, not an extra shift: last-frost goes with with-frost, first-frost with against-frost, fixed with none, for custom crops too
  daysToMaturity?: [number, number];  // for a method that is slower or faster than the crop's own (autumn-sown broad beans)
  harvestDates?: [string, string];    // 'MM-DD', may run over new year: the season sets the harvest (garlic, purple sprouting broccoli)
}
interface Variety { id: string; name: string; type?: string; daysToMaturity?: [number, number]; harvestDates?: [string, string];
  overrides?: Partial<Pick<Crop, 'spacing' | 'hardiness' | 'height'>>; resistances?: string[]; agm?: boolean; notes?: string }
interface Problem { id: string; name: string; kind: 'pest' | 'disease' | 'disorder';
  affects: string[];                  // rotation groups or crop ids
  activeMonths: number[]; riskWindows?: [string, string][];   // 'MM-DD' pairs: when to keep it covered (carrot fly flights); absent = go by activeMonths
  trigger?: 'hutton' | 'frost' | 'heat' | 'wet-mild' | 'dry-spell' | 'wind';
  prevention: string[]; signs: string; whatToDo: string; soilPersistenceYears?: number; sources: string[] }
```

**Harvest rule.** Perennials crop in the variety's `harvestDates`, or else in every one of `perennial.harvestWindows`, once `yearsToFirstHarvest` have passed. For the rest, the first match wins: (1) the variety's `harvestDates`, if the method has them too; (2) the method's `harvestDates`; (3) the method's `daysToMaturity`; (4) the variety's; (5) the crop's. Dates mean the first such window that *starts* after the planting's first stage, so broccoli sown in April crops next spring. Days count from the stage in `maturityFrom`, or from the first stage when the method has no such stage (`plants`, `sets`). A `plants` method carries its own `daysToMaturity` when the plants are bought part-grown.

### 4.6 Rules that go with the model

- **Cover and mulch have history.** `Bed.cover` and `Bed.mulch` hold the current value for drawing. Whenever they change, `repo` also writes a dated `Amendment` (`covered` with `cover`, `uncovered`, `mulch` with `mulch`, `mulch-removed`). The water model reads the history from amendments, so changing a cover today does not rewrite the past. It works the other way too: adding, changing or removing a cover or mulch amendment sets the bed's current value from the latest line dated today or earlier. `repo.settleLedger()` runs when the app opens, so a line dated in the future takes effect when its day comes. Only `cloche`, `coldframe`, `polytunnel` and `greenhouse` block rain; `fleece` and `mesh` let it through.
- **Plantings follow their bed.** Regions are bed-local, so moving, rotating or resizing a bed carries its plantings. Resizing a bed smaller than a region clips the region and sets `needsConfirm` on the planting; `repo` does this for every change to a bed's shape, including undo. In a bed that is not a rectangle the region becomes the largest rectangle still on the bed. A planting that lost all its ground becomes unplaced (`bedId: null`).
- **Status is derived.** `schedule.statusOf(planting, today)` returns `planned | sown | pricked-out | hardening | planted-out | harvesting | cleared | failed` from `actual` and `failed`.
- **Starter plot.** `docs/starter-plot.json` is a loose, human-readable file with its own `StarterPlot` Zod schema in `db/seed.ts`. The seed fills every missing field from defaults (soil loam, open ground, not raised, cover open, mulch none, normal exposure, no slope, `z` by order, trees deciduous) and maps bed names to ids. F0 seeds the layout only. Package C1's first PR ships the crops the starter needs (`parsnip`, `leek`, `purple-sprouting-broccoli`, `rhubarb`, `strawberry`, `apple`, `plum`) and adds the starter plantings, using `plants` or the crop's default method, the current season year and no actual dates.
- **Time zone** defaults to `Europe/London` until a location is set.
- **Deleting** marks a row with `deletedAt`. Deleting a bed also deletes its plantings, and undo brings both back. Events that pointed at them stay.
- **Undo history** lives in `editHistory` (`{ id, at, label, scope, undoneSeq, before: Row[], after: Row[] }`, capped at 100 entries, not synced) and is written by `repo.transaction(label, fn, { scope })`. `repo.undo({ historyId })` takes back one step for a toast; `repo.undo({ scope })` and `repo.redo({ scope })` walk one screen's own steps, so undoing a layout edit never undoes a watering. Undo applies the same rules as any other write, and refuses with `changed-since` when a later change touched the same rows.
- **Export** is one JSON file of all synced tables except photos, including deleted rows, plus an optional separate zip of photos, so a phone never has to hold every photo in memory as text.
- **Water model start.** A bed's bucket starts at field capacity if its first computed day falls between November and March, otherwise 30% depleted. If more than 92 days have passed since the last computed day, the service backfills from the archive API; if that fails, the bed restarts from the rule above and its reason line says the estimate was reset and invites a soil check.

### 4.7 Shared value types

```ts
type Polygon = { type: 'polygon'; points: [number, number][]; rotationDeg?: number };
type Family = 'brassicaceae' | 'fabaceae' | 'amaryllidaceae' | 'solanaceae' | 'apiaceae' | 'amaranthaceae'
            | 'cucurbitaceae' | 'asteraceae' | 'poaceae' | 'rosaceae' | 'lamiaceae' | 'polygonaceae'
            | 'grossulariaceae' | 'ericaceae' | 'boraginaceae' | 'other';
type GlyphKey = 'brassica' | 'allium' | 'leek' | 'legume-bush' | 'legume-climbing' | 'potato' | 'tomato'
              | 'root' | 'beet' | 'cucurbit' | 'salad' | 'sweetcorn' | 'herb' | 'strawberry' | 'rhubarb'
              | 'asparagus' | 'artichoke' | 'soft-fruit' | 'cane-fruit' | 'tree' | 'flower' | 'green-manure';
interface FrostSettings { microclimate: 'frost-pocket' | 'average' | 'sheltered';
  override?: { lastFrost?: string; firstFrost?: string } }            // 'MM-DD'
interface FrostDates { lastMedian: ISODate; lastSafe: ISODate; lastGrassSafe: ISODate; firstMedian: ISODate;
  source: 'computed' | 'override' | 'default'; years?: number }       // 'default' = a UK-wide fallback until history loads
type Reason =                                                          // structured facts; the UI writes the sentence
  | { kind: 'rain'; mm: number; days: number } | { kind: 'et'; mm: number; days: number }
  | { kind: 'watered'; litres: number; date: ISODate } | { kind: 'forecast-rain'; mm: number; date: ISODate; probPct: number }
  | { kind: 'tree'; treeId: string; sharePct: number } | { kind: 'hedge'; areaId: string; sharePct: number }
  | { kind: 'cover'; cover: Bed['cover'] } | { kind: 'mulch' } | { kind: 'soil-check'; state: SoilCheck['state']; date: ISODate }
  | { kind: 'critical-stage'; cropId: string; stage: string } | { kind: 'model-reset' }
  | { kind: 'rotation'; group: string; lastYear: number; minGapYears: number } | { kind: 'soil-disease'; problemId: string; untilYear: number }
  | { kind: 'amendment'; amendment: Amendment['kind']; date: ISODate } | { kind: 'season'; note: string }
  | { kind: 'soil-temp'; c: number; needC: number } | { kind: 'frost-risk'; date: ISODate; tMinC: number }
  | { kind: 'observation'; milestone: MilestoneKey; date: ISODate } | { kind: 'height'; cm: number; expectedCm: number; date: ISODate }
  | { kind: 'thermal-time'; pct: number } | { kind: 'drift'; days: number; plantingId: string }
  | { kind: 'harvest-rate'; lastDate: ISODate; trend: 'rising' | 'steady' | 'falling' }
  | { kind: 'text'; text: string };                                    // escape hatch; prefer a structured kind
interface Task { key: string;                                          // stable; matches TaskState.taskKey
  kind: 'sow-indoors' | 'prick-out' | 'harden-off' | 'plant-out' | 'sow-direct' | 'harvest' | 'clear' | 'care'
      | 'water' | 'protect' | 'condition' | 'tree-care' | 'custom' | 'wait' | 'observe';
  title: string; window: { from: ISODate; to: ISODate }; bedId?: string; plantingId?: string; treeId?: string;
  reasons: Reason[]; action?: { stage: StageKey } | { amendment: Amendment['kind'] } | { water: true } | { observe: MilestoneKey } }
interface Alert { key: string; kind: 'frost' | 'blight' | 'pest-window' | 'wind' | 'heat' | 'dry-spell';
  severity: 1 | 2 | 3; title: string; problemId?: string; affects: { plantingId: string }[];
  from: ISODate; to: ISODate; whatToDo: string; reasons: Reason[] }
interface Suggestion { key: string; cropId: string; methodId: string; bedId: string;
  window: { from: ISODate; to: ISODate }; score: number; reasons: Reason[]; cautions: Reason[] }
interface HarvestForecast { plantingId: string;                        // derived, never stored; Planting.plan stays the user's plan
  firstHarvest: { from: ISODate; to: ISODate }; lastHarvest: { from: ISODate; to: ISODate };
  driftDays: number; confidence: 'low' | 'medium' | 'high'; basis: Reason[] }
interface PlanAdjustment { key: string;                                // derived; dismissed through TaskState with taskKey = key
  kind: 'shift-follow-on' | 'delay-sowing' | 'resow' | 'swap-crop' | 'clear-early' | 'extend-harvest';
  title: string; changes: { plantingId: string; stage: StageKey; from: ISODate; to: ISODate }[];
  create?: { cropId: string; methodId: string; bedId: string; window?: DateWindow }[]; reasons: Reason[] }
```

Typed settings keys (`settings` table, per device, not synced): `theme`, `pinnedTab`, `lengthUnit`, `textures`, `calm`, `keepAwake`, `lastBackupAt`, `onboardingChecklist`, `syncCursor` and `demoMode`. Can size and hose rate live in `Plot.defaults`, so that they travel with a backup.

Ownership of overlapping jobs, so that nothing is built twice:

| Thing | One owner |
|---|---|
| Frost detection from the forecast (`frostOutlook`) | `domain/frost` (D2). `domain/problems` (D6) turns it into an `Alert` gated on tender plantings. |
| `tasksForPlanting` and `statusOf` | `domain/schedule` (D4) |
| `tasks.today` merge and capping | `domain/tasks` (U4), which only merges lists it is given |
| Perennial and tree yearly care tasks | `domain/schedule` (D4), from `Crop.perennial.yearlyCare` |
| Butt level and `buttAdvice` | `domain/water` (D3). D7 only ranks crops and gaps. |
| Rain-gauge entry UI | bed sheet Water section (U3); D2 only stores and uses `RainReading` |
| Wording of `Reason`s and dates | `domain/reasons` (D5). Every screen calls it instead of writing its own sentence. |

### 4.8 Additions requested, not yet in `types.ts`

These come from [`research/10-growth-stages-and-harvest-prediction.md`](research/10-growth-stages-and-harvest-prediction.md). The contract PR that lands each one moves it into the sections above and deletes it here. All are optional fields or new enum values, so no stored data needs migrating.

```ts
// Stored
MilestoneKey += 'silking' | 'bud-burst'          // sweetcorn's best predictor; the start of a fruit tree's year
Observation.notYet?: boolean                     // looked for `milestone` on this date and it was not there yet: the forecast cannot be earlier
Observation.extent?: 'some' | 'half' | 'most'    // how much of the crop shows the milestone (onion tops fallen; patchy emergence = 'some')
Observation.readiness?: 'not-yet' | 'nearly' | 'ready'   // the answer to the crop's readiness test; counts towards "at least one of"

// Reference data
Crop.harvest.style += 'stand'                    // stands in the ground and is taken as needed (leeks, parsnips, kale)
Crop.harvest.pickEveryDays?: number              // pick-over rhythm, e.g. runner beans 3
Crop.harvest.keepsDays?: number                  // how long it stays good on the plant once ready; small = "pick within about N days"
Crop.harvest.endsWith?: ('frost' | 'bolting' | 'blight' | 'heat' | 'mildew')[]
Crop.milestones[].gddToFirstHarvest?: [number, number]   // growing degree days above thermal.baseC, where a sourced figure exists
Crop.thermal.capC?: number                       // upper threshold for degree days
Crop.observeHeight?: boolean                     // offer the height question for this crop
CropMethod.pace?: 'warmth' | 'calendar' | 'daylength'   // what sets its timing; default 'warmth'. 'calendar' for overwintered methods and fruit, 'daylength' for bulbing onions, shallots and garlic
CropMethod.holdDaysMax?: number                  // how long a plant can wait in a bigger pot past planting age; 0 = do not hold
CropMethod.lastPlantWeeks?: number               // latest planting for a worthwhile crop, relative to FIRST autumn frost (negative = before)
CropMethod.lastPlantDate?: MonthDay              // or a fixed date

// Seed stock (R28)
SeedPacket.varietyId?: string                    // set when the packet is a catalogue or custom variety; varietyName stays for free text
SeedPacket.packedYear?: number                   // the year on the packet, or the year it was bought
SeedPacket.amount?: 'full' | 'most' | 'some' | 'empty'   // rough stock, set without typing
SeedPacket.count?: number                        // optional exact stock, in `unit`
SeedPacket.unit?: 'seeds' | 'g' | 'sets' | 'tubers' | 'cloves' | 'plants'
SeedPacket.finishedOn?: ISODate                  // when it was used up
SeedPacket.testedOn?: ISODate                    // "Still fine": a germination test passed on this date
Planting.seedPacketId?: string                   // which packet a sowing came from
Crop.seedLifeYears?: [number, number]            // how long the seed usually keeps, cool and dry: [short, typical] in years; parsnip [1, 1]

// Draft my plan (R29): one new table, `growLists`, with one row per plot and season
interface GrowList extends SyncMeta {
  plotId: string
  seasonYear: number
  variant: number                                // which arrangement is showing: 0 = best; "Try another" adds 1
  items: GrowListItem[]
}
interface GrowListItem {
  id: string
  cropId: string
  varietyId?: string
  varietyName?: string
  seedPacketId?: string
  amount: 'little' | 'some' | 'lots'
  succession?: boolean                           // "Keep it coming"
  mustHave?: boolean
  leftOut?: boolean                              // removed from the draft, kept on the list
  pins?: {                                       // placements the owner locked, moved or resized
    index: number                                // which sowing of the item, from 0
    bedId: string
    region?: Shape                               // bed-local, as Planting.region
    methodId?: CropMethod['id']
    startFrom?: ISODate
  }[]
}
```

The draft itself is derived and never stored: `draftPlan` (5.8) works it out again from the grow list, its pins and the plot's data. Package D7 adds the derived types `DraftPlan`, `DraftPlacement` and `DraftFix` and the `Reason` kinds it needs (`follows`, `family-together`, `near-water`, `tall-crop`, `shade`, `seed-in-box`, `no-history`, `no-room`, `pin-conflict`) in its own contract PR. Package U10 adds the `Reason` kinds for seed states (`seed-age`, `seed-sow-by`, `seed-stock`, `seed-need`, `seed-test`) in the same way.

Package D8 refines the derived types in its own contract PR as it builds: `HarvestForecast` gains `likelyFirst: ISODate`, `status: 'on-track' | 'late' | 'early' | 'check'` and `nextMilestone?: { key: MilestoneKey; window: DateWindow }`; `PlanAdjustment.kind` gains `'hold-and-pot-on' | 'interplant' | 'part-clear' | 'move-bed' | 'bring-forward' | 'catch-crop' | 'green-manure'`, with `alternativeTo?: string` (the key of the proposal it is an option for) and `jobs?: { title: string; due: ISODate }[]`; `Reason` gains `{ kind: 'weather-pace'; days: number }`, `{ kind: 'own-record'; days: number; seasons: number }`, `{ kind: 'readiness'; answer: 'not-yet' | 'nearly' | 'ready'; date: ISODate }`, `{ kind: 'hold-limit'; cropId: string; days: number }` and `{ kind: 'latest-date'; cropId: string; date: ISODate }`.

## 5. Domain modules

Each is a folder in `src/domain/` exposing pure functions. Signatures are indicative; the build thread refines them but keeps them pure. Parameter tables come from research 03 §2.5 and §3.2 and live in `src/data/tables/`.

### 5.0 `dates`
`src/domain/dates.ts` has the arithmetic on `YYYY-MM-DD` and `MM-DD` strings that every module needs (`addDays`, `daysBetween`, `dateInZone`, `inYearlyWindow` and so on). Use it instead of `Date`.

### 5.0a `reasons`
`describeReason(reason, names)` and `describeReasons(reasons, names)` turn structured reasons into plain sentences; `names` looks up what the user calls a crop, tree or problem. A new `Reason` kind must be worded here (the type check fails until it is). The same folder words dates: `formatDay` ("Thu 14 May"), `formatMonth` ("Nov '26"), `formatAbout` ("late Jul"), `formatRange` and `formatRelative`. `rotation/groups` has each rotation group's letter, its name, and `cropsOf(group)` for use inside a sentence.

### 5.1 `geometry`
Shape area, bounds, centroid, point-in-shape, shape intersection area (sampled grid is fine), distance from point to shape, rotate, snap, camera maths (`screenToWorld`, `worldToScreen`, `applyPinch`), free-space finding inside a bed.

### 5.2 `frost` and the weather service
- `services/weather` fetches one Open-Meteo forecast call (`past_days=92`, `forecast_days=16`, daily rain, ET0, min and max temperature, rain probability, gusts, weather code and sunshine; hourly temperature, humidity, cloud, wind, rain and 6 cm soil temperature) and stores `WeatherDay` rows. Open-Meteo's hourly rain is the sum of the hour before its time stamp, so it is shifted by one hour to fit `rainByHourMm`. Refetch at most every three hours; handle 429 with backoff; work offline from cache and show "weather updated 5 h ago". A provider interface allows another source later. Coordinates are rounded to two decimals before sending.
- Once per year (and on location change) it fetches 30 years of daily minimum and maximum temperature, rain and ET0 from the archive API, and stores per-year frost days and monthly normals in `ClimateStats`.
- `frostDates(stats, microclimate)` returns the median and 90%-safe last frost, median first autumn frost, and a grass-frost (2 °C) safe date. `microclimate` is a user nudge (frost pocket, average, sheltered or urban) of a few days either way. The user may override any date.
- `frostOutlook(forecast, today)` gives short-range warnings (air frost at 0 °C or below, ground frost risk at 2 °C or below with light wind).
- `rollingLastFrost(stats, forecast, today)` narrows the estimate as spring progresses: once the 16-day forecast is frost-free and the date is past the 90% date, it says "probably over".

### 5.3 `water`
The per-bed daily bucket from research 03 §2.2: `computeBedWater(bed, plantings, weatherDays, events, influences, today) → { series, depletionMm, tawMm, rawMm, state, daysUntilWater, needLitres, reasons[] }`.
- Inputs in: rain (user gauge reading beats the API), watering events (1 litre on 1 m² is 1 mm), no rain for beds under a rain-blocking cover (§4.6).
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
- `draftPlan(input) → DraftPlan` (R29) proposes a whole season for the plot. `input` is `{ plot, beds, areas, trees, structures, plantings, amendments, problemLogs, crops, growList, seedPackets, frost, clearDates?, today }`. `clearDates` optionally carries forecast clearing dates for standing crops (from 5.10), passed in as data so that this module does not depend on that one.
  1. **Free ground.** For each bed with `use: 'annual'` that is not `locked`: the free windows of the season after existing plantings, from their actual or planned dates, or from `clearDates`. Perennial beds and standing crops are never moved.
  2. **What each item needs.** `amountFor(crop, amount)` gives an area and a plant count from `data/tables/amounts.ts`. By default "little", "some" and "lots" are about a quarter, a half and the whole of a standard bed at the crop's spacing, with per-crop overrides (courgettes 1, 2 or 4 plants; sweetcorn never fewer than a block of nine). An item with `succession` becomes several sowings at the crop's interval, stopping at the last viable date. Candidate methods and stage windows come from `schedule`.
  3. **Where it can go.** Regions are whole, half, third or quarter beds, cut across the bed's long side, as bed-local shapes. A candidate is an item's sowing in a bed, region, method and start date whose time in the ground fits a free window.
  4. **Score.** A weighted sum of terms, each of which also yields a `Reason`: the season margin; `rotationCheck` (an "avoid" is never placed unless pinned, a "caution" costs); `conditionRules` (manured or composted ground for crops with `manure: 'wants'` or `feed: 'heavy'`, no fresh manure for `avoid-fresh`, lime for `limeBefore`); the crop's water need against the bed's tree and hedge share (5.4), and the distance to the nearest tap or butt; `sun` against the bed's shade; tall crops (`height.cm` of 150 or more, or `needsSupport`) preferred where their shadow, worked out from `northBearingDeg`, falls off the beds, and kept out of beds marked exposed; one rotation group to a bed, and neighbouring beds for a group that needs more than one; `goodAfter` and `goodBefore` for follow-ons in the same bed; seed in the box as a tie-break. The weights sit in one table, each with a comment, and are marked as judgements to tune.
  5. **Search.** Pins are placed first, then must-haves, then the largest and most constrained items. Each takes its best candidate; then single moves and pairwise swaps are tried until nothing improves, within a fixed budget of evaluations. Variant `n` is found by penalising the item-and-bed pairs used by the variants below `n`, so "Try another" is stable and different. The same input always gives the same output.
  6. **Result.** `DraftPlan { seasonYear, variant, placements, unplaced, notes, askedM2, freeM2 }`. A `DraftPlacement` is `{ key, itemId, index, cropId, varietyId?, seedPacketId?, bedId, region?, methodId, plan, plantCount, follows?, pinned, score, reasons, cautions, alternatives }`: `plan` has the shape of `Planting.plan`, and `alternatives` holds the best three other beds with their reasons and what each would swap with. An `unplaced` entry carries its reasons and its `fixes` (`reduce`, `follow`, `pots`, `leave-out`). `notes` says what could not be checked, such as a bed with no history.
  7. `acceptDraft(draft, keys?) → New<Planting>[]` turns placements into plantings. It is pure: the Plan feature writes the result through `repo` in one transaction with one undo entry.
- `tasks.today(allInputs, today) → { overdue, today, thisWeek }` merges planting tasks, watering, alerts, condition jobs, tree care and custom tasks, applies `TaskState`, and caps what is shown (the rest sit behind "Show more").

### 5.9 Water butts
`buttLevel(butt, roofArea, weatherDays, wateringEvents)`: harvest = roof area × rain × 0.85, minus watering drawn from it, capped at capacity. `buttAdvice(plot, structures, beds)` suggests where to add a butt (roofs with no butt, distance from roofs to the thirstiest beds) and what size is worth having.

### 5.10 `forecast`: live harvest forecasts and plan adjustments

Method and numbers: [`research/10-growth-stages-and-harvest-prediction.md`](research/10-growth-stages-and-harvest-prediction.md) §5 and §6. All functions are pure.

**`harvestForecast(planting, crop, observations, harvests, weather, frost, calibration, today) → HarvestForecast`**

1. **Anchor on the latest evidence.** In rising order of trust: the planned first stage; the actual sowing or planting date; the latest logged milestone that the crop lists in `milestones`; a readiness answer; the first logged harvest. A later anchor replaces everything before it, so after "silks showing" the sowing date and the spring weather no longer matter.
2. **Count forward from the anchor.** From a milestone, add its `daysToFirstHarvest` range, or its `gddToFirstHarvest` range turned into dates when the method's `pace` is `'warmth'` and the crop has `thermal`. From a sowing or planting date, use the harvest rule in §4.5 (`daysToMaturity` or `harvestDates`), or `thermal.gddToMaturity` when present. Degree days use observed temperatures up to today, then the forecast, then the monthly normals in `ClimateStats`; the early and late ends of the window use a warm and a cool year from the same statistics.
3. **Scale gently where there are only days.** For `'warmth'` methods with no degree-day figure, stretch or shrink the remaining days by how warm it has been against normal, limited to between 0.75 and 1.5. For `'calendar'` methods do not scale. For `'daylength'` methods keep the result inside the method's harvest dates.
4. **Use what has not been seen.** A `notYet` observation, or a milestone still missing after its own cautious date, pushes the early end of the window to at least that date plus the shortest remaining time. When the likely date has passed and the next milestone is not logged, set `status: 'check'` and ask; never let the forecast drift silently.
5. **Nudge, do not jump.** `vigour` of behind or ahead moves the likely date by about 30% of the remaining time. Height does the same only when `observeHeight` is set, by comparing with the crop's mature height scaled by progress.
6. **Readiness answers override.** `not-yet` moves the early end to a few days on; `nearly` sets the window to roughly 2 to 10 days from the answer; `ready` sets first harvest to that day.
7. **Learn the plot.** `calibration` is derived from past seasons (pure function `learnCalibration(plantings, observations, harvests, crops)`): for each crop and stage with both ends recorded, the ratio of actual to predicted, shrunk towards 1.0 with a weight of three seasons and limited to 0.6 to 1.6, with a whole-plot fallback. The reason list states it in days.
8. **Honest width.** Values from an `unreviewed` crop widen the window by a quarter. `confidence` is `high` for a window of 10 days or less, `medium` up to 21, otherwise `low`; the UI calls these Firm, Rough and Early guess.
9. **The end of cropping.** Start from first harvest plus `harvest.durationDays`; cut it at the first autumn frost for tender crops, at a blight or `dying-back` observation, or at `bolting`; extend it by a week whenever a harvest is logged inside its last week; a `final` harvest or `actual.clear` fixes it. For `'stand'` crops the end is when the crop spoils or the ground is needed, from the method's harvest dates.
10. **Say why.** `basis` carries the anchor, the weather effect in days, the plot's own correction and the data quality, as structured reasons. `driftDays` compares the likely date with the plan.

Trees and bushes are forecast the same way from `Observation.treeId` rows: bloom date plus the crop's (or variety's) usual interval, falling back to `perennial.harvestWindows`.

**`lateCause(planting, forecast, weather, bedWater, influences, observations) → Reason[]`** names the most likely reason for drift, in this order: temperature since the anchor against normal; a dry bed during a critical stage (from the water engine); shade on the bed (from influences); a check at planting out (planted from pots held past `holdDaysMax`, or within the last fortnight); day length (`pace` is not `'warmth'`); a problem logged on the planting or bed.

**`observationPrompts(plantings, crops, observations, forecasts, today) → Task[]`** returns `observe` tasks: the next unlogged milestone once today is inside its expected window; the emergence check for direct sowings from `germinationDays` (stretched for cold soil); the readiness test when the harvest window opens; "Finished?" after ten days without a logged harvest on a cropping pick-over planting. At most one per planting per week and two a day in total, chosen by how much the answer would narrow a forecast.

**`planAdjustments(plantings, forecasts, crops, beds, frost, today) → PlanAdjustment[]`** applies the playbook in research 10 §6:

- Trigger only when a forecast moves a bed's free date by more than about a week and another planting depends on that space, or when a sowing has failed, or a crop has bolted or been cleared early.
- First crop late, follow-on can wait (`gap ≤ holdDaysMax` and the new date is before the follow-on's latest planting date): propose holding, with a pot-on job.
- Otherwise rank the options an experienced grower would weigh, each with its consequence: interplant now (for pairs on the compatible list, such as leeks or brassicas between early potatoes); clear part of the bed; move the follow-on to free space in another bed that passes the rotation check; switch to the best crop that still fits the remaining season (through `suggest`); a green manure.
- First crop early: bring the follow-on forward if it is not yet sown, or offer a 4 to 6 week catch crop.
- Failed germination: re-sow, with the date after which it is no longer worth it (`lastSowWeeks` or `lastSowDate`).
- Successions: hold or bring forward later sowings so that forecast harvests stay evenly spaced.
- The best option is the proposal; the others carry `alternativeTo`. A dismissed proposal (a `TaskState` on its key) stays dismissed until the forecast moves by another week, which changes the key.

**`seasonGuards(plantings, crops, frost, weather, today) → Task[]`** gives the short-season reminders for tender crops, worked out backwards from the median first frost: stop outdoor tomatoes at four trusses, the last date a newly set squash can ripen, silks-by for sweetcorn.

### 5.11 `seeds`: seed stock

Pure functions over `SeedPacket`, crop data and the schedule (R28). Package U10 owns the module.

- `packetState(packet, crop, today) → { state: 'good' | 'use-this-year' | 'test-first' | 'replace', reasons }`. Rules, first match wins:
  1. `amount: 'empty'` or a `finishedOn` date: replace.
  2. A `testedOn` date in the last twelve months: use-this-year.
  3. No `packedYear` and no `sowBy`: good, with a reason that asks for the year.
  4. Otherwise the age is the year of the crop's next sowing (this year, or next year once this year's last sowing date has passed) minus `packedYear`, set against `Crop.seedLifeYears` `[short, typical]`: older than typical gives replace; equal to typical gives test-first; from short up to typical gives use-this-year; younger than short gives good. For a crop whose typical life is one year (parsnip), any packet from an earlier year is replace. A crop without `seedLifeYears` uses `[2, 3]` and its reason says that the figure is a general one.
  5. A `sowBy` date that has passed moves the state one step towards replace.
- `sowableFromBox(packets, crops, frost, plantings, today) → { now, soon, later, missed }`. Each row is `{ packetId, cropId, methodId, window, inPlan: plantingId[], reasons }`, from `schedule`'s sowing windows for every method of the packet's crop. Empty packets are left out. `soon` means the next 28 days.
- `replaceList(packets, crops, plantings, today) → { packetId?, cropId, varietyName?, reasons, need? }[]`: packets whose state is replace or test-first; packets whose `count` is lower than the season's planned sowings from them need (plant count times seeds per station, plus a quarter), when both numbers are known; packets marked "some" that have two or more planned sowings; and planned crops with no packet. A line dismissed with "Still fine" sets `testedOn`. A line dismissed with "Not growing it" is a `TaskState` whose `taskKey` is `seed:<cropId>:<seasonYear>`, so it needs no stored field.
- `stepDown(amount)`: full to most, most to some, some to empty.

## 6. Map rendering

The map core lives in `src/map/` (not in a feature) so that the Plot tab, the editor, plantings, layers and the bed sheet can all use it. It exports `<PlotMap>` (props: the layout from `useLayout()`, today's date, and the collected `mapSources`, `mapLayers` and `mapTools`), the map store (camera, selection, mode, chosen layer, scrubbed date), `buildScene`, hit-testing, and the plug-in interfaces from §3. The map never reads the database: features hand it data through `mapSources`. The camera's gesture logic is a pure reducer over pointer events and is unit-tested with synthetic events, because Playwright cannot produce a real pinch.

- A pure function `buildScene({ layout, plants, bedLooks, date }, options) → SceneNode[]` turns records into a flat, ordered list of drawables. SVG components only draw that list. If profiling on a real iPhone shows trouble, a canvas renderer can consume the same list.
- Layers bottom to top: ground, areas (paths, grass), beds, structures, plantings, trees and hedges, influence zones, overlays, selection and handles, then a screen-space HUD.
- Camera `{ x, y, zoom }` lives in Zustand. During a gesture the transform is written straight to the camera group in a `requestAnimationFrame` callback; the store is updated when the gesture ends.
- No SVG `<filter>` in the live scene. Shadows are extra shapes. Textures are small pre-rendered tiles in `<pattern>`, with a flat-colour fallback setting. Glyphs are `<use>` instances of shared `<symbol>`s. Below a zoom threshold glyphs collapse to swatches.
- The editor surface sets `touch-action: none`; the rest of the page scrolls normally.
- **Early risk check:** the first map PR must be opened on the owner's phone through its preview link with a stress scene (60 beds, 400 glyphs, textures on).

## 7. Delivery and phone access

- `deploy.yml` builds `main` and publishes `dist/` to the root of the `gh-pages` branch. `preview.yml` publishes every PR to `gh-pages/pr-preview/pr-<n>/` with its own database namespace, and comments the link on the PR. `ci.yml` runs Biome, `tsc`, Vitest, build and Playwright.
- **Primary address (needs one setting from the owner):** `https://benwhale.github.io/allotment-planner/`, once GitHub Pages is set to "Deploy from a branch: `gh-pages` / root" in the repository settings. This gives a proper origin, so the PWA installs to the home screen and storage persists.
- **Fallback that needs nothing:** `https://raw.githack.com/benwhale/allotment-planner/gh-pages/index.html`. Look-only: it shares an origin with other projects and cannot run a service worker, so data there should be treated as disposable.
- `.github/scripts/publish.sh` does all writes to `gh-pages`. It retries when two jobs publish at once, because GitHub cancels queued jobs that share a concurrency group and that would drop previews.
- Therefore the build must work under any sub-path: relative asset URLs and hash routes.
- **Service worker rules.** Only the production build on a first-party origin registers one. PR preview builds never do (a build flag), and the production worker excludes `/pr-preview/` from its navigation fallback so it cannot serve the main app in place of a preview. On `raw.githack.com` the app runs in **demo mode**: no service worker, a banner saying data there is temporary, and the location is kept in memory only, because that origin is shared with other people's pages and is cached for up to an hour.
- The main deploy must preserve the `pr-preview/` folder on `gh-pages` (the placeholder workflow in this repository force-pushes and must be replaced by F0). PR previews are reachable at the Pages address once Pages is enabled, and before that at `https://raw.githack.com/benwhale/allotment-planner/gh-pages/pr-preview/pr-<n>/index.html`; the preview comment should give both.
- An "Update available" toast (the PWA plugin's prompt) and the "last backup" age are part of the shell from the first release.
- Data moves between origins and devices by export and import (a single JSON file, with photos optional) until sync exists.
- Safari may evict storage for sites not on the home screen after seven days without use. Mitigations: an install coach on iOS, `navigator.storage.persist()`, a visible "last backup" age, and a weekly backup nudge.

## 8. Self-hosting and sync (Release 3)

- `server/`: Hono on Node with SQLite. It serves `dist/` and two endpoints, `POST /api/sync/push` and `GET /api/sync/pull?since=`, with last-write-wins per record on `updatedAt` and a server sequence number as the pull cursor. Append-only event tables merge by id. Photos sync as blobs by id.
- Before sync exists, self-hosting is just serving `dist/`: package H1 ships a tiny static server script and Dockerfile with `tailscale serve` instructions, and data moves by export and import.
- Run with `docker compose up` or `node server`, exposed with `tailscale serve` to get HTTPS on the tailnet (required for service workers). Access control is the tailnet plus a shared token.
- Every row already carries `updatedAt` and tombstones, so sync is an addition, not a rewrite. First sync from a device offers "merge" or "replace".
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
