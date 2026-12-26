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
| Storage | Dexie 4.4, with live reads of our own (`src/db/live.ts`, §3) |
| Validation | Zod 4.6 (entities, import files, crop data) |
| UI state | Zustand 5.1 for transient state only (camera, selection, mode, scrubber date) |
| Styling | Tailwind CSS 4.3 driven by CSS custom properties in `ui/tokens.css` |
| Components | Base UI 1.10 primitives (dialog, drawer, popover, tabs), wrapped in `src/ui/` |
| Motion, icons | Motion 15, `lucide-react` |
| Ids, dates | `uuid` v7; dates as `YYYY-MM-DD` strings in plot-local time, `date-fns` for arithmetic |
| Map rendering | React-managed SVG with an imperative camera and native Pointer Events (§6) |
| Tests | Vitest 5 (+ `fake-indexeddb`, Testing Library), Playwright 1.66 with iPhone (WebKit) and Pixel (Chromium) projects |
| Lint, format | Biome 2.6 |
| Checks, deploy | `npm run validate` before every merge, on the machine of whoever merges (04 §2.2). GitHub Actions: `deploy` (quick checks, then main → `gh-pages`), `preview` (each PR → `gh-pages/pr-preview/pr-N/`) |

Adding a dependency needs its own PR, because `package-lock.json` is the likeliest merge conflict.

## 3. Repository layout

```
src/
  app/              shell, routes, providers, tab bar, error boundary
  domain/           pure TS, one folder per module, each with index.ts + *.test.ts
    types.ts        entity types and Zod schemas (THE contract, §4)
    geometry/  schedule/  spacing/  sharing/  water/  influences/  frost/  weather/  rotation/
    condition/  problems/  suggest/  tasks/  reasons/  seeds/  forecast/  grow-list/
  db/               schema.ts, migrations/NNN-*.ts, repo.ts, hooks.ts, live.ts, export.ts, seed.ts
  data/
    crops/          one file per crop (carrot.ts …), auto-registered
    problems/       one file per problem
    tables/         soil.ts, trees.ts, shade.ts, warmth.ts, sharing.ts, dry-spells.ts,
                    kc-fallback.ts (default parameter tables)
  services/         weather/ (client, cache, provider interface),
                    plan/ (what is on the grow list and in the beds, for the screens that plan),
                    water/ (every bed's water, worked out once for the whole app),
                    backup/ (makes the file and hands it to the phone), sync/ (later)
  art/              style.ts (the one palette, line weights and sun), glyphs/ (one file per
                    family archetype), textures/, structures/, trees/; see its README.md
  ui/               tokens.css, components, format.ts (lengths and sizes in words)
  map/              shared map core: scene builder, camera, map store, pointer routing,
                    <PlotMap> component, layer and tool interfaces (§6). Not a feature.
  features/
    today/  plot/  plot-edit/  bed/  plantings/  plan/  journal/  crops/  seeds/
    suggest/  structures/  observe/  settings/  records/  onboarding/
e2e/                Playwright specs, one per feature
server/             sync server (Release 3)
docs/               this folder
```

Rules that keep parallel threads from colliding:

1. **Dependency direction is one-way.** `features → map, ui, art, domain, db, services`; `map → ui, art, domain`. The shell in `app` uses the shared layers and names no feature. `domain` imports only from `domain` and `data`. Features never import each other; anything shared moves down in its own PR.
2. **One file per crop, problem, glyph and route module**, registered with `import.meta.glob`. Adding one never edits a shared index. Database migrations are the exception: they are numbered, so only contract PRs add them, one at a time.
3. **Features plug in through extension points, never by editing each other.** Each feature exports `routes` from `features/<name>/routes.tsx`; the shell globs them (and `src/**/dev-routes.tsx` for developer galleries such as `#/dev/art`). Each feature may also export any of the following from `features/<name>/extensions.tsx`, each item carrying an `order` number. The interfaces are in `src/app/extensions.ts`, and `src/features/example/` has one working example of each (shown in the app only when switched on in `#/dev/gallery`). From `src/app`, a feature imports only `@/app/extensions` (types) and `@/app/shell` (`Screen`, `useToday`, `useNow`, `toastUndo`, `useSheet`, `openQuickActions` and similar). The sheet's state is its address: `#/plot/bed/<id>`, with `?do=<action id>` for an open action. Open and close it with `useSheet()`, never with a bare link, so that Back closes it and nothing piles up in the history. A sheet about the plot as a whole has an address too, `#/plot?sheet=<name>`, and `usePlotSheet(name)` does the same for it. Sections and actions say what they are for with `appliesTo`, and `onlyIf(record)` narrows that down, for example to water butts. They show while the plot is being looked at. Those with `mode: 'edit'` show in their place while the layout is being edited. A feature that needs the whole screen for a while, such as "Edit layout", puts a `<Mode>` on the page: the title bar turns to ink and names the mode, `ModeButton`s take the place of the tabs, and sheets rest on them (`ModeSheet` for one of the mode's own). `useUndoKeys` gives a mode Ctrl+Z, and `useBackFirst` lets Back put down what is in hand before it leaves the mode. When an action's `run` rejects, the shell says that it did not work. The shell gives every card, section and view its own error boundary, so a broken one leaves the rest of the screen working.

   | Extension point | Collected by | Item shape (indicative) |
   |---|---|---|
   | `todayCards` | Today screen | `{ id, order, Component }` |
   | `sheetSections` | Bed, tree and structure sheets | `{ id, order, appliesTo: 'bed' \| 'tree' \| 'structure' \| 'area', onlyIf?, mode?, title, Component({ target }), Peek? }`; `Peek` is a line that shows at every sheet height |
   | `plantingSections` | The page of a planting, below what it asks to decide and above its plan | `{ id, order, Component({ plantingId }) }`, typed as `PlantingSection`. It draws nothing when it has nothing to say |
   | `sheetActions` | Sheet action row and long-press menu | `{ id, order, appliesTo, onlyIf?, mode?, label, icon, showsOnMap?, run({ target, today, choose }) \| Component({ target, onDone }) }`; one with both acts at once, and `choose` opens `Component` to change what it did. With `showsOnMap` the sheet makes room for the map meanwhile and afterwards |
   | `mapSources` | The map | `{ id, order, useLooks(layout, date) → { plants?, beds?, structures? } }`, typed as `MapSource` in `src/map/types.ts`: what grows where, how each bed looks (moisture, condition, spoken words), and how full each water butt is |
   | `mapLayers` | The choices in View on the Plot tab | `{ id, order, label, kind?, crops?, showsRoots?, Legend, useNodes(scene) → SceneNode[], useLines?(layout, date) → { bedId, words }[] }`, typed as `MapLayer` in `src/map/types.ts`. `useNodes` is called as a hook, so a layer can read its own data. `paintBed(bed, fill)` gives a bed's soil one flat colour, `writePlate(scene, bed, words)` writes something else on its plate, and `blankBed(scene, bed)` is a bed with nothing to tell. Crops are left out while the layer is on, unless `crops: 'rows'` keeps them as drills. `useLines` says the same in words, for the list that View has in place of the map. |
   | `mapTools` | Map pointer routing | `{ id, order, isActive(state), entry?, onPointer, onTap, onLongPress, onKey, WorldOverlay, ScreenOverlay }` (Edit mode, region drawing), typed as `MapTool` in `src/map/types.ts`. It is given the scene with what the layers add, so that a tap can find that too. `mode?`, `staysUnderSheets?` and `Strip?` are for a tool that has the plot looked at in another way, such as on another day: the mode of the map while it is on, whether it stays on while the sheet of a bed is open (then the address of that sheet has it too, and `useToolSwitch(id)` from the shell switches it on and leaves it), and a line of controls that is on the Plot tab before the tool is on as well. `entry` is the button that switches the tool on: the Plot tab has it in its title bar, and gives it the focus back when the tool's mode ends. It opens `#/plot?tool=<id>`, unless the entry has an `onPress` of its own. That address has the tool on for as long as it is open, so any screen can link to it, and Back ends the mode. While a tool is on, the layers that View offers and the quick actions of a long press are off, and a press with a key or by a screen reader goes to the tool's `onTap` as a tap in the middle of the bed, with `isByKey` |
   | `settingsSections` | Settings | `{ id, order, title, Component }`. `/settings#id` opens the page there. |
   | `planViews` | Plan tab segmented control | `{ id, order, label, Component }` |
   | `overlays` | Over any page | `{ id, order, Component }`; it renders nothing until it has a reason to come up, such as the question after a sowing. One that nobody asked for is a `Dialog` with `isUnasked` |
4. **All writes go through `db/repo.ts`** (`import { repo } from '@/db'`), which stamps sync metadata and keeps derived current-value fields in step (§4.6). No feature calls a Dexie table's `put` directly.
5. **World units are integer centimetres.** Display converts to metres.
6. **Read crops through the catalogue.** `useCatalogue()` from `@/db` gives the built-in crops together with the user's own crops and varieties, with `crop(id)` and `variety(cropId, varietyId)`. Pure code takes the crops it needs as arguments. `searchCrops(catalogue.crops, text)` from `@/data/crops` is the one crop search: it knows other names, varieties, plurals and typing slips. Reading `builtInCrops` directly would miss what the user added.
7. **A screen is complete in its first picture.** Nothing on it moves or comes late, because all that it shows is on the phone. So screens read through the hooks of `@/db`, which give their answer in the first render: a table that has been asked for stays in memory and follows every change, also when no screen shows it, and `src/app/start.ts` reads everything ahead before the first screen opens. A question that needs several tables at the same moment is `shared(tables, query)`. A hook gives undefined only while a change is being read that was made just before the screen opened, which takes a few milliseconds, so show `Loading` or nothing then and never an empty state. A screen that is already open keeps its last answer meanwhile. What the hooks give must not be copied into state by an effect, because that draws the screen twice. `e2e/steady.spec.ts` films the tabs, the sheets and the start frame by frame.
8. **A phone is held sideways too.** Where there is room beside the page, on a wide screen and on a phone on its side, the tabs, the buttons of a mode and the sheets stand beside it. The shell and the kit see to that, and keep a page clear of the Dynamic Island. Whatever a feature lays over the page or the map asks for the same with the variant `beside:`, or `below:` for all other screens, and never with `lg:`. What is taken at the edges is in `--chrome-left`, `--chrome-right` and `--chrome-bottom` (`src/ui/index.css`), and what the phone keeps at its top for itself in `--safe-top`. Beside the page a sheet's title stays at its top, `--sheet-title` high, so whatever else stays in sight there stops under it (`ShapeSection.tsx`).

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
  ground: 'grass' | 'soil' | 'woodchip' | 'gravel' | 'paving' | 'fabric';   // 'fabric' = woven sheet against weeds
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
  needsConfirm?: boolean; notes?: string;
  locked?: boolean;                   // stays where it is in Edit layout, as for the three below
}

interface Area extends SyncMeta {     // non-growing ground and linear features
  plotId: string; name?: string; shape: Shape; z: number;
  kind: 'path' | 'grass' | 'hedge' | 'fence' | 'pond' | 'other';
  surface?: 'grass' | 'woodchip' | 'gravel' | 'paving' | 'soil' | 'fabric';
  heightCm?: number;                  // hedges and fences: shade, rain shadow, root strip
  evergreen?: boolean;
  needsConfirm?: boolean; locked?: boolean;
}

interface Tree extends SyncMeta {     // trees and large shrubs
  plotId: string; name: string; cropId?: string;   // e.g. 'apple'
  x: number; y: number;
  canopyRadiusCm: number; heightCm: number;
  rootstock?: string;                 // 'M27' | 'M9' | 'M26' | 'MM106' | 'MM111' | 'M25' | free text
  rootFactor?: number;                // root radius = factor × canopy radius; default from data/tables/trees.ts
  evergreen: boolean; plantedYear?: number;
  needsConfirm?: boolean; locked?: boolean;
}

interface Structure extends SyncMeta {
  plotId: string; name: string; shape: Shape; z: number;
  kind: 'shed' | 'greenhouse' | 'polytunnel' | 'coldframe' | 'compost' | 'waterbutt' | 'tap'
      | 'fruitcage' | 'bench' | 'gate' | 'stump' | 'other';
  heightCm?: number;
  butt?: { capacityL: number; roofStructureId?: string; roofAreaM2?: number; levelL: number;
           levelAt: ISODate; levelHour?: number };      // the hour, 0 to 23 at the plot, in which the level was seen: rain from
                                                        // then on is added. Without it, that day's rain is taken to be in it
  needsConfirm?: boolean; locked?: boolean;
}
```

### 4.2 Growing

```ts
interface Planting extends SyncMeta {
  plotId: string; bedId: string | null;      // null = planned but unplaced, or in pots at home
  cropId: string; varietyId?: string; varietyName?: string;
  seedPacketId?: string;                      // which packet it was sown from
  methodId: string;                           // which CropMethod of the crop
  region?: Shape;                             // part of the bed, in BED-LOCAL coordinates (0,0 is the top-left of the bed's bounding box before rotation; convert with geometry's toBedLocal, toWorld and regionToWorld), so plantings travel with the bed; absent = whole bed
  hostId?: string;                            // the planting it grows among, on the same ground: beans up the sweetcorn (§4.6)
  growItemId?: string;                        // the crop on the grow list that it came from, which may be gone since (§4.6)
  layout: 'rows' | 'block' | 'single' | 'broadcast';
  spacing?: { inRowCm: number; betweenRowCm: number };   // override of crop default
  rowDirectionDeg?: number;
  plantCount?: number;                        // computed default, overridable
  support?: Support;                          // what holds it up; absent = the usual one, which spacing.supportOf works out (§4.6)
  seasonYear: number;                         // the harvest year it belongs to for rotation
  successionGroupId?: string; successionIndex?: number;
  plan: Partial<Record<StageKey, { from: ISODate; to: ISODate }>>;   // resolved windows, user-editable
  pinned?: Pin[];                             // the dates in plan that stay as they were set, in the order set (§5.5)
  actual: Partial<Record<StageKey, ISODate>>;                         // what happened
  failed?: boolean;                           // status is NOT stored: derive it with schedule.statusOf(planting, today)
  seed: number;                               // for stable glyph variation
  needsConfirm?: boolean;                     // "Check me": a smaller bed clipped its region, or its dates are a guess
  notes?: string;
}
type StageKey = 'sowIndoors' | 'prickOut' | 'hardenOff' | 'plantOut' | 'sowDirect'
              | 'firstHarvest' | 'lastHarvest' | 'clear';
interface Pin {
  stage: Exclude<StageKey, 'prickOut' | 'hardenOff'>;   // those two follow the others
  sooner: number; hardenDays?: number;        // days sooner than the crop would be ready; days of hardening off to make do with
  start?: ISODate;                            // the first day for starting the crop when it was set
}
type Support = 'wigwam' | 'double-row' | 'canes' | 'net' | 'sticks' | 'arch' | 'strings' | 'cage' | 'stakes-and-string' | 'wires'
             | 'existing' | 'none';           // existing = something that stays when the crop goes, such as a fence

interface GrowItem extends SyncMeta {                       // a crop on the grow list, whether or not there is a bed for it yet (§4.6)
  plotId: string;
  seasonYear: number;                                       // the growing season it is wanted for, as rotation counts them (§5.6)
  cropId: string; varietyId?: string; varietyName?: string; seedPacketId?: string;
  amount?: 'little' | 'some' | 'lots';                      // absent = some
  start?: { from: ISODate; to: ISODate };                   // when the owner wants to sow it, or plant what is not sown, in that season: a day, or a whole month; absent = at the best time
  methodId?: string;                                        // absent = the way that suits the time
  succession?: boolean;                                     // "Keep it coming": sow it again and again
  mustHave?: boolean; leftOut?: number;                     // for "Draft my plan" (§4.6): finds a place first; the season whose draft gives it none
  place?: { seasonYear: number; bedId: string; from: number; to: number; kept?: boolean };   // where the draft of a season has it: part of a bed, in twelfths
}
interface CustomCrop extends SyncMeta { crop: Crop }        // user-defined, same shape as built-in
interface CustomVariety extends SyncMeta { cropId: string; variety: Variety }
interface SeedPacket extends SyncMeta {                     // the seed box (§5.11)
  cropId: string; varietyId?: string;                       // a variety in the catalogue or one of the user's own
  varietyName: string;                                      // always set, and all there is for a variety that has no id
  packedYear?: number;                                      // the year on the packet, or the year it was bought
  sowBy?: ISODate; testedOn?: ISODate;                      // the date on the packet; the day a germination test passed
  amount?: 'full' | 'most' | 'some' | 'empty';              // rough stock, set without typing
  count?: number; unit?: 'seeds' | 'g' | 'sets' | 'tubers' | 'cloves' | 'plants';   // for those who count; a count needs its unit
  finishedOn?: ISODate;                                     // when it was used up
  supplier?: string; quantity?: string; notes?: string;     // quantity as printed: 'about 300 seeds'
}
```

### 4.3 Events (append-only facts)

```ts
interface WateringEvent extends SyncMeta {
  bedId: string; date: ISODate;
  kind: 'soak' | 'light' | 'cans' | 'litres' | 'minutes';   // what the user tapped
  litres: number;                                            // always stored, resolved at log time (a soak = the litres of one good soak then, §5.3)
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
interface Observation extends SyncMeta {                  // growth observations: exactly one of plantingId or treeId, and at least one of milestone, readiness, heightCm, vigour, notes
  plantingId?: string; treeId?: string; bedId?: string; date: ISODate;
  milestone?: MilestoneKey;
  notYet?: boolean;                                       // looked for the milestone, and it was not there yet: such a row is not a sighting
  extent?: 'some' | 'half' | 'most';                      // how much of the crop shows the milestone (onion tops fallen; patchy seedlings = 'some')
  readiness?: 'not-yet' | 'nearly' | 'ready';             // the answer to the crop's readiness test (harvest.readyWhen)
  heightCm?: number; vigour?: 'behind' | 'on-track' | 'ahead';
  photoIds?: string[]; notes?: string;
}                                                         // notYet and extent say something about a milestone, so they need one, and never go together
type MilestoneKey = 'bud-burst' | 'germinated' | 'true-leaves' | 'established' | 'first-flower' | 'full-flower' | 'fruit-set'
  | 'pods-filling' | 'bulbing' | 'heading' | 'tasselling' | 'silking' | 'tops-falling' | 'dying-back' | 'colouring' | 'bolting' | 'cropping-slowing'
  | 'june-drop';                                            // only in a tree's yearly diary (02 §4.9): no crop file lists it
interface ProblemLog extends SyncMeta {
  bedId?: string; plantingId?: string; treeId?: string; date: ISODate;
  problemId?: string; title: string; severity: 1 | 2 | 3; photoIds?: string[]; notes?: string; resolvedAt?: ISODate;
}
interface Note extends SyncMeta { date: ISODate; text: string; bedId?: string; plantingId?: string; treeId?: string; photoIds?: string[] }
interface Photo extends SyncMeta { jpeg: ArrayBuffer; width: number; height: number; takenAt: number }   // resized to ≤ 1600 px
interface TaskState extends SyncMeta {                    // user decisions about generated tasks
  taskKey: string;                                        // stable key, e.g. `${plantingId}:plantOut` or `alert:frost:2027-04-18`
  state: 'done' | 'snoozed' | 'dismissed'; until?: ISODate; doneAt?: ISODate;
}
interface CustomTask extends SyncMeta { title: string; due?: ISODate; bedId?: string; doneAt?: ISODate; repeat?: 'weekly' | 'monthly' | 'yearly';
  firstDue?: ISODate }                                     // counts the repeats from here, so that a job for the 31st comes back to it after February
```

### 4.4 Caches (not synced)

```ts
interface WeatherDay { key: string /* `${lat2},${lon2}:${date}` */; date: ISODate; kind: 'observed' | 'forecast';
  rainMm: number; et0Mm: number; tMinC: number; tMaxC: number; rainProb?: number; gustKmh?: number;
  soilTemp6cmC?: number /* at 09:00 */; humidHours90?: number; weatherCode?: number /* WMO */; sunHours?: number;
  rainByHourMm?: number[] /* 24 values, value h = rain from h:00 to h+1:00; past days that a forecast request covered, today and the next two days */;
  night?: { minC: number; cloudPct?: number; windKmh?: number } /* 18:00 the evening before to 09:00 on this date; mean cloud and wind */;
  fetchedAt: number }
interface ClimateStats { key: string; computedAt: number; years: number;
  lastFrostDoy: (number | null)[]; firstFrostDoy: (number | null)[]; lastGrassFrostDoy: (number | null)[];   // one entry per year; null = no frost that year
  normals?: { tMinC: number[]; tMaxC: number[]; rainMm: number[]; et0Mm: number[];      // 12 monthly values each: mean daily minimum and maximum, mean monthly total of rain and ET0
    coolC?: number[]; warmC?: number[] } }                 // how far below and above the mean a cool and a warm year are: the quartiles of each month's mean over the years
interface Setting { key: string; value: unknown }
```

Dexie tables: `plots, beds, areas, trees, structures, plantings, growItems, customCrops, customVarieties, seedPackets, wateringEvents, soilChecks, rainReadings, amendments, harvests, observations, problemLogs, notes, photos, taskStates, customTasks, weatherDays, climateStats, settings, editHistory`. There is no outbox table: sync (Release 3) finds changes by `updatedAt` against a per-server cursor kept in `settings`. Index `plotId`, `bedId`, `date` and `updatedAt` where present. A migration is a file in `src/db/migrations/` with an optional pure `upgradeRow(table, row)`, which upgrades both the device's database and backup files made by older versions.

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
  harvest: { style: 'once' | 'pick-over' | 'cut-and-come-again' | 'store' | 'stand'; durationDays: number;   // 'stand' = keeps in the ground and is taken as needed (leeks, parsnips)
             readyWhen?: string;            // the signs to look for
             pickEveryDays?: number;        // the rhythm of picking over, e.g. runner beans 3
             keepsDays?: number;            // how long it stays good on the plant once ready; small = "pick within about N days"
             endsWith?: ('frost' | 'bolting' | 'blight' | 'heat' | 'mildew')[] };   // what usually ends the picking before durationDays is over
  spacing: { inRowCm: number; betweenRowCm: number; blockCm?: number; perStation?: number };
  height: { cm: number; needsSupport: boolean }; spreadCm: number;
  supports?: Exclude<Support, 'existing' | 'none'>[];   // what suits it, the usual one first; needsSupport says whether it has to have one
  water: { need: 'low' | 'medium' | 'high'; kc: [number, number, number]; stageDays: [number, number, number, number];   // initial, development, mid, late
           rootDepthCm: number; depletionP: number; criticalStages: string[] };   // the crop file is the only home of Kc; data/tables holds per-group fallbacks used when a custom crop omits them
  perennial?: { harvestWindows: [string, string][];           // 'MM-DD' pairs each year, e.g. rhubarb ['04-01','07-31']
                yearsToFirstHarvest: number; yearlyCare: { name: string; window: [string, string]; note?: string; putsUpSupport?: boolean }[] };   // prune, feed, mulch, thin fruit
  feed: 'light' | 'moderate' | 'heavy';
  manure: 'wants' | 'ok' | 'avoid-fresh'; ph?: [number, number]; limeBefore?: boolean;
  sun: 'full' | 'part';
  succession?: { intervalDays: number; maxSowings: number };
  goodAfter: string[]; goodBefore: string[];       // crop ids or rotation groups
  problems: { problemId: string; severity: 1 | 2 | 3 }[];
  protection: { type: 'fleece' | 'mesh' | 'netting' | 'collar' | 'cloche'; why: string; fromStage?: StageKey }[];
  care: { name: string; afterStage: StageKey; offsetDays: number; note?: string;       // earth up, pinch out, stake, thin
          putsUpSupport?: boolean }[];             // the job of putting up what holds the crop up; it makes way when that is another support
  milestones?: { key: MilestoneKey; label: string; daysToFirstHarvest: [number, number];   // e.g. broad bean first-flower: about 35 to 50 days before first picking
                 gddToFirstHarvest?: [number, number]; note?: string }[];                  // the same in growing degree days above thermal.baseC, where a source gives it
  thermal?: { baseC: number; capC?: number; gddToMaturity: [number, number] };   // growing degree days, only where a sourced figure exists; warmth above capC adds nothing
  observeHeight?: boolean;                         // its height says how far along it is, so ask for it
  seedLifeYears?: [number, number];                // how long its seed usually keeps, cool and dry: [short, typical] in years; parsnip [1, 1]
  varieties: Variety[];
  notes: string; sources: string[]; quality: 'reviewed' | 'unreviewed';
}
interface CropMethod {
  id: 'indoor-sow' | 'direct-sow' | 'sets' | 'tubers' | 'crowns' | 'bare-root' | 'plants'
    | 'autumn-indoor-sow' | 'autumn-direct-sow' | 'autumn-sets' | 'autumn-plants';   // unique within a crop; autumn methods crop the following year
  label: string;
  anchor: 'last-frost' | 'first-frost' | 'fixed';   // FrostDates.lastGrassSafe | FrostDates.firstSafe | calendar dates
  sowWeeks?: [number, number];        // window for the method's FIRST STAGE (types.ts firstStageOf: sowing for seed, planting for the rest), relative to anchor (negative = before)
  sowDates?: [string, string];        // the same window as 'MM-DD' for 'fixed', used by day-length-driven crops (garlic, overwintering onions)
  depthCm?: number; germinationDays?: [number, number];
  weeksToTransplant?: number; hardenOffDays?: number;
  plantOutWeeks?: [number, number];   // only when plants are moved, from indoors or from a seedbed (leeks)
  minSoilTempC?: number;
  lastSowWeeks?: number;              // latest viable sowing, weeks relative to FIRST autumn frost (negative = before); or use lastSowDate
  lastSowDate?: string;               // 'MM-DD'
  lastPlantWeeks?: number;            // latest planting out for a worthwhile crop, counted like lastSowWeeks; or use lastPlantDate
  lastPlantDate?: string;             // 'MM-DD'
  holdDaysMax?: number;               // how long a plant can wait in a bigger pot past planting age; 0 = do not hold
  pace?: 'warmth' | 'calendar' | 'daylength';   // what sets its timing; absent = 'warmth'. 'calendar' for overwintered crops and fruit, 'daylength' for onions, shallots and garlic that bulb up
  frostShift: 'with-frost' | 'against-frost' | 'none';   // a label, not an extra shift: last-frost goes with with-frost, first-frost with against-frost, fixed with none, for custom crops too
  daysToMaturity?: [number, number];  // for a method that is slower or faster than the crop's own (autumn-sown broad beans)
  harvestDates?: [string, string];    // 'MM-DD', may run over new year: the season sets the harvest (garlic, purple sprouting broccoli)
}
interface Variety { id: string; name: string; type?: string; daysToMaturity?: [number, number]; harvestDates?: [string, string];
  methods?: { id: CropMethod['id']; secondBest?: boolean;        // the crop's methods that suit it; absent = all alike, as far as anybody knows
              sowWeeks?: [number, number]; sowDates?: [string, string]; lastSowWeeks?: number; lastSowDate?: string }[];   // times of its own, inside the method's
  overrides?: Partial<Pick<Crop, 'spacing' | 'hardiness' | 'height'>>; resistances?: string[]; agm?: boolean; notes?: string }
interface Problem { id: string; name: string; kind: 'pest' | 'disease' | 'disorder';
  affects: string[];                  // rotation groups or crop ids
  activeMonths: number[]; riskWindows?: [string, string][];   // 'MM-DD' pairs: when to keep it covered (carrot fly flights); absent = go by activeMonths
  trigger?: 'hutton' | 'frost' | 'heat' | 'wet-mild' | 'dry-spell' | 'wind';
  prevention: string[]; signs: string; whatToDo: string; soilPersistenceYears?: number; sources: string[] }
```

**Harvest rule.** Perennials crop in the variety's `harvestDates`, or else in every one of `perennial.harvestWindows`, once `yearsToFirstHarvest` have passed. For the rest, the first match wins: (1) the variety's `harvestDates`, if the method has them too, but in a method that is only its `secondBest` no earlier than those of the method; (2) the method's `harvestDates`; (3) the method's `daysToMaturity`, made shorter or longer by as much as the variety's own differs from the crop's; (4) the variety's; (5) the crop's. Dates mean the first such window that *starts* at least 60 days after the planting's first stage, so broccoli sown in late March for picking from 1 April crops next spring, not next week. Days count from the stage in `maturityFrom`, or from the first stage when the method has no such stage (`plants`, `sets`). A `plants` method carries its own `daysToMaturity` when the plants are bought part-grown.

**A variety's own season.** In some crops the variety decides when it is grown, or how: Aquadulce Claudia is the broad bean for November, and some onions are only sold as sets for spring. `Variety.methods` names the methods of its crop that suit it. One with `secondBest` works, but is not what the variety is grown for: Aquadulce Claudia can be sown in March as well. A method can have a window and a last day of its own there, which lie inside those of the crop's method and count from the same anchor. When it has a window there but no last day, the end of the window is the last day for starting it, whatever the crop's method says. Everything else about it is as for the crop. The list is advice, so a method that is not on it can still be chosen, with a caution. In a crop where the varieties differ in this, each one in the library has the list, and a test sees to it. That is how the app can name the ones to look for in a method that is only for a few. A variety that the user adds has one only if they say which methods suit it.

**Care jobs** count from the stage they name. A `sowDirect` job, such as thinning, is left out for plants raised indoors. A `plantOut` job on a crop sown where it grows counts from sowing. Jobs that depend on how far the crop has got, such as pinching out beans or drying off onions, count back from `firstHarvest` with a negative offset, so that they suit spring and autumn sowings alike.

### 4.6 Rules that go with the model

- **Cover and mulch have history.** `Bed.cover` and `Bed.mulch` hold the current value for drawing. Whenever they change, `repo` also writes a dated `Amendment` (`covered` with `cover`, `uncovered`, `mulch` with `mulch`, `mulch-removed`). The water model reads the history from amendments, so changing a cover today does not rewrite the past. It works the other way too: adding, changing or removing a cover or mulch amendment sets the bed's current value from the latest line dated today or earlier. `repo.settleLedger()` runs when the app opens, so a line dated in the future takes effect when its day comes. Only `cloche`, `coldframe`, `polytunnel` and `greenhouse` block rain; `fleece` and `mesh` let it through.
- **Plantings follow their bed.** Regions are bed-local, so moving or rotating a bed carries its plantings. When a bed grows or shrinks, its plantings stay where they stand on the plot: if its left or top side moved, so did the corner that regions are measured from, and `repo` moves the regions the other way by as much. The regions in the undo history are measured from the same corner, so they move as well. Regions are never turned in their bed: a turned bed that is made round gives up its angle, and its plantings with it, but they keep their places round its middle. Resizing a bed smaller than a region clips the region and sets `needsConfirm` on the planting; `repo` does this for every change to a bed's shape, including undo. In a bed that is not a rectangle the region becomes the largest rectangle still on the bed. A planting that lost all its ground becomes unplaced (`bedId: null`). The same trimming happens when a planting is brought back, or moved back, to a bed that has since changed; in a bed that has the outline it had then, the planting gets back exactly the ground it had. A step sets the shape of a bed once: with two changes in one step, undo cannot tell how far the corner went, and plantings in the undo history come back in the wrong place. For the same reason a step does not both resize a bed and delete it. Each growth observation belongs to exactly one planting or tree.
- **Crops that share a bed.** Side by side, each planting has a `region` of its own. Crops that grow among each other, such as beans and squash among sweetcorn, are plantings of their own too, each with its dates, steps, spacing, count and harvest. The ones that fit round another name it in `hostId` and get the same `bedId` and `region` as it has. What was in the bed before its host came keeps the ground that it had. That one is their host, and has no `hostId`. One that joins later names the same host, also when that has gone by then. When a mix is copied, for another year or bed or as the other half of a split, they name the copy of the host. Whatever moves, resizes or splits one of them does it to all of them in one step.
- **Ask `spacing.growTogether(a, b)`** whether two plantings grow among each other, and do not compare ids. The host can be cleared or deleted before the others, which still belong together. Undo of an older step, or a backup merged from another device, can move one without the others, which leaves each on ground of its own, or give a host a `hostId`. Two are together when one names the other, or both name the same one, and at least half of the smaller one's ground is shared. Code that takes a crop going into another's ground for the end of that one, or for what follows it, asks this first. Code that adds up the ground that crops take counts shared ground once.
- **Supports belong to the planting.** `support` is what goes up for the crop and comes down after it: a wigwam, a double row of canes, a net. Absent means the usual one, which `spacing.supportOf(planting, crop, climbsHost)` works out. That is none for a crop that climbs its host, as beans do among sweetcorn, whatever was picked for it. For any other crop whose height needs one it is the first of the crop's `supports` (but no pea sticks for what grows taller than 1.2 m), or `canes` if it lists none, and for the rest it is none. Any planting can have `existing` or `none`, so a crop does not list those. A support has no size or place of its own, because both follow from the rows and the number of plants. What stays when the crop goes is on the map by itself, a fence as an `Area` and a trellis or an arch as a `Structure`, and what grows up it has the support `existing`.
- **The grow list** has a row for each crop that the owner wants to grow in a season, and not one row for the whole list. So undo takes back one crop and leaves the rest, and two devices that each add a crop both keep it when they are merged.
  - *Which season.* `seasonYear` is the growing season of 5.6, not the year of sowing or of picking. Garlic planted in October 2027 is on the list for 2028, and so is spring cabbage sown in August 2027. Sprouting broccoli sown in April 2027 is on the one for 2027, although it is picked in 2028. What comes back every year is on the list for the first season that it stands: asparagus planted in March 2027 is for 2027, although its first spears are cut in 2029. A green manure is on it for the year in which it is sown, so that it comes before the crop that it makes way for. A crop that is added without a date gets the season in which it can next be started: on 24 December 2026 that is 2027, for garlic (February) as for leeks (March). When the owner gives an item a day in another season, its `seasonYear` changes in the same step. `seasonFor` in `domain/grow-list` is this rule, and `outlookFor` says how and when an item would be started.
  - *Once or more.* A crop can be on a season's list more than once, for two varieties or for two times of the year. `itemFor` finds the one that a new planting is for: of the same season and variety, and, if the item has a time of its own that is still to come, within about a month of it. A variety that the library does not know goes by its name. An item for a season that has gone by stays until it is taken off or given a time in another season.
  - *What it becomes.* A planting that comes from the list names its item in `growItemId`. Repeat sowings all name the same one. What the owner sets or changes on the form is written to the item in the same step: the month or the day, the way of growing, the variety, and whether it is sown again. So is a variety that is said for all its sowings on the screen of the planting. What they leave alone is not, and neither are dates that the app chooses. So the item always says what was wanted last, whatever screen the crop was planted from, and nobody has to work that out from the dates of a plan. For as long as there is such a planting, it stands for the item. That holds for one that has lost its bed as well: it is the one that is listed as having no bed yet, and choosing a bed for it moves it and adds nothing. When the planting is deleted, or its bed is, the item is back on the list without anything being written to it. Taking a crop that is only planned out of its bed deletes the planting too. A variety that all its sowings have goes along, in case the list was never told. When a plan is for another season than its item, the item gets that season, on the form or on the way back to the list. The time that it was wanted at goes with the old season, unless the plan is for that very time: leeks for August 2027 are a crop for 2028 once their variety stands into spring, and still for August. A crop that was never on the list gets an item then, with a month or a day only if its dates show that one was asked for. An item can be taken off the list while its planting stays, so an id that leads nowhere means nothing. A planting that is planned again for another season names the item of that season, if there is one.
  - *It is only a wish.* An item is never drawn on the map and gives no jobs. What is sketched into a bed is a planting, whose status is `planned` until a first step is logged.
  - *A place in the draft.* "Draft my plan" (02 §4.10) gives a crop on the list a `place`: a bed, and a part of it. That is a proposal and no planting. It is drawn in the draft's own picture of the plot and nowhere else, gives no jobs, and has no dates, because those are worked out from the places of all the crops whenever the draft is shown (5.8). It counts in twelfths of the bed's longer side, from the left end, or from the top of a bed that is taller than it is wide, before the bed is turned. So nothing has to follow when a bed is moved or resized. In a bed that is gone, or that is no longer for any crop, it counts for nothing. With `kept` the owner put the crop there, or locked it, and drafting again leaves it there. A `mustHave` crop finds a place first when there is too little ground, and one that is `leftOut` stays on the list without one. A `place` and a `leftOut` name their season and count for no other, so nothing has to be cleared when a crop is given to another season, or brought back from it by Undo. When the draft is used, each planting names its item, as any other from the list does, and the `place` goes in the same step. A place is always in a bed of the plot, so there is none for a crop in pots at home.
  - *A new season* has rows of its own, and its list starts empty. Nothing is copied by itself, so no list has to be told from one that is still to be copied. What grew last year is offered again crop by crop (02 §4.10). One that is taken up keeps its variety, amount and `succession`, and never `start` or `methodId`. A planting that is copied for another year does not take its `growItemId` along.
- **Status is derived.** `schedule.statusOf(planting, today, crop?, variety?)` returns `planned | sown | pricked-out | hardening | planted-out | harvesting | cleared | failed` from `actual` and `failed`.
- **Starter plot.** `docs/starter-plot.json` is a loose, human-readable file with its own `StarterPlot` Zod schema in `db/seed.ts`. The seed fills every missing field from defaults (soil loam, open ground, not raised, cover open, mulch none, normal exposure, no slope, `z` by order, trees deciduous) and maps bed names to ids. F0 seeds the layout only. Package C1's first PR ships the crops the starter needs (`parsnip`, `leek`, `purple-sprouting-broccoli`, `rhubarb`, `strawberry`, `apple`, `plum`) and adds the starter plantings, using `plants` or the crop's default method. `seasonYear` is the year each is first picked, and the current season for perennials. The starter crops are already in the ground, so each gets a rough planting date from the file, and `needsConfirm`, which shows the "Check me" dot, until the owner has told us about it. A perennial without a date has always been there; anything else would read as a job still to do. When the owner puts a guess right, change the file and let `correctGuesses`, which runs at every start, do the same in plots that were set up with it. It leaves alone whatever the user has changed or confirmed.
- **Time zone** defaults to `Europe/London` until a location is set.
- **Deleting** marks a row with `deletedAt`. Deleting a bed also deletes its plantings, and undo brings both back. Events that pointed at them stay.
- **Undo history** lives in `editHistory` (`{ id, at, label, scope, undoneSeq, touched, before: Row[], after: Row[] }`, capped at 100 entries, not synced) and is written by `repo.transaction(label, fn, { scope })`. `repo.undo({ historyId })` takes back one step for a toast; `repo.undo({ scope })` and `repo.redo({ scope })` walk one screen's own steps, so undoing a layout edit never undoes a watering. For the things that stay (plot, beds, areas, trees, structures, plantings and the grow list), undo puts back the fields that the step changed and keeps what was done to the others since, so a bed can go back to where it was with the cover it got later. Lines in the logs go back whole. Undo refuses with `changed-since` when what the step changed has changed again, together with the fields that belong with it, such as the crop and its variety. A step that changes the outline of a bed holds all of its crops, also those that it leaves alone, so undo puts them back exactly, and a step that changes the ground of a crop holds its bed. A crop that the step did not change itself, but only trimmed or shifted along with its bed, does not hold the bed up when it has changed since: it is treated like one that was planted later, and trimmed if it has to be. What the step changed itself goes back whole or not at all. There is one exception: when a step added a bed with a crop in it and the crop has moved to another bed since, undo takes the bed away and leaves the crop where it is. A change that changes nothing leaves no step.
- **Export** is one JSON file of all synced tables except photos, including deleted rows, plus an optional separate zip of photos (`services/photos`, under Photos in Settings), so a phone never has to hold every photo in memory as text. Loading that zip puts each photo back under its own id. A photo is drawn anew at no more than 1600 px before it is kept, which leaves the place where it was taken behind.
- **Water model start.** A bed's bucket starts at field capacity if its first computed day falls between November and March, otherwise with 60% of its easy water gone (about 30% of all of it for bare soil). Gaps of up to 7 days in the weather are bridged with average drying and no rain. If more than 92 days have passed since the last computed day, the service backfills from the archive API; if that fails, the bed restarts from the rule above and its reason line says the estimate was reset and invites a soil check.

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
interface FrostDates { lastMedian: ISODate; lastSafe: ISODate; lastGrassSafe: ISODate; firstSafe: ISODate; firstMedian: ISODate;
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
  | { kind: 'observation'; milestone: MilestoneKey; date: ISODate; notYet?: boolean } | { kind: 'height'; cm: number; expectedCm: number; date: ISODate }
  | { kind: 'thermal-time'; pct: number } | { kind: 'drift'; days: number; plantingId: string }
  | { kind: 'harvest-rate'; lastDate: ISODate; trend: 'rising' | 'steady' | 'falling' }
  // forecasts (5.10)
  | { kind: 'counted-since'; event: StageKey | MilestoneKey; date: ISODate; days?: [number, number]; planned?: boolean }
  | { kind: 'weather-pace'; days: number } | { kind: 'own-record'; days: number; seasons: number; general?: boolean }
  | { kind: 'readiness'; answer: Observation['readiness']; date: ISODate } | { kind: 'vigour'; vigour: Observation['vigour']; date: ISODate }
  | { kind: 'rough-figures' } | { kind: 'ends-with'; what: HarvestEnd; date: ISODate }
  // why a crop is late
  | { kind: 'temperature'; diffC: number; days: number } | { kind: 'dry-bed'; days: number; since: ISODate } | { kind: 'shade'; sharePct: number }
  | { kind: 'transplant'; date: ISODate; heldDays?: number } | { kind: 'day-length' } | { kind: 'problem'; title: string; date: ISODate }
  // changes to the plan
  | { kind: 'follow-on'; cropId: string; date: ISODate } | { kind: 'hold-limit'; cropId: string; days: number }
  | { kind: 'latest-date'; cropId: string; date: ISODate; stage: 'sow' | 'plant' } | { kind: 'no-show'; sown: ISODate; days: [number, number] }
  | { kind: 'free-ground'; from: ISODate; to?: ISODate } | { kind: 'first-picking'; cropId: string; window: DateWindow }
  | { kind: 'sharing'; fact: SharingFact; cropId: string; date?: ISODate; cm?: number }   // about a planting with a hostId; cropId is the host's crop
  | { kind: 'seed-age'; cropId: string; ageYears?: number; keepsYears: [number, number]; general?: boolean }  // age at its next sowing; [short, typical]
  | { kind: 'seed-season'; cropId: string; unit: Exclude<SeedUnit, 'seeds' | 'g'>;
      plantBy?: ISODate; over?: boolean }                              // sets, tubers, cloves and plants: one season; no `over` without a year
  | { kind: 'seed-sow-by'; date: ISODate; when: 'past' | 'soon' | 'ahead' }                    // soon = before the next sowing
  | { kind: 'seed-test'; date: ISODate }                               // the user found it still fine
  | { kind: 'seed-stock'; unit: SeedUnit; left: 'full' | 'most' | 'some' | 'empty' | number }
  | { kind: 'seed-need'; unit: SeedUnit; sowings: number; count?: number; inBox: boolean }     // what the plan still sows
  // why the draft of a season puts a crop in a bed, or cannot (§5.8)
  | { kind: 'rotation-clear'; group: string; since: number }           // its family is not on record there, and the record goes back to `since`
  | { kind: 'no-history' } | { kind: 'follows'; cropId: string }       // nobody knows what grew there; that one does the ground good for it
  | { kind: 'family-together'; group: string } | { kind: 'spreads'; problemId: string; cropId: string }   // what stands beside it
  | { kind: 'sun'; hours: number; need: Crop['sun'] }                  // on a clear day in June, against what the crop needs
  | { kind: 'near-water'; structureId: string } | { kind: 'tall-crop'; effect: 'clear' | 'shades' | 'windy' }
  | { kind: 'taken'; cropId: string; until: ISODate | null }           // null = for years
  | { kind: 'no-room'; from: ISODate; until: ISODate }                 // in any bed, for as long as it needs it
  // why there is an alert (§5.7)
  | { kind: 'blight-weather'; from: ISODate; to: ISODate; minC: number; humidHours: number }   // each of those days had at least that
  | { kind: 'gusts'; kmh: number; date: ISODate } | { kind: 'hot'; tMaxC: number; date: ISODate }
  | { kind: 'pest-season'; problemId: string; window: DateWindow }     // when a pest is about that a cover keeps off
  | { kind: 'text'; text: string };                                    // escape hatch; prefer a structured kind
interface Task { key: string;                                          // stable; matches TaskState.taskKey
  kind: 'sow-indoors' | 'prick-out' | 'harden-off' | 'plant-out' | 'sow-direct' | 'harvest' | 'clear' | 'care'
      | 'water' | 'protect' | 'condition' | 'tree-care' | 'custom' | 'wait' | 'observe';
  title: string; window: { from: ISODate; to: ISODate }; bedId?: string; plantingId?: string; treeId?: string;
  reasons: Reason[]; action?: { stage: StageKey } | { amendment: Amendment['kind'] } | { water: true } | { observe: MilestoneKey }
    | { readiness: true } | { cover: Exclude<Cover, 'open'> } }          // the readiness test; and the bed counts as covered once it is done
interface Alert { key: string; kind: 'frost' | 'blight' | 'pest-window' | 'wind' | 'heat' | 'dry-spell';
  severity: 1 | 2 | 3; title: string; problemId?: string; affects: { plantingId: string }[];
  from: ISODate; to: ISODate; whatToDo: string; reasons: Reason[] }
interface Suggestion { key: string; cropId: string; methodId: string; bedId: string;
  window: { from: ISODate; to: ISODate }; score: number; reasons: Reason[]; cautions: Reason[] }
type HarvestEnd = Crop['harvest']['endsWith'][number];
interface HarvestForecast { plantingId?: string; treeId?: string;      // exactly one. Derived, never stored; Planting.plan stays the user's plan
  firstHarvest: DateWindow; likelyFirst: ISODate; lastHarvest: DateWindow;
  driftDays: number; status: 'on-track' | 'late' | 'early' | 'check';  // 'check': it should have shown by now, so ask
  confidence: 'low' | 'medium' | 'high'; nextMilestone?: { key: MilestoneKey; window: DateWindow }; basis: Reason[] }
interface PlanAdjustment { key: string;                                // derived; dismissed through TaskState with taskKey = key
  kind: 'hold-and-pot-on' | 'shift-follow-on' | 'interplant' | 'clear-early' | 'part-clear' | 'move-bed' | 'swap-crop'
      | 'green-manure' | 'bring-forward' | 'catch-crop' | 'delay-sowing' | 'resow';
  title: string; about: string; bedId: string;                         // about = the planting that runs late or early, failed, or is over
  alternativeTo?: string;                                              // the key of the proposal that this is another way out for
  changes: { plantingId: string; stage: StageKey; from: ISODate; to: ISODate }[];
  moves?: { plantingId: string; bedId: string; region?: Shape; hostId?: string }[];
  drops?: string[];                                                    // plantings that something else takes the place of
  create?: { cropId: string; methodId: string; bedId: string; region?: Shape; window?: DateWindow; like?: string }[];
  jobs?: { title: string; due: ISODate }[]; reasons: Reason[] }        // `like` = the planting to copy variety, layout and ground from
```

**A variety filed under the wrong crop** is listed in `src/data/crops/lib/refiled.ts`. Each time the app opens, and after a backup is restored, `refileVarieties` (`src/db/refile.ts`) moves plantings, grow list rows, seed packets and own varieties to the right crop, with their ids and all that was recorded, and works out the unset harvest dates of a plan again. Old backups and files of records are put right the same way. The two crops must have the same method ids.

A **file of records** (`src/features/records/`, `kind: 'records'`) is not a backup. It names beds instead of ids, replaces nothing, and is checked line by line in the app before it is saved. It adds crops, ledger lines, areas and structures, and can take an area or structure off the map that is not really there. A record that is on the plot already gets only what it lacks, so adding a file twice makes no doubles. What may be there already is left unticked. All of it is one undo step in the scope `records`. Such files are private: never commit one.

Typed settings keys (`settings` table, per device, not synced): `theme`, `pinnedTab`, `lengthUnit`, `windUnit`, `textures`, `calm`, `keepAwake`, `lastBackupAt`, `onboardingChecklist`, `syncCursor` and `demoMode`. `onboardingChecklist.welcome` is false only on a plot in which nobody has entered anything yet. The repository makes it true together with the first step that can be undone, or with a restored backup. Can size and hose rate live in `Plot.defaults`, so that they travel with a backup.

Ownership of overlapping jobs, so that nothing is built twice:

| Thing | One owner |
|---|---|
| Frost detection from the forecast (`frostOutlook`) | `domain/frost` (D2) |
| Which frost would harm what is out (`frostWatch`), and the banner for it | `domain/tasks` (U4). It is not an `Alert`, so D6 has none for frost. |
| `tasksForPlanting` and `statusOf` | `domain/schedule` (D4) |
| Merging, sorting and capping the jobs of a day (`plotTasks`, `agenda`, `shortList`) | `domain/tasks` (U4). The jobs themselves come from the modules below; only the user's own are made there. |
| Perennial and tree yearly care tasks | `domain/schedule` (D4), from `Crop.perennial.yearlyCare` |
| Butt level and `buttAdvice` | `domain/water` (D3). D7 only ranks crops and gaps. |
| Rain-gauge entry UI | bed sheet Water section (U3); D2 only stores and uses `RainReading` |
| Soil jobs (manure, lime, pH test, green manure, winter cover) | `domain/condition` (D5): `conditionTasks`. U4 groups and shows them. |
| Wording of `Reason`s and dates | `domain/reasons` (D5). Every screen calls it instead of writing its own sentence. |
| When a planting is ready, and when its bed is free | `domain/schedule` (D4), from the plan and what was logged. `domain/forecast` (D8) corrects the harvest dates with what was seen and with the weather. |
| Harvest jobs | `domain/schedule` (D4): each picking round, the last harvest, clearing the bed. `domain/tasks` moves the first picking to the date of the forecast. `domain/forecast` (D8) only asks: "Flowering yet?", the readiness test, "Finished?". |
| Whether there is seed, and how good it is | `domain/seeds` (U10). `domain/suggest` and the planting form ask it. |
| How well a crop suits a bed | `bedsFor` in `domain/grow-list` for one crop at one time, and `domain/suggest` (D7) for a whole season. Both ask `rotation`, `condition` and `influences`, and have no rules of their own for what those cover. |

### 4.8 Adding to `types.ts`

Everything that was planned is in the contract now, in the sections above. Whatever comes next lands in a small contract PR of its own. Anything stored needs the next numbered migration and its test. For a new field, or a new value in an old one, that can be an empty step (`src/db/migrations/index.ts` says why). Every new `Reason` kind gets its sentence in `domain/reasons` in the same PR (5.0a).

## 5. Domain modules

Each is a folder in `src/domain/` exposing pure functions. Signatures are indicative; the build thread refines them but keeps them pure. Parameter tables come from research 03 §2.5 and §3.2 and live in `src/data/tables/`.

### 5.0 `dates`
`src/domain/dates.ts` has the arithmetic on `YYYY-MM-DD` and `MM-DD` strings that every module needs (`addDays`, `daysBetween`, `dateInZone`, `inYearlyWindow` and so on). Use it instead of `Date`.

### 5.0a `reasons`
`describeReason(reason, names)` and `describeReasons(reasons, names)` turn structured reasons into plain sentences; `names` looks up what the user calls a crop, tree or problem, and `names.crops` gives many of a crop in the middle of a sentence (`cropNoun`: "leeks"). `describeReasons` puts facts that belong together in one sentence: rain against what was used up over the same days, and all the trees and hedges that drink from a bed. A new `Reason` kind must be worded here (the type check fails until it is). The same folder words dates: `formatDay` ("Thu 14 May"), `formatMonth` ("Nov '26"), `formatAbout` ("late Jul"), `formatRange`, `formatRelative` and `formatAgo` ("5 hours ago"), and the parts of a bed: `formatPart` ("a quarter of Bed 3"). `rotation/groups` has each rotation group's letter, its name, and `cropsOf(group)` for use inside a sentence.

### 5.1 `geometry`
Shape area, bounds, centroid, point-in-shape, shape intersection area (sampled grid is fine), distance from point to shape, rotate, camera maths (`screenToWorld`, `worldToScreen`, `applyPinch`), free-space finding inside a bed.

### 5.2 `frost`, `weather` and the weather service
- `services/weather` fetches one Open-Meteo forecast call (`past_days` up to 92, `forecast_days=16`, daily rain, ET0, min and max temperature, rain probability, gusts, weather code and sunshine; hourly temperature, humidity, cloud, wind, rain and 6 cm soil temperature) and stores `WeatherDay` rows. The first call asks for all 92 days. Later ones ask only as far back as days are missing or were last fetched within five days of the date, because recent days are still being revised, plus one day for the evening that the oldest night starts on. After a pause of more than 92 days, the archive fills in what is missing and replaces days that only ever held a forecast. Open-Meteo's hourly rain is the sum of the hour before its time stamp, so it is shifted by one hour to fit `rainByHourMm`. Its daily total adds up the same stamps and so runs from 23:00 to 23:00, which is why `rainMm` is the sum of the day's own hours instead (the daily total stands in when hours are missing). Times are asked for as Unix time, because its text times carry one offset for the whole reply and are an hour out on the far side of a clock change.
- It refetches at most every three hours while a screen shows the weather. Failures back off from one minute to an hour, or for as long as a 429 asks, and never touch the cache. A press on Refresh asks at once, and if that fails the next wait is no longer for it. When the connection or the user comes back, it tries again at once, except after a 429. The app shows how old the weather is. A provider interface allows another source later. Coordinates are rounded to two decimals before sending. On `raw.githack.com` nothing is cached, because the keys contain the rounded location (§7).
- Once per year (from 10 January, when the archive has the whole year) and on location change it fetches 30 years of daily minimum and maximum temperature, rain and ET0 from the archive API (`models=era5_seamless`), and stores per-year frost days and monthly normals in `ClimateStats`. Days are counted in a 365-day year, so leap years do not shift them.
- `useWeather()` gives `{ status, days, climate, updatedAt, age, problem, refresh }`, `useFrostDates(year)` the dates below, and `usePlotTime()` the plot's date and hour. `saveRainReadings(plotId, readings, { instead })` stores what the user read from the gauge, in place of what is there for those days and of the rows in `instead`.
- `frostDates(stats, settings, year)` returns the median and 90%-safe last frost, median first autumn frost, a grass-frost (2 °C) safe date, and `firstSafe`, before which nine autumns in ten have no ground frost (two weeks before the early end of the air frosts). **Crops count from `lastGrassSafe` and `firstSafe`**, because those are what growers' calendars mean by mid May and mid October. Air frost ends a week or two sooner and usually starts a month later. `settings.microclimate` is a user nudge: a frost pocket is 12 days later in spring and 2 °C colder, a sheltered or urban plot 6 days earlier and 1 °C warmer. The user may override the dates; their own last frost date replaces both safe dates, and their own first frost both dates of autumn. `frostRanges` gives the spread over the years for display, with the date of each year that had a frost. Settings shows the frosts still ahead: next spring's from July on, and this autumn's until New Year.
- `frostOutlook(days, today, { frost, hour })` gives short-range warnings for the coming week: air frost at 0 °C or below, ground frost at 2 °C or below unless it is windy, and possible ground frost up to 4 °C on a clear, still night. It reads each night from 18:00 to 09:00, so frost that is over does not raise a warning. `nightLow(day, frost)` is how cold the night that ends on that day gets on the plot, whether or not there is a frost. Whatever speaks of a night's low asks it, so that no two screens disagree.
- `rollingLastFrost(stats, days, today, { frost, hour })` narrows the estimate as spring progresses: the share of past years with a later air frost, "probably over" once the date is past the safe date with a frost-free week ahead, and "over" when no year on record had one so late. It never says so while a frost stands anywhere in the 16-day forecast. When the user has given their own last frost date, that date decides instead of the record. Ground frost can still catch tender plants until `lastGrassSafe`, so a screen that says "probably over" before that date should add it.
- `domain/weather` answers common questions about the days: `rainAhead` (rain still to come, which leaves out what fell earlier today), `rainBetween`, `lastUsefulRain`, `conditionsOf` (one word for the day), `soilTemperature` (five-day mean at 09:00 and the coldest morning ahead, for sowing gates) and `usualTemperature` (from the normals, for dates beyond the forecast).

### 5.3 `water`
The per-bed daily bucket from research 03 §2.2. `computeBedWater(input) → BedWater | null` works out one bed. Null means there is no recent weather (no location yet, or nothing newer than 14 days). `computePlotWater(timeline, input)` works out every bed and adds `advice`. Its timeline is from `buildTimeline`, and the water butts use the same one (§5.9).
- **Easy water first.** Roots draw freely on the first part of the water in reach (FAO-56's readily available water) and with growing difficulty on the rest. Drying out follows FAO-56, which moves the line between the two with the weather: a crop runs short sooner in a hot week. Rain and watering come in from the top, where most roots are, so they fill the easy part first and the subsoil after. A single bucket would have to refill the parched subsoil before a crop counted as watered, and would say "Water today" straight after a good soak. FAO's AquaCrop makes a like allowance (reference manual 7.3, §3.2.2): stress eases once the topsoil has filled up, about 10 mm on dry loam, though the subsoil has not.
- **One bucket per planting.** The bed as a whole has a bucket, and so does each planting on its own part of the bed, because lettuces beside parsnips run dry long before the parsnips do. The bed's `state` is that of its neediest planting; `plantings[]` holds them all. A planting needs as much of the ground it was given as its plants take up at their spacing (`density`): three courgettes in a bed for six want half of it watered. Where there is not enough for several plantings that stand on the same ground, they share it by that, so litres are never counted twice. (FAO-56 chapter 10 weights crops that share ground by their cover and height, but that is for one figure for the whole field. As a split it would leave seedlings among grown plants with hardly any ground, and so hardly any litres.) Buckets keep the *share* of water gone, so nothing jumps when roots deepen or one crop follows another.
- **Only what was logged is in the ground.** A planting counts from its actual sowing or planting-out date to its clearing (or last harvest). A plan nobody has carried out asks for no water. A planting with neither plan nor dates was there before the app and counts as growing.
- In: rain (the user's gauge beats the API), watering events (1 litre on 1 m² is 1 mm, less 10% spilt from a can, 20% from a hose, 5% from drip), no rain for beds under a rain-blocking cover (§4.6) or a tunnel, greenhouse or frame drawn over them. Showers under 2 mm do not count for the roots. Watering goes on the ground that plants use (`wetted`). While they are small that is a ring 30 cm across round each plant or a strip 20 cm wide along the row, whichever is less (estimates of our own), but at least 0.35 of their ground (FAO-56, table 20, has a drip line wet 0.3 to 0.4 of it). It grows to all of it with their roots. Rows as close as those of radishes, and what was scattered, are watered all over from the start. It goes to the thirsty plants first: those that are at least half-way to needing it (0.5 on the scale below), have less than a day's drink left, or are in their first fortnight. Where it is not enough for all of them, it goes turn by turn, as set out below. What is over goes to the others, and then to the subsoil and to plants that are best left dry. All of it wets the top layer, so watering an empty bed gets the ground ready for sowing just as rain does. Ten cans logged one by one on a day come to the same as ten logged at once.
- Out: reference evapotranspiration × crop coefficient by stage × stress factor × mulch factor, plus what trees and hedges take from within reach of the crop's own roots (§5.4). So parsnips under an apple tree lose more to it than lettuces do.
- **`dryness`** is the one scale for charts and tone: 0 = plenty, 1 = the easy water has gone, 2 = nothing left. Past 1 it is the share of its daily drink that a crop goes without. A sprinkle on parched ground barely moves it: until the easy part holds a day's drink, `dryness` still shows how dry the rest is. For a crop that can do without, 1 comes later: when 0.7 of the rest has gone as well (`spare`), which takes onions and leeks two weeks without rain in an ordinary July, and rhubarb a month. It gets there over the four weeks after it has settled in (`patience`), and not while it waits for water, so that nothing that is due turns Fine without a drop. Wet is below 0.25, Water today from 1. Water soon is due by tomorrow, or past 0.7 and due within five days. For a crop that can do without, it is only the day before. `stateOn(water, date)` gives the state on another day, from whatever grew there then, for the date scrubber.
- **What comes first when water is short.** `plantings[].priority` ranks each planting on the day, by `data/tables/dry-spells.ts`, which follows what the RHS says about watering and about each crop. `first`: a dry spell now costs the crop or part of it, because it is new here, or for what the table says is at stake, such as lettuces that would run to seed, courgettes all summer, peas in flower and maincrop potatoes making tubers. `last`: crops that can do without for a good while, such as onions, leeks, rhubarb, asparagus and fruit trees. The table names them one by one, because a low `water.need` can also mean roots that split or leaves that want water at every stage. Until they have settled in they are like the rest: for as long as the first stage of their growth, two years for bushes and asparagus, and three for trees. Squash and currants are only `last` outside the time in which they flower and swell their fruit. `next` is everything between. A crop of the user's own that needs a lot of water is `first`, and none of those is ever `last`.
  - `season.ts` tells when such a time comes and goes. It goes by the planting's own dates and the crop's milestones, from the earliest day to be expected to the latest, and is over at the last picking at any rate. What somebody saw (first flowers, tops dying back) counts for more than what was to be expected, and a "Not yet" puts it back by up to a week. A planting of which nobody knows when it went in is taken to be like those that went in at the usual time, and its season to be over by the middle of the days on which theirs can end.
  - What was picked says how far on a crop is, but never that it is finished: only "the last of it" does. The first picking tells when the last one is likely, though not before the earliest day on which that is to be expected, so a few potatoes lifted early change nothing for the rest. It goes on for a week after each picking, or until the next one is due, as in the forecast (§5.10). Between then and the last day on which there could be some left, the crop is no longer `first`, but it is not `last` yet either.
  - `turn` adds how long a planting can last: what is good for more than another day goes a turn later, so tomatoes in flower that are fine until the weekend wait for the carrots that are dry today. The same turns share out what is poured. A soak that was begun earlier that day keeps its turn, so the next can goes on where the last one stopped. What it still lacks is asked for along with the next crop in line, because its plants can wait for that by now. When three quarters of it are done and nothing else in the bed asks, nobody goes back for the rest, and the advice is `none`. `served` says of a planting that could not wait how much of its soak it has had: `all`, or near enough, or `part`. `isUrgentServed` says it of all of them.
  - `planRound(beds, defaults, most)` turns that into a round for so many cans, or minutes with a hose: one stop for each bed, in the order to do them, the last with what is left, then the beds that are next in line, and how much it takes to do what cannot wait (`urgentUnits`). Within a turn, new plants come first, then what is dry, then the smallest patch of ground.
- **Some plants are best left dry**: seed potatoes for three weeks after planting, while they live on their own reserves, and bulbs that are ripening. A crop file says when that starts with a care job named exactly "Stop watering", and the engine asks `schedule` for that job's date (`careDay`). It does not count the harvest log, so lifting a few early does not stop the rest from being watered. (`actual.firstHarvest` does count: whoever writes it for bulbs says that they are ripe.) `plantings[].leaveDry` says why (`sprouting` or `ripening`). These plants are only ever Wet or Fine and are given no litres, but `daysUntilWater` counts the days until the potatoes will want some. A bed where nothing wants water, because it is empty or for this reason, has `planted: false`.
- **Rain counts once it has fallen, or for the days ahead once it is at least 70% likely.** Less likely rain is in `series[].forecast` for display and in the advice, but not in the soil. "Now" is the end of today if no more rain falls, so a bed that will run short this afternoon says so in the morning, and a parched bed with a wet evening ahead says "Water today" with `hold-off` as the advice. Pass the `hour` at the plot: `rainByHourMm` then tells what has fallen today from what is to come. Hours since the last update are still only a forecast.
- A `SoilCheck` resets the state: "wet" to full, "moist" to half of the easy water, "dry" to at least just past the easy water, which is when most crops need some. Checks, waterings and rain count in the order they happened, by the hour each was logged. That lets a check in the evening overrule rain that missed the plot, and still counts the rain that falls after a check in the morning. Without hourly rain for a past day, rain is taken to have come after a "dry" check and before any other.
- New sowings and transplants also have a surface bucket for their first fortnight (5 cm for seed, 10 cm for young plants). Slow seed has it until the last of it should be up, or somebody has seen it up. Tubers, sets, crowns and bare roots do not.
- A good soak is enough to fill the soil, up to 25 mm (25 litres on each square metre, a long job with cans). That always takes a bed out of "Water today". `needLitres` is one for the plants that are due and for any others that are thirsty in the sense above, and `plantings[].needLitres` says how much of it goes where. `soakLitres` is one for everything in the bed. `usualSoak` (20 mm) stands in when there is no weather to work it out from. `resolveWatering(choice, water, plot.defaults)` turns a tap into the litres to store: a soak is rounded up to whole litres so that it is enough, and a light watering is 5 mm for the same plants and never more than the soak. `cansFor` turns litres into cans. It counts whole litres, as they are stored, so that a need comes to as many cans before it is met as after.
- `wateringAdvice(bedWater)` returns `water`, `hold-off`, `maybe-rain` or `none`, with the rain it rests on (`{ mm, from, to, probPct }`, where the chance is that of the least likely day). It waits for rain until the end of the day after tomorrow, but only as long as the plants are not too dry (1.2) on the eve of it, after any rain that is likely by then; rain later today is soon enough for any grown crop. Young plants and covered beds never hold off. `cannotWait` says why rain on its way is no reason to wait.
- `reasons[]` are structured facts (`{ kind: 'rain', mm, days }`, `{ kind: 'tree', treeId, sharePct }`) over the time since there was last plenty, at least a week and at most a fortnight. For a bed that was short of water already by then they go back to when it was last half-way there, because in between it could only use what fell. `sharePct` is the tree's part of all the water that went. `critical-stage` says why the neediest planting comes first, if it does (`priority.because`), and only on a bed that asks for water.
- `RainReading.mm` is what fell on that date up to when the reading was saved. A gauge knows how much fell, and the weather service when. So from the hour of one reading to the hour of the next, the service's rain is scaled to what was in the gauge, and rain that fell after a reading counts once, on the day it fell. After the last reading the service has the word (`gauge.ts`). One case comes out too dry: a gauge that is emptied again later on the day of a reading, or on the day after it, with nobody writing that down. Its rows look the same as those of a gauge emptied at the reading, so rain that was thrown away counts as if it were in the next reading. Telling them apart needs the day and the hour of emptying on `RainReading`, for the next change to the contract. When a gauge was emptied after several days, the entry form stores one row per day, shared out by `spreadGaugeTotal`. All rows of a reading are new ones, so `createdAt` tells when it was made and which rows belong together, also after an undo. There is one reading a day: opening it again the same day shows it and puts it right as a whole.
- Screens never work water out for themselves. `usePlotWater()` and `useBedWater(bedId)` from `@/services/water` follow the records, the weather and the clock, and work everything out once for the map, Today and the bed sheet. `readBedWater(bedId)` and `readPlotWater()` give the same answer once, for an action that has nothing to draw, and `readPoured(date)` what was poured that day. `logWatering` there writes down that beds were watered, each with an amount of its own where a round only went part of the way. `changeWatering` says again how much it was, `correctWatering` where it came from or on which day, for one bed or for a round of them, and `removeWatering` takes one away. A soak is measured by what each bed asked for before that watering. Waterings are changed through these alone, because they keep the levels of the water butts right as well (§5.9).
- They do not word it for themselves either. `amountWords` ("about 40 litres, or 4 cans"), `stateDetail` (what stands beside the state's stamp, which says "Dry" where `canWaitForRain`), `adviceWords` ("Hold off: about 9 mm of rain is expected tomorrow"), `whyWords` (the reasons), `leaveDryWords`, `wateringWords` (a logged watering), `dayWords` (a day of `series`), `priorityWords` ("quick to run to seed when dry"), `forWhom` ("Courgettes, newly planted. Then beetroot and chard."), `growingWords` (a crop in a bed of several), `whereWords` ("Water close to the plants, not all over the bed.") and `roundWhereWords`, which names the beds of a round that it is for, `patientWords` ("Rhubarb can do without for a good while."), `roundWords` (what a round comes to) and `roundAdviceWords` (what the rain ahead means for it) are in `domain/water` as well. The chart of `series` is `WaterChart` in the kit.
- `src/domain/water/fixtures/summer.txt` shows the starter plot through a recorded summer. Read it when changing the model.

### 5.4 Influences (trees, hedges, structures)
`influencesOnBed(bed, { plot, trees, areas, structures }) → { roots[], rainShadowFrac, roof, shadeByMonth }` depends only on the layout, so keep it and recompute when the layout changes. `influenceOn(influences, date)` gives one day's `{ uptakePerEt0, rainLostFrac, shadeFrac, bySource }`.
- Root-disc model of research 03 §3.2: root radius = factor × canopy radius, full uptake under the canopy with linear decay to the root edge, leaf season only for deciduous trees. The same formula serves hedges, with a strip in place of the ring that reaches twice the hedge's height.
- `uptakePerEt0` is the water taken from every depth. `rootsAbove(depthCm)` is the share of it that comes from above a depth: 65% from the top 30 cm and 82% from the top 50. The water engine asks for each crop's own rooting depth.
- Leaves keep rain off the ground under a tree. A hedge keeps some off beside it too, less and less out to its own height, also in winter when it is bare.
- Rain shadow applies within half a metre of the north-east (lee) side of fences, sheds, greenhouses and tunnels.
- Shade is worked out from height, distance and bearing through the 15th of each month, weighted by how high the sun is, and cuts evapotranspiration by up to 40%. Low sun shines in below the crown of a tree, which starts at 75 cm, the clear stem of a bush tree, or lower on a tree of less than 3 m.
- `sunOnBed(bed, around, month)` is what people are told: `{ hours, openHours, shades }`, the hours of direct sun on a clear day in the middle of the month, as an average over points no more than 60 cm apart, what they would be with nothing round the bed, and what each thing keeps off by itself with the part of the day in which it does most of that. Sun lower than 10° is not counted, which is our assumption about what stands beyond the plot. Each thing in the way has two shares: `opacity` is the light that it stops, for the water engine, and `sunTaken` the direct sun, for people. Leaves let a quarter of the light through, but that is dappled at best and gardeners call it shade, so they take all of the sun. Glass, film and nets take none of it, and bare branches the same three tenths as of the light. While the leaves come and go it is in between. `sunLevel(hours)` puts it in the words of the RHS: full sun from 6 hours, part shade from 3. `sunThroughYear` is all twelve months, and `sun-words.ts` has the sentences.
- `shadowsAt(around, date, clockHour)` is where the shadows of the same things fall, as outlines to draw, or null while the sun is down. `sunlitShare(bed, around, date, clockHour)` is how much of a bed they leave in the sun. Both take the time of the clock: `solarHour` allows for summer time, the longitude and the time of the year.
- `rootZones({ trees, areas })` is the geometry to draw as influence zones. `bedsDrawnOnBy(id, beds, around)` lists the beds a tree affects and by how much.
- `northBearingDeg` turns north clockwise from straight up.

### 5.5 `schedule` and `spacing`
A *choice* is `{ crop, variety?, method }`, and a `Plan` is `Planting['plan']`: each stage's window, which is the range of days on which to do that stage, or to start it. `today` and the frost dates always come in as arguments. For a covered bed, pass `frostUnderCover(frost, cover)`, which moves the frost dates by 7 days for fleece, 14 for a cloche or cold frame and 28 for a tunnel or greenhouse.

**Making a plan**
- `resolveMethod(choice, frost, year)` is the full calendar for one way of growing a crop, with every window at its widest (for the crop library and the calendar view). `nextPlan(choice, frost, from)` is the plan for a new planting: it takes the next chance on or after `from`, and a fortnight's slot when the window lasts longer than a month. `nextStart({ crop, variety }, frost, today)` gives the best way to start a crop from now on, the days on which that is worth doing, the end of the best time for it and whether they have begun. `startWords` puts it in words: "Sow indoors from mid Feb", then "Sow indoors now, until late Mar" as long as the best time lasts, as on a packet, and "Sow indoors now, by Fri 23 Apr at the latest" after that.
- **When the owner says when.** They name a day or a month: `monthAhead(month, today)` is the next one of that name, or the one that has begun. `daysFor(window, today)` makes the days for a plan out of it, which are the rest of a month that has begun, or a week from a single day, because nobody sows to the day. `methodFor(choice, days, frost)` is the way of growing whose usual time that is: sweetcorn in April is sown indoors, and in June outdoors. The way that the library puts first stays the usual one while at least two weeks of the month are right for it, so leeks in March start in a seedbed, although the whole month would do for sowing them indoors. `usualMonths(choice, frost, today)` are the months that a packet would print for starting it, to mark in a choice of months. `offSeason(choice, days, frost)` says when that is well outside the season, and when the next good time is, in the way of growing that was chosen or in whichever comes first. It also says when a way of growing is not for the variety. `wantedWords` says it back in as few words as they used: "Sow indoors in April".
- **When the variety decides** (`Variety.methods`, §4.5). `suitOf({ crop, variety }, method)` is `best`, `second-best` or `unsuited`. While no variety is chosen, or it does not say, a method is `best` too, unless it is `for-few`: a way of sowing that at most half of the varieties sold as seed are for, such as peas in autumn or onions in late summer. A test lists those. Sets, cloves and plants are in the shops when they are to go in, so they never count as for the few. What the app chooses itself goes by the best ways alone: `usualMethod` and `nextStart` take Aquadulce Claudia to November on any day of the year, and broad beans without a variety to spring. For a time that somebody asks for, `methodFor` takes a best way that is in season then, or else a second-best one, and one that does not suit the variety, or is for the few, only when nothing else is in season. `outlookFor` takes those that are second best or for the few as well (`otherWays`) when the best ones would miss the season that a crop is wanted for: Aquadulce Claudia for 2027 is sown in spring once the autumn before has gone. `usualMonths` has the months of the best ways, and without a variety those of all. `bestTimes` puts it in words ("Best sown in November." and "You can also sow it from February to March."), `whichVariety` names up to three to look for in a way of growing that suits at most half of them, and `varietyHint` picks one or the other to stand beside the choice of a variety.
- A tender crop never goes out before `lastGrassSafe`, nor a half-hardy one before `lastSafe`. Hardening off is counted back from planting out: the method's `hardenOffDays`, or else 7, 10 or 14 days by hardiness.
- **Too short a season.** In a cold place the last viable sowing can fall before the window opens. The window is then the first week in which the crop could be tried, and `isSeasonTooShort(choice, frost, year)` says so, for the UI to warn about.
- **Days to harvest** follow the rule in §4.5. Days counted from sowing suppose that a plant moves to its bed at the usual age. Any longer that it waits in its pot counts for half, and it always needs a fortnight in the ground.
- **A harvest season** belongs to the season in which the crop was started, not to the day. A crop started late is picked late in the same season, once it has had about 60 days, and only skips to the next year when hardly any of the season is left. Everything perennial that is planted in one season comes into crop together.
- **Frost** ends a tender crop. One planted too late to give anything keeps a harvest window on the day of the first frost, `cropsBeforeFrost` is false for it, and its harvest job says so.
- `successionPlan(choice, frost, { firstSow, count, intervalDays })` repeats a sowing and stops at the last viable date. The first date is the user's own and always stands. When it is before the season, the rest wait for the season to open.
- `planForGap(choice, frost, { from, soonest, to }, today)` fits a crop into ground that comes free. It counts back to a sowing that has plants ready on the day. If sowing closes before that, the plants wait in their pots: for the method's `holdDaysMax`, or else a fortnight or half as long again as they took to raise, whichever is more. Nothing goes in after `lastPlantDate` or `lastPlantWeeks`, and sowing stops in time to make that. When the crop would miss its season or leave the ground bare for more than four weeks, it plans for `soonest` instead, and `clearBy` is the day by which the crop before has to make way. It gives the `plan` and `pinned` to store, how many days the ground lies idle and how many the crop overruns.

**What to expect now.** Only `plan`, `pinned` and `actual` are stored. Everything below is worked out from them, so undoing or correcting a log puts every later date right again.
- `expectationOf(planting, ctx)` gives each stage's state (`done`, `skipped`, `next`, `later`), when it is `due` (the plan, moved by what happened before it) and when it is `expected` (never in the past for a start still to do), and `driftDays`, the days by which late starts put the first harvest back. Each start is compared with the nearest day that was planned for it, so there is no drift while its window is still open, and none that does not move a harvest the user chose. `reflow` returns just the expected windows.
- `asPlanned(planting, ctx)` gives the dates as long as nothing is late, by the frost dates and crop data of today. Measure lateness against these and not against `plan`, which also keeps dates that do not hold at the moment.
- **Planting out follows the age of the plants.** Once a sowing is logged, they are due out on the planned day or when they reach the usual age, whichever is later. A late sowing that would have waited for the frost anyway costs nothing. An early one does not bring planting out forward, because the plan may be waiting for the frost to pass or for the bed to come free. Starting to harden off late puts planting out back, so that plants still get their full time, also when the user wanted them out sooner. Only a day that the user chooses once it has begun cuts it short (`hardenDays`).
- **Whose date is it?** The first stage is the plan itself. Every other stage is where the engine puts it, given that start and the frost dates and crop data of today, and narrows as dates become known. The exceptions are *pinned*: a date that the user set, and planting out in a plan from `planForGap`, which goes by the ground and not by the plants. `Planting.pinned` lists them as `{ stage, sooner, hardenDays?, start? }`, in the order in which they were set. Pricking out and hardening off have no date of their own (`isMovable`), because they follow the sowing and planting out.
- **A pinned date is never overwritten.** `plan` keeps it as it was set, whatever is moved or logged after that. So a slip and its correction change nothing, and moving a sowing by a week four times comes to the same as moving it by four weeks, or doing it on that day. What the date comes to is worked out each time, so read dates from `expectationOf` and not from `plan`:
  - Planting out and the first harvest stay where the user put them until the plants cannot be ready by then. Then they go back to the first day on which they can. If the user chose a day sooner than that to begin with, they keep that lead (`sooner`, in days, measured by what had been logged when they chose it). A sowing late in its own window counts too: what is sown on the last day planned is ready that much later than what is sown on the first.
  - The last harvest and the clearing stay put, and what comes before them is over by then. That goes for a clearing before the crop is ready as well, because people do clear a bed early, so a screen should say so when such a day is chosen.
  - When two pinned dates cannot both be, the one set last wins. Moving the harvest past the day for clearing takes that along, to the last day on which the harvest may begin, and moving it right over lets it go. A crop that was growing before the app was used has no start to work another day out from, so there the clearing always comes along.
  - One that cannot be gives way to the engine's, and counts again when the reason is gone: a last harvest before the first is expected, a clearing before the crop is in the ground or before a harvest that was logged, and any date that was set for a start (`start`) more than half a year from the one now planned. A first harvest is never before the crop is in the ground, whatever lead it has.
  - `pinned` on a stage in the result says that it goes by a pinned date.
- **Already growing.** A planting with no sowing or planting stage in `plan` or `actual` was in the ground before it was added. Its status is `planted-out` and it has no start jobs. It may still have a planned harvest and clearing. One with only an `actual` start has the rest worked out from that date.
- **Lapsed.** A start that nobody logged, more than three weeks after its window and past the last viable date, gives no more jobs.
- **Assumed planted.** Plants that were sown, and are 45 days past the date for planting out, are taken to be in their bed, unless the planting has failed.
- Logging a harvest does not write `actual.firstHarvest`. Pass a planting through `withHarvests(planting, harvests)` first.
- `phasesOf(planting, ctx, during)` gives the same as stretches of time, for a bar along the year: `raised` (in pots or a seedbed), `inBed`, and `picked`, which has the season of every year in `during` for a perennial.
- `statusWords(joined, today, forecast)` in `src/domain/forecast/progress.ts` is the one sentence on how a planting is doing. The sheet of a bed, the page of a planting and the timeline all use it with the forecast of `src/services/forecast`, so that they never differ.
- `expectationOf` keeps its last answer for each planting object, so a map or a timeline can ask as often as it likes. That is safe because plantings are never changed in place: make a new object instead. It goes by the crop, variety, frost dates and day of the question, and compares the objects themselves, so call `frostUnderCover` once for a bed and not for every question.
- `groundPeriod` says when a planting takes up room in its bed: `from`, `until` (the middle of the clearing window: when it will probably be gone) and `soonest` (when it could be gone if the space were wanted: a week after it is ready for a crop that can all be lifted, or 60% of the way through picking for one that cannot). Both are null for a perennial, unless its plan says when it is to be cleared. The whole result is null for a crop that never got there. `growthOn(planting, date, ctx)` is how big it is on any day, for drawing.
- `editWindow(planting, stage, when, ctx) → { plan, pinned }` is what to store when the user moves a date. The stage is then due just as they asked, unless it cannot be. It pins that date, leaves the other pinned ones as they are, and fills in the rest afresh. For a perennial that was added as growing already it stores the chosen dates only, because nobody planned to plant it. If the day on which it went in is then taken back, it has simply always been there.
- `resetWindow(planting, stage, ctx) → { plan, pinned }` lets a stage follow the engine again. A clearing that only the user could want, such as a perennial's, goes. The first stage has nothing to follow, so its date stays.
- `logStage` gives the `actual` to store when they log a stage. A crop that was started in another way than planned keeps only its pinned harvest and clearing, and the rest is worked out from that start.
- `tasksForPlanting(planting, ctx) → Task[]` and `tasksForTree(tree, crop, today)`. With `ctx.weather`, sowing outside waits for the soil: `soilTemperature` must be up to what the crop needs, with no morning ahead more than 1 °C colder. Soil under glass or plastic is not judged by the open ground. Planting out waits as well while `frostOutlook` shows a night that would harm the crop: any frost risk for a tender one, air frost for a half-hardy one, and 2 °C colder than that under a cover. Pass the plot's `frostSettings` and the `hour`. A job that has to wait has the kind `wait` and says why. Task keys stay the same from day to day, except that each picking round and each year has its own.
- **Picking** comes round every `harvest.pickEveryDays`, or else at a rhythm that suits the style. When the season of a lifted crop is over, a job asks for the last harvest, because that is what frees the ground. Garlic, onions and other crops lifted all together for storing get that job as soon as the first are up. Other crops have one for clearing the bed.
- **Words.** Every screen names a step or a number of plants in the same words: `stageWords(stage, crop, method) → { todo, done }` ("Plant out", "Planted out"), `harvestWords(crop) → { verb, doing, done }` ("Lift", "lifting", "lifted"), `cropNoun(crop)` ("leeks") and `cropCount(crop, n)` ("80 leeks", but "6 tomato plants").
- **Perennials** get their `yearlyCare` once they are in the ground, whether or not planting was logged, from the first window that opens after they were planted, so new strawberries are not told to cut off last year's leaves. A job for new plants only, such as cutting raspberry canes down after planting, belongs in `care`, where it counts from planting: it comes once, and never for plants that were there already, which would lose a crop by it. What protects them belongs in `yearlyCare` too, with its dates: `protection` makes jobs only for crops planted each year. `seasonAhead(expectation, ctx)` is when one is picked next, or now while that season is open. Do not read that from the first harvest, which can be years ago. A planned clearing ends the season and the yearly jobs, and `seasonAhead` is null when no season is left before it. `treeSeason(tree, crop, today, { ended })` is the same for a tree on the map, which has no planting.

**Spacing**
- `fitPlants(region, spacing, layout, options) → { positions[], count, capacity, rows, … }` gives true plant positions for drawing and counts, with half a spacing left at the edges. In a block, alternate rows are staggered when more plants fit that way. A strip too narrow for a full row still takes one down its middle, and a tapered or L-shaped bed never holds fewer plants than the largest rectangle inside it. `spacingOf(crop, planting)` applies the user's own spacing, and has the plants stand as their support does. Two rows of canes or the two sides of an arch lean on each other, with 1.5 m to the next two (`pathCm`), and round a wigwam they stand in a ring (`pattern: 'rings'`, with the middle, the width and the canes of each in `rings`). So a screen that sets out a planting never reads `crop.spacing` itself.
- `supportsFor(crop)` is what there is to choose from to hold a crop up, the usual one first. `supportPieces(support, fit)` says where its canes, posts or nets stand, and `drawSupport` in `src/art/supports` draws each piece, for the map layer `plant-supports` of plantings. `supportNeeds(support, fit, crop)` says what to have ready: "18 canes of 2.4 m, tied together at the top, for 2 wigwams." The job of putting it up comes a week before the crop goes in, or with the plant for canes and cages, and four weeks after it for pea sticks and for stakes and string, unless the crop's own file has a day for it (`putsUpSupport`). Taking it down is part of the job of clearing the ground.
- `regionForCount(free, spacing, layout, count)` is the smallest strip of a free area that holds a number of plants, and never narrower than one plant or row needs.
- `bedOccupancy(bed, occupants, date)` gives the taken and free ground on a day, `freeDuring` the ground free for a whole period, `occupancyTimeline` how it changes, and `clashes` the plantings that overlap in both ground and time. An occupant is a region with the days from `groundPeriod`. Give it the planting's `hostId`, so that crops that grow among each other are not said to clash.

**Sharing ground** (`domain/sharing`) is about crops that grow among each other, linked by `hostId` (§4.6).
- `wayToShare(host, guest, layout)` tells how a crop uses the ground of its host, by how the two grow. Tall beans `climb` sweetcorn and sunflowers. What sprawls, such as squash, `covers` the ground below a host of 1.5 m or more. Broadcast seed goes `under` everything. All else goes in rows `between` those of the host.
- `fitMix(members) → Map<planting id, Fit>` sets all of them out together. Use it instead of `fitPlants` wherever more than one stands on the same ground, for drawing and for counts. The host stands as if it were alone. The others go round it in the order in which they go in, and on the same day in that of their `createdAt`, each keeping off those that are there at the same time, so one that joins later moves nothing. Climbers come last, one beside each plant that they climb (`pattern: 'beside'`). What sprawls gets a square metre each, spread over the gaps (`pattern: 'gaps'`), as the RHS advises for squash below sweetcorn, unless the planting has a spacing of its own. Squash and pumpkins together get no more than one of them would. What is out within two weeks makes way for the next, and for what sprawls also what could be out by then (`soonest`), because a squash goes in where the first lettuces came out. Where there is no room the result is `tight`, with one plant. `count` is the planting's own `plantCount` where it has one, however many places there are.
  - Pass every planting of the mix, also the ones that were cleared, or the rest move when the host goes. One that goes in after that is set out as if the host had never been there. When the record of the host is gone, the others go by the rows of the first of them that stands in rows, and otherwise each stands as if it were alone.
- `companyOf(guest, host) → { way, ready, from, reasons }` says from when a host can take a crop, and what the two do for each other, warnings first (`isWarning(reason)`).
  - `ready` is the day on which the host is far enough on. For beans and squash among sweetcorn that is when it is about 30 cm tall, 40% of the way to its harvest (RHS). Other tall hosts get three weeks before something sprawls below them, unless they were planted with leaves on. Broadcast seed waits for two weeks after a host was planted with leaves on, and for five after it was sown or planted as sets or tubers.
  - `from` is the day on which the wait ends. That is `ready`, but at least a week before the crop itself can wait no longer (`canWaitUntil` in `schedule`: its last day for sowing, or three weeks after plants in pots were due out). It is null when the host comes too late to wait for. A crop that goes in before `ready` because it can wait no longer `swamps` the host.
  - Between the rows, a crop is `in-time` when its last picking begins before the host needs the light or the room, or at most two weeks after that. A host of 1.2 m or more takes the light from 60% of the way to its harvest on. A lower one takes the room when its leaves nearly close over the rows: that goes by the stage lengths of the crop file, counted in days of 15 °C with the mean temperatures of England (`src/data/tables/warmth.ts`), because a day in April does a third of what a warm one does. Tall perennials shade from June to October, and low ones fill their ground from the first spring after they were planted. A later crop is `shaded`, or `cooler` if it likes part shade, or `crowded` where less than a fifth of the way between the rows stays open. What sprawls below a tall crop is `shaded` too. Nothing is said when the host is out by then, or at most two weeks later.
- `guestsFor(cropId)` and `hostsFor(cropId)` list the pairs that are known to do well together, from `src/data/tables/sharing.ts`, each with its source, and with `why` where what one does for the other does not follow from how they grow, such as marigolds that keep aphids off tomatoes. `noteFor(cropId, guestIds)` is what to know before any of these goes in among a crop. Those that share a `season` are never called shaded or crowded. The `quick` ones are, when they come too late to be out in time.
- `hostOf(guest, all)` finds the one that a crop grows among: whichever it climbs, or else its host. It is nobody once that one failed, was cleared or was never started, when the two are not there at the same time, or when they stand on ground of their own. `companyOf` takes that one.
- `isThereWith(a, b)` tells whether two crops are in the ground together at all. One that could only go in after a host has gone, or in its last two weeks (`MAKES_WAY_DAYS`), is not planned among it but gets ground of its own.
- *One more among them* (`join`). `amongOf(host, all)` is the main crop, followed by what grows among it already. `methodAmong(among, joining)` and `whenAmong(among, joining, method)` say how and when another crop goes in there: with the main crop, or once that can take it, or as late as it can when it would be too late by then. `joined(among, joining, methodId, dates)` is that crop as a planting that nobody has stored yet. For any planting, stored or not, `fitOf(planting, bed, all)` gives its places round those that share its ground, and `companyFor(planting, all)` what there is to say about it: `companyOf` its host, and that it is `crowded` by what creeps over the ground there. `upsetBy(newcomer, among, bed)` names those that do less well once it comes, because it creeps over them or takes their places. `gainWords` has the sentence for what speaks for it.
- `tasksForPlanting` gets the result of `companyOf` as `ctx.company`, which `placePlantings` in `domain/tasks` fills in for every planting. A start then waits until `from`, also when there is no weather to go by, and a crop that climbs another gets no job to put up canes.

### 5.6 `rotation` and `condition`
Both are pure and read raw rows. `crops` is a lookup by id, and a `RotationContext` is `{ plantings, crops, today, frost, beds, harvests, amendments?, problemLogs?, problems? }`. "Avoid" means do not suggest it, "caution" means allow it and say why. In the rotation, only a disease in the soil is an "avoid". The app warns but never blocks.

**Rotation**
- Rotation counts by **growing season**: the year whose March to October a crop mostly used. That is `Planting.seasonYear`, the harvest year, for nearly everything, garlic included. Broccoli planted in June and picked next April counts for the year it was planted, so that potatoes can follow it and brassicas can return three years after it, as in the RHS plans. `growingSeason({ from, to }, seasonYear)` works it out from the dates, where they are known.
- `bedHistory(bedId, ctx, throughYear)` lists the seasons with their crops and groups, newest first. A perennial counts in every season it stands. A crop that failed as seed, or in a seedbed elsewhere, does not count, and neither does a plan that nobody carried out in time. That is why the context has `today`, with the frost dates and the covers that say how long there was time, and the harvests, because what was picked did grow. `hasLapsed(planting, crop, ctx)` is that rule by itself, the same as `lapsed` in 5.5. A green manure, from the ledger or a planting, counts under its family, so mustard is a brassica, and from the year it was sown, so that it always comes before the crop it makes way for. One with no end, logged or planned, counts in that year only, because it is taken as gone within twelve months.
- A crop from before the app, added in the bed's sheet, is a planting with nothing but its `seasonYear` and an `actual.clear` at the end of that season (`seasonEnd`). `isOnlyAYear` tells it from one that was cleared on a day the user logged, so that no screen gives a date that nobody knows.
- `rotationCheck({ crop, variety?, year, from?, to?, region? }, history, diseases) → { level, reasons, lastYear, hasCompany, season, note?, repeat }` for a crop someone is about to choose, and `checkPlanting(planting, ctx)` for one that exists. Pass `season` on as `names.year` when wording the reasons. `hasCompany` is true when others of the family are in the bed that season, so nobody may say that there are none on record. Default gaps:

| Group | Ideally returns after | Sooner, as a main crop | Sooner, as less than that | Counts in a plan for |
|---|---|---|---|---|
| Brassica, allium, potato family, carrot family | 3 years (2024, then 2027) | caution | `note` | 1 the next year, ½ the year after |
| Legume, beet family | 2 years | caution | `note` | ½ the next year |
| Salads, sweetcorn, squash family | no fixed gap | caution in the third year running | | ½ in that year |
| Perennial | exempt | | | |

- **The advice is mild, and the plan rotates.** The owner chose this for small, mixed, no-dig beds. The RHS moves whole families every year, in plans for "all but very small vegetable gardens", and says nothing about mixed beds. Charles Dowding has grown the same crops in the same no-dig beds for years and reports no decline, on one site and without a rotated bed to compare. Trials of mixed planting found about half as much disease from the soil as with a single crop (https://pmc.ncbi.nlm.nih.gov/articles/PMC9545407/), and did not look at rotation. No trial of rotation in mixed garden beds was found. So a repeat never rules a crop out: it is a caution after a main crop and a `note` after less. `repeat`, from 0 to 1, is what makes plans rotate all the same. It is how much of the bed the family had, times the last column of the table, and `bedsFor`, "Draft my plan", `planNextYear` and the share-out of a template all look for a bed with less of it first.
- **How much of a bed a family had.** `share` is how much of the bed a crop's ground is, all of it for one with no `region`. `filled` is how much of that ground and of a season it had to itself: less for each crop that was there at the same time, and for one that stood for less than 90 days. What grows among a crop (`hostId`) takes nothing from that one, which stays the main crop. So coriander among the potatoes for nine weeks is no main crop of the bed, although nobody drew where it was, and three rows on one strip have a third of it each. `shareOf(crops)` adds up a family in one season, and 0.4 or more makes it a main crop. For a crop with a `region` it goes by what was on that very ground (`shareOn`), and the rest of the bed only adds to `repeat`, by half, because soil moves about. No source gives a size, so these numbers are our own judgement. A disease that was logged counts for the whole bed.
- Tomatoes and potatoes count as one group, as in the RHS plan. Peppers, chillies and aubergines are 'flexible': they neither block nor are blocked, because the RHS says they can be grown anywhere in the rotation. Only a soil disease that they catch counts.
- A repeat within one season counts as much as one two years later, or as the very next year if the first crop stood for four months or more, such as leeks straight after garlic.
- `soilDiseases(bedId, ctx)` lists what was logged and how long it lasts. Hosts are "avoid" for 7 years after clubroot, 6 after potato cyst nematode and 3 after blight, then "caution" for as long as the disease can survive. For anything else, such as onion white rot, they are "avoid" for the whole of `soilPersistenceYears`. A variety that resists the disease turns "avoid" into "caution". When only one crop of a group is a host, the group as a whole is a "caution".
- Templates are the two RHS plans (`rotationTemplates[3 | 4]`). `schemeFrom(years, startYear)` is what to store on the plot, `assignSlots(beds, scheme, ctx, year)` what to store on the beds, and `courseFor(scheme, slot, year)` reads them back. The share-out keeps groups off ground they were just on, follows what is already planned, gives each part a fair share of the ground and keeps its beds together so that they can share nets.
- `rotationOutlook(beds, scheme | undefined, ctx, year)` gives each bed's suggestion for a year, with or without a template. `planNextYear(beds, ctx, fromYear, scheme?)` moves this year's crops on to next year's beds, keeping together what shared a bed, and finds the best match overall. It never proposes a bed with a disease that the crops catch, and says so when the new bed will not be free in time (`freeFrom`).
- `useRotation(bedId)` and `useRotations()` in `@/services/rotation` have what each bed had by season, the families that do better in another bed for now, the diseases in its soil and the plans that bring a family back too soon. The sheet of a bed and the Plan tab both read them, so that they say the same.

**Condition**
- `conditionOf(bed, amendments, today) → { badges, cover, mulch, manured, weedy, ph }` is a bed at a glance: "Manured Nov '26", "Covered".
- Pass every line, for all beds and dates, and let the functions pick. A pH test in one bed does for the others, as long as neither has been limed (`phFor`), and a cover logged later says that the bed was open before it.
- `conditionRules(bed, amendments, crop, date) → ConditionAdvice[]` is advice for growing a crop from a date, and `amendmentRules(kind, bed, amendments, date, nextCrops)` advice for doing something to the soil. Each has a level (`avoid`, `caution` or `tip`), a short title, reasons, and where it helps the `action` that puts it right and the date `until` which it applies. They cover fresh manure (before roots, under salads and as a scorch risk), lime (before brassicas, away from potatoes, 90 days from manure, not above pH 6.5), pH out of the crop's range or never tested before a crop that needs acid soil, green manure that is still growing or breaking down, and feeding hungry crops.
- All three take the ledger as `fullLedger({ beds, plantings, amendments, crops })` gives it. That adds what the plantings say about the soil: a green manure that was added as a planting, and the end of one when crops have since gone into most of its ground, for when nobody had logged cutting it down by then. Two green manures in one bed end one by one, and one that is sown on the ground of another ends that. A green manure that was added as a planting has its own ground. One that is only in the ledger was sown beside what stood in the bed that day, or was due in by then, and beside what comes, or was due, within eight weeks of the sowing. A crop that comes sooner than that leaves no time to cut it down first, so it must have been sown in the rest of the bed. When these crops leave less than a tenth of the bed, it is not beside them: it was sown among the standing ones, and the new ones take its place (`greenManureGround`). All this goes by when a crop was due as well as by when it was logged, so nothing moves when someone logs a late one. A crop that failed counts if it went in after the sowing. One that stood before it is taken to have been gone, because nobody notes when a crop failed.
- `conditionTasks({ beds, plantings, amendments, crops }, today) → Task[]` lists the soil jobs with their windows: test the pH (once for the plot) or lime, manure or compost, cut down a green manure, and sow one or cover ground that would stand empty all winter. The jobs of one bed agree with each other: lime goes on after potatoes, never beside them or in the year before them, and compost takes the place of manure within three months of lime or six months of roots. A green manure can stand beside garlic or beans in part of the bed. None of the jobs is to dig, because the plot is not dug (01 §2). So a green manure is cut down and left on the bed under cardboard, six to eight weeks before crops take most of its ground between them, or before it would flower. The ledger still calls that `green-manure-dug-in`. When a crop is due on its ground sooner than that allows, the job starts on the day of the sowing. Soil jobs for a crop wait only for the green manure on that crop’s own ground. It gives one job per bed, so the screen groups those of one kind ("Cover 6 beds").

### 5.7 `problems`
`alerts(plantings, problems, { weather, today, hour, rainReadings, timeZone }, decisions) → Alert[]`, most severe first, for `Placed` plantings (§5.8) that are up in their beds, and nothing else:

| Kind | Raised when | For |
|---|---|---|
| `blight` | Hutton period: two days in a row at 10 °C or more and with six hours or more of 90% humidity, from the last seven days to five days ahead. Goes on for seven days after | what late blight affects, except resistant varieties |
| `pest-window` | seven days before a pest that mesh keeps off is about, while the plants are there ("cover"), and for 14 days after its season if there was mesh ("the mesh can come off"), but not while another crop in the bed needs it. Windows of several pests that nearly meet make one season | crops that get it badly enough (severity 2 or more), or by family for the user's own crops. Peas only in flower |
| `wind` | gusts of 50 km/h or more within three days; from 70 km/h it is a gale | half-grown plants that are tall, held up or known to rock, and beds under fleece, mesh or cloches |
| `heat` | 27 °C or more within three days | whatever is under glass, and crops whose harvest ends in heat |
| `dry-spell` | ten days without 2 mm of rain, by the rain gauge where it was read, and less than 5 mm to come in three. A day without data ends the count | crops that get blossom end rot, split fruit or scab |

What the user decides is a `TaskState` for each planting (`decisionKeys`), so a crop that goes in later is warned about too. After "done" a warning about the weather is quiet for some days and one about a cover for good. "It's off" also writes `uncovered` in the bed's ledger, so that the next season of the pest is warned about. "Not this year" to a cover holds for each season of the same pests. Frost is not among them: `tasks.frostWatch` has it.

### 5.8 `suggest` and `tasks`
- The grow list is in `domain/grow-list`, for every screen that shows it. `outlookFor` and `seasonFor` say when a crop on it is started and which season that is for. `seasonList(rows, season, lookup)` in `season` has everything for one season: what is only wanted, what has lost its bed and what is in one. `words` has the sentences: `whenWords`, `groundWords`, `amountWords`, `placedWords`, and `saidOf` for a time that does not suit. `usePlanRows()` and `usePlotRecords(catalogue)` from `@/services/plan` read the rows that they need.
- `bedsFor(wanted, records, frost, today) → BedChoice[]` in `domain/grow-list/beds` ranks the beds for one crop at one time, for "Choose a bed" and for sketching. Each is a good place, one that could work or one that is better left, with what is free then, what speaks for it, and its warnings. Those with `isBest` are as good as the first. A plan that has a number of plants asks for room for all of them, with its rows the way in which they fit, and one that has all of its bed takes what is free in another. `standIn(choice, place, timing)` in `domain/grow-list/stand` says when a crop, with its repeat sowings, goes into a bed that others are in, and how much ground it then has. The planting form, the sketch and `bedsFor` all go by it, so that a crop does what the sign on the bed says. A crop without a day of its own can wait until the ground comes free, but not until after the season that it is wanted for. A plan keeps its dates, also when they have just gone by, until it is too late for them in the bed that it goes to, which a cover changes (`isTooLate`). `wantedFor(item, growing)` and `wantedToMove(planting, records, today)` say what an item on the list or a plan asks of a bed, and its own sowings to come (`own`) make way for themselves. `keptFor(bed, trees)` is what a bed is kept for by its `use`: any crop, those that stay, seedlings, or nothing this year. One for crops that stay is its trees', if any stand in it (`treesIn`). `warningsAt(bed, around, { crop, from, today })` puts that into words for a crop, with the trees and hedges that drink from the bed, and with the hours of sun that it has in June where they are too few for the crop (`lackOfSun`, by which the draft goes too). The planting form shows the same warnings.
- *Beds that are shared.* When a bed has no ground of its own for a crop at its time, `sharedIn(wanted, alone, around, at?)` in `domain/grow-list/wanted` looks for company there: a main crop that it is known to do well among (`among`), or else what is there already and does well among it (`around`), as when sweetcorn is planned for a bed of squash. The form, the sketch and `bedsFor` all start from its answer. It is nobody unless it costs nobody anything: each of them has places for all of its plants (`isOverfull`), nothing to look out for that it had not before, and that ground to itself in its time, whatever else is to grow in the bed. All else is for the owner to weigh up on the form, where the box says what speaks against it (`doubtsOn` in the plantings feature). Repeat sowings have a time and a place each, so they never share. A free piece of ground that somebody points at in the sketch (`at`) is meant, however small it is.
  - Such a bed has the `room` `shared`. It ranks behind one that is free, and before one that is free in part.
  - A plan keeps its dates there if it does well at that time. Otherwise it gets those that `whenAmong` finds, and `anew` is the way of growing that goes with them.
  - `settle(main, guests, { to, from, all })` in `domain/grow-list/company` works out what grows among a main crop from then on: its own `followersOf`, which go where it goes, and what it finds in the bed. What is in the ground stays as it is and only gets a `hostId`. A plan keeps its dates, unless they do not go with those of the main crop. What was in the bed also keeps its ground, until the main crop goes to another bed, and makes do with the places that are left there. Once the two have the same ground, they change it together. Its own form leaves it on that ground too: `groundAmong` says which it is, and takes the ground of the main crop only for a crop that stood beside that, or for a climber that has more than there is to climb. If the places are fewer than it has plants, `cutFrom` is the number that it was to have, and it is not taken in by itself. Nor is one of several sowings that would need other dates, because they would come closer together (`isOutOfTurn`). What goes along to another bed keeps its number, however many places there are, unless it had all the places that there were: then it has all of them again. What is in the ground among the main crop stays behind when that moves, and otherwise has its places there.
- `suggestForBed(bedId, date, input, most?) → { gap, suggestions } | null` says what could go into a bed from a day on, or from the next day on which it has ground free for three weeks. `gaps(input, { most, withinDays }) → FilledGap[]` does that for every gap of the plot in the year ahead. `input` has the library, the grow list, the seed box, the records that `bedsFor` goes by, the plot's own frost dates and `today`. Null is for a bed without a gap in that year, or one that is not for crops of a season.
  - A `Gap` (`free`) is the largest free rectangle, from a day until the next crop that is planned there. A piece that is part of an earlier gap is not named again.
  - Each crop is settled in the gap by the arranger of "Draft my plan" (below), as if the gap were a bed. So the points, the reasons and the way of fitting it in between two days are the same, and a crop for after the potatoes is sown in pots in time for that. On top of that come points of its own (`COUNTS`): for being on the list or in the box, for being a crop that most plots have, and against letting the ground lie idle, against another one of the same family, and against offering it for several gaps.
  - From July to October both this season and the next are looked at, because garlic for next year fits the same ground as salad for this one.
  - It never says "this bed needs water" or "fill the butt". That is for 5.3 and 5.9.
  - The dates of a suggestion go to the planting form in its address (`dates`, by `datesToText`), so that the form says the same. By itself it could find another time, such as after the next crop.
  - Aubergines, sweet peppers and chillies are only suggested under glass or in a tunnel, unless they are on the grow list.
- **"Draft my plan"** (R29) is `drafting(input, groundwork?) → { draft, need, plantsOf, propose, movesFor, isBlank, groundwork }`. `need` and `plantsOf` say how much ground and how many plants the list comes to, for the screen on which it is filled. `input` has the grow list, the season, the records that `bedsFor` goes by, the plot's own frost dates and `today`. `propose()` finds a place for each crop, or null, and the screen saves those on the list (`withPlaces`, 4.6). `draft` is what the places on the list come to now. So nothing else has to be stored, and the same records always give the same draft. What does not depend on the places (the beds, and what is known of each crop in each of them) is the `groundwork`. Handing on that of the last draft makes the next one quicker, and changes nothing about it.
  1. **What is drafted.** Every crop on the list for that season that has no planting yet. Each gets one part of one bed, with its repeat sowings side by side. A crop that stays for years is only listed (`staying`), because its owner has to choose the bed. One that is `leftOut` gets no place, and trees are no part of it.
  2. **The ground.** Only beds that are kept for any crop (`keptFor`). Each has twelve parts, across its longer side (`parts`), and what stands there or is planned there by hand has its own for as long as `groundPeriod` says. In a bed that is no rectangle the parts are of the largest one in it. What stands beside them is only in the way of a crop that gets all of the bed. A crop asks for a strip, a quarter, a third, a half and so on, up to all of a bed. That comes from its `amount` as a share of the plot's ordinary bed (`shareOfBed`, which the words on the list and the planting form go by too): a herb gets a quarter of what others do, and each repeat sowing half of what a single one would. It is never less than a few plants need: nine for sweetcorn, which has to stand in a block. Tomatoes and cucumbers for a greenhouse only go into a bed under glass or in a tunnel.
  3. **The time.** `timingOf` knows the best time for a crop under the cover of a bed, and how to fit it in between two days: later, or grown in another way, as long as it is not much later than usual and most of its harvest is left. The crops of a bed are settled in the order of their best times. Each goes in then if its part is free, and otherwise once the others have gone. A crop of the draft that is lifted all at once can be lifted sooner for the next one. What is in the bed already is never hurried. After a green manure the ground rests until it has rotted down. A crop waits for its soil when that is a matter of days, such as carrots for manure to be six months old. A time or a way of growing that the owner gave it is not changed for any of this.
  4. **The points.** `fits` says how well a crop does in a part of a bed at a time, as points, most of them with a `Reason`: how late it is and what that costs of the harvest, `rotationCheck` with `soilDiseases`, `conditionRules` and what was fed to the bed, the water that trees and hedges take and how far the nearest butt or tap is, the sun in June, and what a tall crop does to the beds behind it or suffers from the wind. `arrange` adds what the crops of one bed mean to each other: their own family beside them, something good for them before them, and blight between potatoes and tomatoes. A repeat of a family costs points by how much of one it is, so the crop goes elsewhere if it can. A bed with a disease in the soil that it catches is never proposed. A crop that finds a place counts for more than anything else, and a must-have for three times as much. All the weights are in one table (`weights`), each with a comment. They are our own judgements, to be tuned.
  5. **The search.** Each crop takes its best place, must-haves first, then those that need the most ground for the longest. Then a few of them, or all that is in one or two beds, are taken out and put back in another order, over and over, until nothing better has come of it for a while. The effort is counted in arrangements of a bed and not in time, so that every phone finds the same. "Try another" is the same search with points against the bed that each crop has now. With `only`, the other crops stay where they are, and one that was locked is still locked in its new place.
  6. **What it says.** A `Placement` has its dates, with a `Sowing` on ground of its own for each repeat, the crop that it goes in `after`, the day that it has to be `outBy`, and what speaks for its place (`pros`) and against it (`cons`), the strongest first. A con has a level and a title, as a warning of `bedsFor` has: a caution, or an "avoid" where the owner has put a crop. Small things that are no warning are `notes`. An `Unplaced` one says why, and how much of it would still fit in which bed. `asked` and `room` compare the list with the plot, both in ordinary beds that last all season. `movesFor(itemId)` ranks every other bed for a crop as `bedsFor` does, with where the crops that are in its way would go. Those that are locked stay.
  7. **Using it.** `plantingsOf(placement)` makes one planting for each sowing, with its ground, its dates and the item in `growItemId`. The Plan feature adds them in one transaction, which also takes the `place` off the item. From then on the crop is in the plan and no longer drafted. When its last planting is deleted, it is back on the list and can be drafted again.

**`tasks`** is what Today says.
- `plotTasks(records, outlook) → Task[]` gathers every job there is: those of the plantings and trees (5.5), the soil jobs (5.6) and the user's own (`customJobs`). A yearly job that is about frost, such as "Protect blossom from frost", only comes up when a frosty night is forecast, once for each night. Beds to water are not jobs, because `usePlotWater()` has them (5.3). Nor are alerts, which have a block of their own.
- **After the season.** `expectationOf` knows two things that nobody has to log. `gone` is the end of the season of a crop that was never cleared, once that is 8 weeks ago (17 weeks for what stands in the ground, such as leeks): from then on it asks for no water and no jobs, its ground is free, and its page says why. `again` is the spring in which leaf crops of two years (chard, perpetual spinach, parsley) are cut once more: until then they are not to be cleared, and the clearing falls just before something else that is planned on their ground. `groundPeriod` leaves `again` out, so that ground can be planned in. A logged harvest moves the end of the season to that day (`withHarvests` hands it on as `lastPicked`), and "Some is still there" on Today moves the last harvest two weeks on.
- `agenda(tasks, taskStates, today, names) → { overdue, today, week, later, harvest, next }` leaves out what was done or turned down, waits with what was put off, and sorts the rest. `later` has the user's own jobs from more than a week ahead, and no others. Tasks that read the same, such as covering six beds, become one `Job` with several `tasks`. `shortList(agenda)` keeps the first seven jobs or so. However much is overdue, it leaves room for what can be done today.
- `frostWatch(placePlantings(records, outlook), outlook)` is the next frost that would harm something that is out or hardening off, with those plants, and null when there is none. Its `key` goes into the `TaskState` that says it has been dealt with. The key of the frost for tonight is not that of the same frost seen from afar, so the banner comes up either way. Which night is "tonight" is for `endOfTonight` to say, here and in `skyWords`.
- `monthJobs(records, outlook) → { shown, more, done }` picks from the general jobs in `data/tables/general-jobs.ts` (R33) those that are in season and fit the plot. A job names at most one thing that it `needs`, and so can each of its steps. `foundFor` in `plot-contents` says from the records what the plot has of that, in words for the title, or that it has none. A new job needs an entry in that table and no code, unless it needs a new kind of thing. These jobs are not in `plotTasks`, because none of them is ever due. What is decided about one is a `TaskState` with the key `month:<id>`, so an `id` never changes, and the key `month` turns all of them off. `showAgain(job, today)` says when one that is left out can come back, and `putAwayJobs(taskStates, today)` lists those for Settings.
- The words are there too: `leadSentence` (the opening sentence), `jobTitle` and `jobWords`, `harvestWords`, `frostWords`, `skyWords`, `rainPastWords`, `rainAheadWords` and `weekAhead`.
- `logHarvest` in `@/services/harvest` writes down a picking. With the last of it, it also ends the harvest of the planting, and clears the ground of a crop that is lifted, unless that is a perennial. A job to pick again has the day of the last picking in its key (`lastPickedOf`), so what was decided about it holds until the next one. It can be put off, but is never marked as done: only a harvest does that.

### 5.9 Water butts
`buttLevels({ structures, removed, waterings, timeline })` says how full each butt is. It starts from the level the user last saw (`levelSeen` gives the fields to store) and runs through the same `Timeline` as the beds.

```
caught = roof area × max(0, rain − 0.5 mm) × 0.8     // the first rain wets the roof, and a fifth is lost
level  = min(capacity, level + caught)               // the rain of a day comes first
level  = max(0, level − litres of the waterings with this sourceButtId)
```

- The roof area is the footprint of `roofStructureId`. `roofAreaM2` is for a butt with a part of a roof to itself, or a roof that is not on the map. The other butts that name the same roof share the rest of it, and a full one passes its share on. Each counts from when it was added. So a look at one butt leaves the figure for the next as it was, unless the first had been full and passing its share on. A butt with neither is filled by hand and only goes down. So is one whose roof has gone, whatever part of it the butt had. What a thing is counts for all of the past as well, because "Kind" puts right what was drawn as something else: a shed that turns out to be a compost bay has never filled a butt.
- What was deleted counts until then (`removed`): a roof goes on having filled its butts, and a butt goes on having had its share of the roof.
- Rain counts from the hour in which the level was seen (`levelHour`), and rain to come when it is likely, as it does for the beds (§5.3). Without that hour, or on a day whose rain is not known by the hour, the level stands for the end of that day. What was drawn on the day itself is taken off before that rain runs in.
- **What the user saw stays what they saw.** `levelSeen` adds what had been drawn that day, because the estimate takes it off again. When a watering from before the look is changed, moved, given another source or taken away, `levelCorrected` moves the stored level by as much. `levelResized` scales the part that was seen when the size changes. A watering is from before the look when it was written down by then: `createdAt`, against `levelHour`. Within that hour the butt's `updatedAt` decides, and any later change to the butt moves that on. So a watering from the rest of the hour then counts as from before the look, and putting it right no longer changes the level. The next change to the contract should store the moment of the look.
- When something else fills a butt from now on, the level of that moment is written down for it, and for the others on the same roof. After that it counts like one that was seen, so putting right a watering from before changes it no more. The answer to "Does the shed fill the water butt?" is about how it has been all along, so it counts from the last look.
- A butt gives no more than it has, whatever was written down. Each level carries what has come and gone `since` it was last seen, the litres a day drawn over the last fortnight, the days until it is empty at that rate (0 when it is empty now, null beyond the forecast), the next likely rain with what the series has it add and what will run over (`spillsL`), and the series for a chart. There, `laterL` is what the rest of today should bring, as `rainLaterMm` is for the beds.
- Without any weather (`noWeather`) the records still count: a butt goes down as it is watered from, and `since.missesRain` says that no rain was counted.
- `usualSource` is where the next watering comes from unless the user says otherwise: the butt that the last one came from (`usePlotWater().lastButt`), as long as it holds a good soak for all of the beds. A round for a whole plot is more than most butts hold, so that is the tap.
- Screens take the levels from `usePlotWater().butts`, by structure id, beside the beds of the same answer. A butt whose size nobody has said is not in it. The words for a level, for why it is so and for what is to come are in `butt-words.ts`, and those for a tip are `tipWords`: a title, one reason for beside the map (`inShort`) and all of it (`why`).

`buttAdvice({ plot, beds, structures, areas, trees }, { influences, normals })` says where a butt would earn its keep. Each tip has its figures (what the roof sheds in an ordinary year and in a 10 mm storm, how many good soaks one filling is) and, where there is room, a spot with the average walk to the beds.

| `kind` | When |
|---|---|
| `link` | A butt stands within a metre of a roof, from edge to edge, and nobody has said that the roof fills it. Its figures are for the part of the roof that other butts leave |
| `add` | A roof with no butt |
| `add-capacity` | Its butts hold less than 60% of what the roof calls for, before that is rounded up to a size on sale. Neither this nor `add` while one stands there whose size nobody has said |
| `move` | Of the places by the same roof that leave room to get past, the best saves at least 2 m and 30% of the walk |
| `no-roof` | The plot has no roof and no butt yet. The figures are those of a 1.8 by 2.4 m shed, and the spot is the best one for a butt that is filled by hand |

Each tip has a `key` that stays the same as long as it is about the same thing. One that the user turns down is a dismissed `TaskState` with that key, and is not put forward again. "I fill it myself" turns down the question about the roof beside it in the same step. The sheet of a roof still shows a tip to whoever looks there, and the map draws its place then.

- **Size:** 5% of what the roof sheds in a year (the rule of British Standard 8515), rounded up to a size on sale, and smaller when only that fits.
- **Spot:** at either end of a wall, where a downpipe goes. It is inside the plot's boundary, clear of the beds, hedges and trunks. The shortest walk wins. One on the shaded side counts as half a metre nearer. A way past runs between what the butt stands against and another thing, and is as wide as its narrowest place near the butt. Under 30 cm it is no way. Where the butt comes nearer to the other thing than that, and leaves less than the 60 cm that a wheelbarrow needs, the spot counts as up to 3 m further, the more is lost, and says in `narrows` past what, from how much and to how much. A bed beside the butt or inside the roof is no nearer to it than to the wall, so it loses nothing. The edge of the plot is not counted, because people walk along it on the outside. Beds count by the litres they have to be given in an ordinary summer: their size, less the rain they get, more where a tree drinks from them, and all of it under a roof. Crops do not count, because they move round and the butt stays.

### 5.10 `forecast`: live harvest forecasts and plan adjustments

Method and numbers: [`research/10-growth-stages-and-harvest-prediction.md`](research/10-growth-stages-and-harvest-prediction.md) §5 and §6. All functions are pure.

**`plotForecasts(records, outlook) → { plantings, trees, of }`** is the way in: the forecast of everything on the plot, each with what it goes by (`signs`, `ctx`) and `ifSeen(milestone)`, the forecast if somebody saw that today. `of` finds a `HarvestForecast` by the id of the planting or tree. It works through these steps:

1. **Anchor on the latest evidence.** In rising order of trust: the planned first stage; the actual sowing or planting date; the latest logged milestone that the crop lists in `milestones`; a readiness answer; the first logged harvest. A later anchor replaces everything before it, so after "silks showing" the sowing date and the spring weather no longer matter. The first two come from `expectationOf` (5.5) and not from `plan`: it gives the day that was logged, or else the day on which the start is now expected. For a crop that is picked year after year, only what was seen since its last season counts. `bolting` and `cropping-slowing` are signs of the end, for step 9: they are never an anchor, and never the next milestone that is waited for or asked about.
2. **Count forward from the anchor.** From a sowing or planting date, take the window that the schedule expects (`expectationOf`, with the harvest rule in §4.5), and turn it into warmth: the degree days between the start and each end of the window in a usual year on this plot. Then count the same warmth off in real days: observed temperatures up to today, the forecast, and after that the monthly normals, with a warm year for the early end and a cool year for the late end (`ClimateStats.normals.warmC` and `coolC`, the quartiles of the archive). In a usual year nothing moves, so the forecast and the plan never disagree without a reason. `thermal.gddToMaturity` is not used for this. It is our own estimate for one method and an average variety, and worked seasons with 30 years of real weather put it weeks out for the others. Time in pots counts in plain days, because it is warm indoors whatever the weather does, and so does all of it under glass. From a milestone, add its `daysToFirstHarvest` range, or its `gddToFirstHarvest` range where a crop has one. That range has to hold for every variety: from full blossom, apples take 95 to 165 days. So for what stays from year to year, a milestone moves the usual season by as many days as it came before or after its own usual day, which for apples in full blossom is about 12 May.
3. **Only for crops that go by warmth.** Methods with another `pace` do not scale. `'calendar'` counts days, and `'daylength'` methods keep the result inside the method's `harvestDates`, when it has them. A new anchor never makes the forecast vaguer than the one before it, trimmed by how much of the time has gone.
4. **Use what has not been seen.** "Not yet" on a day counts as if the milestone came on that day, so it moves the whole window. A milestone that nobody has spoken of by the end of its own window moves only the early end, and sets `status: 'check'`: ask, and never let the forecast drift silently. An answer to the readiness test after that settles it too. A crop that goes by the season and not by its start, such as garlic, sprouting broccoli and fruit, gets `'check'` only once its likely date has passed. Nobody is asked whether plants have settled in while they are still in pots.
5. **Nudge, do not jump.** `vigour` of behind or ahead moves the likely date by about 30% of the remaining time. Height does the same only when `observeHeight` is set, by comparing with the crop's mature height scaled by progress. No source gives height by date, so that scaling is a judgement and is marked as one.
6. **Readiness answers override.** `not-yet` moves the early end to a few days on; `nearly` sets the window to roughly 2 to 10 days from the answer; `ready` sets first harvest to that day.
7. **Learn the plot.** `learnRecords` compares past seasons on this plot with what the library expected in the weather they had. The library counts as three seasons, and each of the grower's own as one, limited to between 0.8 and 1.25 of the usual time, so that one odd season hardly shows. A crop without a record goes by the other crops here, once there are three kinds of them. What stays from year to year, such as a tree, goes by its own past dates, limited to 21 days either way. The reason states it in days, and `general` says that it goes by the other crops.
8. **Honest width.** Values from an `unreviewed` crop widen the window by a quarter. `confidence` is `high` for a window of 10 days or less, `medium` up to 21, otherwise `low`; the UI calls these Firm, Rough and Early guess.
9. **The end of cropping.** Start from first harvest plus `harvest.durationDays`, and cut it short by whatever `harvest.endsWith` lists: the first autumn frost (the usual one until there has been one; it ends every tender crop, as in 5.5); a `bolting` observation; blight or mildew in a `ProblemLog` for the planting or its bed; a hot spell. A `cropping-slowing` observation says that the end is near for any crop. (`dying-back` says the opposite: the crop files have it shortly before the harvest of garlic, parsnips and maincrop potatoes.) Extend it by a week whenever a harvest is logged inside its last week. A `final` harvest or `actual.clear` fixes it. A `'stand'` crop ends when it spoils, and `groundPeriod` says how soon its ground could be had.
10. **Say why.** `basis` carries the anchor, the weather effect in days, the plot's own correction and the data quality, as structured reasons. `driftDays` compares the likely date with `asPlanned` (5.5) and not with `plan`, which also keeps dates that do not hold at the moment. For a crop that is picked year after year it compares it with the season that `seasonAhead` gives, because the first harvest in `asPlanned` can be years ago.

A tree is forecast the same way from this year's `Observation.treeId` rows: blossom date plus the crop's usual interval, falling back to `perennial.harvestWindows`. `Tree` holds no variety, so the interval is the crop's. A bush in a bed is a planting like any other.

**`lateCause(...) → Reason[]`** names the most likely reason for drift, in this order: temperature since the anchor against normal; a bed that ran dry since the anchor (from `series`, 5.3; the water engine does not know when a crop's critical stage comes, but an anchor such as first flowers does); shade on the bed (from influences); a check at planting out (planted from pots held past `holdDaysMax`, or within the last fortnight); day length (`pace` is not `'warmth'`); a problem logged on the planting or bed.

**`observationPrompts(forecasts, taskStates, today) → Task[]`** returns `observe` tasks: the next unlogged milestone once today is inside its expected window; the emergence check for direct sowings from `germinationDays` (a day in soil below `minSoilTempC` counts half); the readiness test when the harvest window opens, except for what stands until it is wanted; "Finished?" after ten days without a logged harvest on a crop that is picked over and over, unless `schedule` already asks for its last harvest or its clearing (4.7). At most one per planting per week and two a day in total, chosen by how many days the answer would take off a forecast's window. Bud burst, fruit set and the June drop of a tree are for its diary and are never asked about, because they say little about the harvest. An answer is an `Observation`. A skip is a `TaskState` on the task's key with today as its `doneAt`, which is what the week and the two a day are counted from.

**`planAdjustments({ records, crops, all, frost, today }, taskStates) → PlanAdjustment[]`** applies the playbook in research 10 §6. `all` is `plotForecasts(...).plantings`.

- **When.** Only when the ground below a crop comes free a week or more later or sooner than planned and another planting depends on it, or seed has failed, or a crop is over early. While a forecast says `'check'` there is a question open, so the prompt goes first. Several crops can be in the way of one: the last of them counts. An overlap that was planned stays as long as it was. Nothing is proposed for ground more than eight weeks ahead.
- **First crop late.** These are the ways out, in the order in which a grower thinks of them. The first that will do is the proposal, and up to three others carry its key in `alternativeTo`.
  1. Hold: raised plants wait in a bigger pot (`holdDaysMax`) and still go out by `plantBy`, with a pot-on job. Never for what stands a week or less, such as courgettes.
  2. Sow or plant it later, from `planForGap`, while its last date allows.
  3. Put it in among the first crop, for pairs that are known to get on (`goWellTogether`).
  4. Lift the first crop small and early, for roots, onions and potatoes. For what is picked over and over: clear half of it.
  5. Another bed that `bedsFor` calls good and that has the room by then.
  6. Another crop that still fits. What there is seed of goes first, then the grow list, what has been grown before, and the second crops of research 10 §6.3. `rotationCheck` rules out what should not follow. `suggest` (5.8) can take this over.
  7. A green manure.
- **First crop early.** Bring the follow-on forward when that gains a week. When the ground is still free for six weeks, fit in something that is over in time. With nothing planned after it, say what would grow there, for three weeks after it came free.
- **Failed germination.** `emergenceOf` gives the day from which a bare row means failure: half as long again as usual, and at least a week more, in soil as cold as it has been. It takes a "not yet" on or after that day. Then sow again, with the last day on which it is worth it, unless the next sowing of the same series is due within two weeks.
- **Successions.** When one sowing runs a week late or early, all later ones that nobody has made yet move by the same number of days, so that the pickings stay as far apart as they were planned. One that would then miss its last sowing date is dropped, and the proposal says so.
- **Deciding.** The key holds what it is about and by how many days the crop has slipped. Turned down or taken up, it stays away until that changes by another week. Accepting one stores what `editWindow` returns for each of its `changes`, both `plan` and `pinned` (5.5), with the `moves`, `drops`, `create` and `jobs`, in one transaction. Any date but the start goes back to the engine's own when it is only written to `plan`. What was sown and is dropped is marked as failed, and what was only planned is taken off the plan.

**`seasonGuards(plantings) → Task[]`** gives the last day on which new fruit on winter squashes and pumpkins can still ripen, counted back from `firstSafe`. Outdoor tomatoes have their job in the crop file (stop them at four trusses). Late silks on sweetcorn are no job, because nothing would help them on.

**Harvest jobs** come from `schedule`. With `outlook.forecasts` (`plotForecasts(...).of`), `plotTasks` moves the job for the first picking to the forecast's window and says by how many days it moved.

### 5.11 `seeds`: seed stock

Pure functions over `SeedPacket`, crop data and the schedule (R28). Package U10 owns the module. A packet goes with the methods that start from what is in it (`stockIn`, `waysFrom`): the sowing methods, unless `unit` says sets, tubers, cloves or plants or the crop is only ever grown from those. Its *next use* is the first day on which one of those methods can be started from today: this year, or next year once this year's last sowing date has passed. In code it is the earliest `nextWindow` (`schedule`) of those methods.

`SeedBox` is everything the rules look at: `{ packets, plantings, growItems, beds, taskStates, crops, frost, today }`.

- `packetState(packet, crop, frost, today) → { state: 'good' | 'use-this-year' | 'test-first' | 'replace', reasons, nextUse }`. Rules, first match wins:
  1. `amount: 'empty'`, a `count` of 0 or a `finishedOn` date: replace.
  2. A `testedOn` date, which the user sets with "Still fine": use-this-year. For seed it holds for twelve months, and for the rest to the end of the planting season that was open or next on that day.
  3. Sets, tubers, cloves and plants do not keep as seed does, so `seedLifeYears` says nothing about them, even in a crop that has it (onion), and there is nothing to test. With a `sowBy` date, which every new packet of them has, they are good up to that day, then replace. Without one they are good while their next planting is in their `packedYear` or, for a crop that is planted in autumn as well (garlic, onions, shallots), in the spring after it, then replace. Without a year either they are good, with a reason that asks for it.
  4. The age of seed is the year of its next sowing minus `packedYear`, set against `Crop.seedLifeYears` `[short, typical]`: older than typical gives replace, equal to typical gives test-first, and younger gives use-this-year from `short` or from the year before typical, whichever comes first, so that a last good year always comes before the tests. Before that it is good. For a crop whose typical life is one year (parsnip), any packet from an earlier year is replace. A crop without `seedLifeYears` uses `[2, 3]` and its reason says that the figure is a general one. Without a year it is good, with a reason that asks for it.
  5. A `sowBy` date that comes before the next use moves the state of seed one step towards replace, and at least to test-first. That includes one that is still to come today: seed to sow by December is no use in March.
- `sowableFromBox(box) → { now, soon, later, nextYear }`. Each row is a packet with its state, `start` (how and when it can next be started) and what the plan has for it (`plannedIn`): in `inPlan` the plantings and grow-list items that wait for it, and in `underWay` what has been started for the same season and is still growing. There is one row for each packet. A way of starting it that is open today goes before a better one that has to wait, because the question is what to do with the packet in your hand. Ways that do not suit its variety do not count: a packet of Aquadulce Claudia can be sown in March and again in November, and one of Witkiem Manita waits from May until spring. Used-up packets are left out, and so are sets, tubers, cloves and plants to replace. `soon` means the next 28 days, and `nextYear` holds what is over for this year.
- `replaceList(box) → ReplaceLine[]`, with one line for each variety, however many old packets of it there are. `why` says what kind of line it is:
  - `used-up` and `old`: no packet of the variety is good or use-this-year. The line is about the best of them, so one that a test may save goes before one to replace.
  - `low`: the packets hold less than the plan starts from them, or less than the part of it that is counted. When every number is known, `need` is the plant count plus a quarter for seeds, which is the least it takes, because no crop file says how many are sown for each plant that stays, and one each for sets, tubers, cloves and plants. Otherwise a packet marked "some" is enough for one more sowing.
  - `missing`: something in the plan or on the grow list has no packet. Bought plants need none, nor does what is in the ground already, nor a crop on the list whose season has gone by.
- What the plan waits for (`wishesIn`) goes a year ahead: plantings that nothing has been done for yet, and items on the grow list without a planting. A planting that names a packet waits for that one, until that is used up or, if it holds sets, out of date; from then on it waits for all packets of its variety, as any other does. Where either names no variety, every packet of the crop will do.
- What the buttons store. "Bought it" adds a full packet of the same variety and `unit`, with the year of the next use as its `packedYear`: parsnip seed bought in December is for next spring, and dated this year it would be due for replacing at once. "Still fine" sets `testedOn`, or for a `low` line a dismissed `TaskState` whose `taskKey` is `seed:<packetId>:<seasonYear>`. "Not growing it" is one whose `taskKey` is `seed:<cropId>:<variety>:<seasonYear>`, without the variety when none is named. The season is the year of the harvest of the next sowing, so a line that is put away comes back once that sowing season has ended. None of them needs a new stored field.
- A new packet of sets, tubers, cloves or plants gets the year of their next planting and a `sowBy` date (`datesOfNew`), whether it comes from "Bought it" or from the form. The date is the last day of the planting season that is open or comes next, with autumn and the spring after it as one season. It is needed because the year alone does not say whether cloves were bought for autumn or for spring. When the year is changed in the form, the packet is an older one, and the date is left out.
- `seedNews(box)` is what Today says: the shopping list between November and January, or else a packet whose season opened in the last two weeks, that the plan does not use and that has not been sown. Each has the `taskKey` under which it is put away.
- Choosing a packet: `packetsFor(box, crop, own?)` is what there is of a crop to start from, what needs no second thought first and the oldest of one variety before newer ones; `own` is the packet that a planting has already, which is there whatever is left in it. `usualPacket(packets, variety)` is the one that goes without saying. `startsFrom(packet, method)` says whether a way of growing starts from what is in it. `packetAfter(crop, planned, next)` is the packet that a plan keeps when its way of growing changes. For a crop that comes in kinds, as onions do, a packet settles the way as well (`wayWith`), because "best time" on its own would not say whether to sow or to plant sets.
- `usedIn(changes, box) → { packet, plantings, left }[]` says from which packets something was started in one step of the history: plantings that nothing had been done for before, with the packet that they were planned with, or else the only one in the box that they can be from. It names no other packet if theirs was finished on that day or later, or if they were not in the plan before. `left` is what that leaves of a number that was counted, going by the plant count, and nobody has saved it yet. An answer notes the packet on those plantings, and its variety where they had none (`startedFrom`). What was done over a month ago does not count. The question "How much is left?" comes from it, in an overlay (§3), so it follows a sowing on whichever screen that was ticked off. The overlay looks at each step once, as it comes in, so that nothing which changes in the box later brings a question up; `usedByNow(used, box)` is the packet as it is when the question is put.
- `stepDown(amount)`: full to most, most to some, some to empty. `leftAs(amount, today, before?)` is what is stored for an amount: a number that was counted before goes, and what is used up gets the day.
- `packetWords`, `stateWords` and `whyWords` put a packet, its state and the reasons for that in words, for every screen that shows one. The state is drawn by `SeedStamp` in `src/ui`.

## 6. Map rendering

The map core lives in `src/map/` (not in a feature) so that the Plot tab, the editor, plantings, layers and the bed sheet can all use it. It exports `<PlotMap>` (props: the layout from `useLayout()`, today's date, and the collected `mapSources`, `mapLayers` and `mapTools`), the map store (camera, selection, mode, chosen layer, scrubbed date), `buildScene`, hit-testing, `<MapPicture>` (a few things as the map draws them, for a list of what can be put there), `<PlotPicture>` (a still of the plot or of a part of it, with what grows there, for a page that scrolls), and the plug-in interfaces from §3. `lookOf` says how one planting is drawn. For plans there are `CropMark`, a crop's tile, and `marksIn`, which finds the room for the tiles in a bed. The four days that stand for a season on such pictures are in `domain/grow-list/season-days`. The map never reads the database: features hand it data through `mapSources`. The camera's gesture logic is a pure reducer over pointer events and is unit-tested with synthetic events, because Playwright cannot produce a real pinch.

- A pure function `buildScene({ layout, plants, bedLooks, date }) → Scene` turns records into a flat, ordered list of drawables. SVG components only draw that list. If profiling on a real iPhone shows trouble, a canvas renderer can consume the same list.
- Bands bottom to top: ground, areas (paths, grass), beds, structures (hedges and fences come first, so a tree stump in a hedge shows), plants, trees, influence zones, overlays, selection and handles, labels, badges. Within a band the shadows come first. A layer's node goes into any band, and replaces a base node that has the same key. No two nodes of a layer may have the same key: the first one counts. A layer that writes something else on the plate of a bed gives it as words too (`spoken`), which a screen reader hears after the name. A plate has up to three texts to try from the longest to the shortest, and it can be told of a mark at the foot of the bed that it has to keep clear of (`cornerPx`).
- **Three spaces.** World: integer centimetres on the plot. Turned: the plot after a quarter turn, which is where the camera lives. Screen: CSS pixels inside the map. Plug-ins convert with `toWorld` and `toScreen` from the store, never by hand. The plot really does lie turned on a phone (02 §3.1), so whatever a plug-in draws has to work at each of the four turns: text, shadows and pictures upright, arrows by the direction on the screen.
- **Room at the edges.** Whatever covers a part of the map says so with `setInsets(owner, insets, atHome)`. The plot is fitted clear of what is covered "at home", with nothing open over the map or beside it. A sheet comes and goes, so it passes null there, and opening it moves the plot aside without making it smaller. So does a panel beside the map, although it may bring the controls into another place.
- Camera `{ x, y, zoom }` lives in Zustand. The picture is painted about a third larger than the screen, on a compositor layer of its own. During a gesture only that layer's CSS transform changes, in a `requestAnimationFrame` callback and without React. When the movement runs past the painted edge, the picture is painted again, and smaller than needed while zooming out, so that one repaint lasts. When it ends, the store is updated, React draws text for the new scale, and the picture is painted once more, sharp.
- A dragged shape does go through React, on every step. So a record's nodes, label and button are made again only when something they are made from has changed, and everything else keeps the same objects. Features should keep what their hooks return stable for the same reason.
- **Drafts.** A tool draws what a finger is doing with `setDraft(id, shape)`. When the finger lifts it saves the shape through `repo` and calls `settleDraft(id)`, and the draft goes as soon as the stored layout has that shape, so nothing jumps back for a frame in between. All readers of `useLayout` share one live query for the same reason: the map and the sheet over it never disagree about where a bed is.
- **Who moves the map.** People do, with a gesture or a button. The map does so itself to keep the selection in sight, with `reveal`, and comes closer for a tool that asks with `minZoom`. While a tool has the finger nothing moves the map but that tool, and the selection is brought back into sight when the finger lifts.
- **Another day.** In mode `date` the map shows the plot on `date` from its store. Every source and layer says for which day its answer is, and the picture changes only when all of them have answered for the same one, so it is drawn once for a day and never half of one. While somebody pulls at the year the finger waits for no picture: the map finishes the one it is at, and goes on to the newest day from there. What a hook works out for a day and that stays the same for weeks, such as the ground that is free in a bed, is kept until something goes in or out.
- Text and badges keep their size on screen, so they are drawn at `1 / zoom` and redrawn when the map comes to rest at a new scale. `labels.ts` finds the place of each name by the rule in 02 §5.2, with text measured in the app's font. Outlines with a width in pixels use `vector-effect: non-scaling-stroke` and need no redrawing.
- No SVG `<filter>` in the live scene. Shadows are extra shapes. Textures are small pre-rendered tiles in `<pattern>`, with a flat-colour fallback setting. 
- **Plants are written out, not instanced.** `plants.ts` takes the drawings of a planting from `src/art` and joins everything that has the same paint into one path, plant after plant. That is the same picture as a `<use>` for each plant, for far less work: for a summer's 1,100 plants, 104 elements in place of 2,238, and a repaint in 20 ms where it had taken 60 to 150 ms. What is written is kept, so going back and forth through the year does not write it again. Plants that touch are painted in turns, so that each lies wholly over or under its neighbour. A glyph is never rotated, because its shadow and lit side would turn with it and the map has one sun: each planting gets a few variants instead, shared out among its plants. Ridges and covers end where the soil does, and leaves may reach over the boards. Below 12 px a planting is drawn as its drills (`drills.ts`).
- **Frame budget:** `e2e/map-frames.spec.ts` pans and pinches across the stress scene with the processor slowed four times, and fails when fewer than 95% of frames take under 32 ms. So it does while the flag is pulled through a year and back in two seconds. It runs in Chromium only: WebKit on Linux has no graphics chip to move the picture with. `npm run validate` runs it after the other tests and on its own, because anything beside it slows it down. `e2e/map.spec.ts` checks on both browsers that nothing is redrawn while the map moves, which is what makes it fast on a phone.
- The editor surface sets `touch-action: none`; the rest of the page scrolls normally.
- **Early risk check:** the first map PR must be opened on the owner's phone through its preview link with a stress scene (60 beds, 400 glyphs, textures on). `#/dev/stress` counts slow frames live, and its "Drag beds" button shows what the editor will have to work with.

## 7. Delivery and phone access

- `deploy.yml` checks the types, the unit tests and the privacy of every new `main`, builds it, and publishes `dist/` to the root of the `gh-pages` branch. If something fails, the app stays at the version before it and GitHub emails the owner. A version that the next merge overtakes on the way is not published, and that one brings it along. `preview.yml` publishes every PR to `gh-pages/pr-preview/pr-<n>/` with its own database namespace, a few minutes after each push. It is at `https://benwhale.github.io/allotment-planner/pr-preview/pr-<n>/`. No workflow runs the browser tests: `npm run validate` does, before every merge (04 §2.2).
- **Primary address (needs one setting from the owner):** `https://benwhale.github.io/allotment-planner/`, once GitHub Pages is set to "Deploy from a branch: `gh-pages` / root" in the repository settings. This gives a proper origin, so the PWA installs to the home screen and storage persists.
- **Fallback that needs nothing:** `https://raw.githack.com/benwhale/allotment-planner/gh-pages/index.html`. Look-only: it shares an origin with other projects and cannot run a service worker, so data there should be treated as disposable.
- `.github/scripts/publish.sh` does all writes to `gh-pages`. It retries when two jobs publish at once, because GitHub cancels queued jobs that share a concurrency group and that would drop previews.
- Therefore the build must work under any sub-path: relative asset URLs and hash routes.
- **Service worker rules.** Only the production build on a first-party origin registers one. PR preview builds never do (a build flag), and the production worker excludes `/pr-preview/` from its navigation fallback so it cannot serve the main app in place of a preview. On `raw.githack.com` the app runs in **demo mode**: no service worker, a banner saying data there is temporary, and the location is kept in memory only, because that origin is shared with other people's pages and is cached for up to an hour.
- The main deploy keeps the `pr-preview/` folder on `gh-pages`. Without GitHub Pages a preview can be looked at in `https://raw.githack.com/benwhale/allotment-planner/gh-pages/pr-preview/pr-<n>/index.html`, up to an hour late.
- **Nothing automatic comments on a PR.** GitHub emails the owner what its own bot writes there. The author puts the address of the preview into the description of a PR that has something to try. What the threads write, such as reviews and the results of `validate`, goes out in the owner's name, and GitHub does not email people their own comments unless they ask for that.
- An "Update available" toast (the PWA plugin's prompt) and the "last backup" age are part of the shell from the first release.
- **iOS blurs the top of the page, under the status bar,** also in the installed app and before anything has scrolled. WebKit leaves that out where something fixed to the top edge has a background, is at least 90% as wide as the page and more than 10 px high, and continues that colour under the status bar instead. The empty strip in `index.html` (`data-status-bar`) is there for that alone, and paints nothing. No test can show the blur, so this is checked on a phone.
- **iOS leaves an app on the Home Screen out of place when the phone is turned upright.** The page is then scrolled by the height of the status bar, also where there is nothing to scroll ([webkit.org/b/322083](https://bugs.webkit.org/show_bug.cgi?id=322083)). What is fixed to the screen is still drawn where it belongs, but a press on it goes to whatever is that much further down, so no button of a bar or a sheet answers. `useSteadyPage` in `src/app/scroll.ts` puts the page back after every turn, and after the keyboard has gone. `e2e/turned.spec.ts` shifts the page by hand, because the browsers of the tests do not have the fault, so this too is checked on a phone.
- Data moves between origins and devices by export and import (a single JSON file, with photos optional) until sync exists.
- Safari may evict storage for sites not on the home screen after seven days without use. Mitigations: an install coach on iOS, `navigator.storage.persist()`, a visible "last backup" age, and a weekly backup nudge.

## 8. Self-hosting and sync (Release 3)

- `server/`: Hono on Node with SQLite. It serves `dist/` and two endpoints, `POST /api/sync/push` and `GET /api/sync/pull?since=`, with last-write-wins per record on `updatedAt` and a server sequence number as the pull cursor. Append-only event tables merge by id. Photos sync as files by id.
- Before sync exists, self-hosting is just serving `dist/`: package H1 ships a tiny static server script and Dockerfile with `tailscale serve` instructions, and data moves by export and import.
- Run with `docker compose up` or `node server`, exposed with `tailscale serve` to get HTTPS on the tailnet (required for service workers). Access control is the tailnet plus a shared token.
- Every row already carries `updatedAt` and tombstones, so sync is an addition, not a rewrite. First sync from a device offers "merge" or "replace".
- With a server present, it can also proxy weather and send push notifications.

## 9. Testing and quality gates

- Every domain function has unit tests, including worked examples from the research docs (for example the apple-tree uptake example: 2 m canopy, 5 m roots, 4 mm ET0 takes about 1.2 mm a day from under the canopy, 1.0 mm of it from the top 50 cm).
- Each feature has at least one Playwright path at phone size on both projects, run against a build served under a sub-path.
- **Browser tests must not depend on speed.** They run side by side on machines of any speed, where a test that presses something in the wrong frame fails now and then. So they run with reduced motion (`playwright.config.ts`), and nothing slides away under a press. A file that tests movement itself asks for motion with `test.use({ reducedMotion: 'no-preference' })`, waits with `sheetAtRest` before it presses anything in or behind a sheet that has moved, and makes gestures whose speed matters inside the page, with fixed times. Wait for something to show, not for time to pass: only a check that nothing happens has to wait a moment.
- The iPhone project is WebKit and finds things that Chromium does not. `scripts/get-webkit.sh` puts it into a cloud sandbox.
- Crop data is validated against the Zod schema in a test; every crop must resolve to a sensible calendar for a sample frost date (a snapshot table that reviewers can read).
- Every schema change ships with a Dexie migration and a migration test.
- Playwright takes pictures of the key screens for the reviewer. `npm run validate` leaves them in `screenshots/`.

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
