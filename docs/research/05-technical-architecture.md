# 05 — Technical architecture

Research date: 23 Dec 2026. Versions are the npm `latest` tags on that date (`npm view <pkg> version`). The core stack was smoke-tested in a scratch project: it installs with no peer-dependency conflicts, `tsc --noEmit` passes, and `vite build` with `base: './'` plus vite-plugin-pwa emits relative asset URLs, a relative manifest and a working `sw.js` (baseline bundle 82 kB gzip for React + router + Tailwind).

Labels used below: **[verified]** = checked against npm, a live HTTP response or the cited page today; **[unverified]** = from general knowledge, confirm before relying on it.

---

## 1. Framework and build

**Pick: React 19 + Vite 8 single-page app (no meta-framework). Runner-up: SvelteKit 3 with the static adapter.**

| Option | For | Against |
|---|---|---|
| **React 19.3 + Vite 8.4** | The largest body of examples and libraries, so AI agents make the fewest API mistakes. Every candidate for canvas, sheets, gestures and storage has first-class React bindings. A plain SPA has no server, routing or adapter conventions to get wrong. | Largest runtime of the three (about 60 kB gzip for React DOM), irrelevant for an installed, precached PWA. |
| SvelteKit 3.7 / Svelte 5.63 | Smaller bundles, pleasant animation primitives. | Runes-era Svelte 5 and SvelteKit 3 are recent, so agents mix old and new syntax. Static adapter plus relative paths plus hash routing is a less-trodden configuration. Thinner library choice for sheets and canvas. |
| SolidStart 2.2 / Solid 2.0 | Best raw update performance. | Solid 2.0 is a new major, the ecosystem is the smallest, and agent reliability is the lowest. |

Performance is not the constraint here (about 60 beds and a few hundred glyphs), so reliability of agent output decides it.

**TypeScript 7.1.2** is the current `latest` (the native compiler line). It type-checked the smoke project without changes. The catch: **typescript-eslint 8.77.0 declares `typescript >=4.8.4 <6.1.0`** [verified, npm peerDependencies], so ESLint with type-aware rules cannot be used with TS 7 yet. That drives the lint choice in section 6 (Biome). If the team prefers ESLint, pin TypeScript 6.0.3 instead.

**Routing:** `react-router` 8.5.5 using `HashRouter` (export confirmed present). Hash routing is required because neither GitHub Pages nor raw.githack.com can rewrite deep links to `index.html`. Runner-up: `wouter` 3.13.0 with its hash location hook.

**PWA:** `vite-plugin-pwa` 2.0.0 (Oct 2026; Vite 8 peer support was added in 1.3.0; depends on Workbox 7.4.1) [verified]. Use `registerType: 'prompt'`, `generateSW`, relative `start_url: './'` and `scope: './'`. Release notes: https://github.com/vite-pwa/vite-plugin-pwa/releases

**Vite config essentials**

```ts
export default defineConfig({
  base: './',                       // relative URLs: works at /repo/, /repo/pr-preview/pr-12/, githack, tailnet root
  plugins: [react(), tailwindcss(), VitePWA({
    registerType: 'prompt',
    manifest: { start_url: './', scope: './', display: 'standalone', /* … */ },
    workbox: { navigateFallback: 'index.html', cleanupOutdatedCaches: true },
  })],
});
```

Vite documents `base: './'` for "if you don't know the base path in advance" (https://vite.dev/guide/build#relative-base). Rules for agents: never write a root-absolute URL (`/icons/x.png`); import assets or build from `import.meta.env.BASE_URL`.

**Exact versions**

| Package | Version |
|---|---|
| node (CI) | 24.x LTS (smoke-tested on 22.24.0; vitest 5 needs ≥22.12, react-router 8 needs ≥22.22) |
| typescript | 7.1.2 |
| vite | 8.4.5 |
| @vitejs/plugin-react | 6.4.0 |
| react / react-dom | 19.3.1 |
| @types/react / @types/react-dom | 19.3.4 / 19.3.0 |
| react-router | 8.5.5 |
| vite-plugin-pwa / workbox-window | 2.0.0 / 7.4.1 |
| vitest / @vitest/coverage-v8 | 5.1.2 |
| @playwright/test | 1.66.1 |
| @testing-library/react / dom | 16.3.3 / 10.4.2 |

---

## 2. Plot editor rendering

**Pick: React-managed SVG with an imperative camera. Runner-up: Canvas 2D via Konva 10.14.0 + react-konva 19.3.2.**

| Option | Verdict |
|---|---|
| **SVG (React)** | Chosen. The scene is small (roughly 1,000–2,000 nodes worst case). Vector output stays crisp at any zoom, hit-testing and events are native, every bed can carry an accessible name and be found by a Playwright locator, and agents write SVG reliably. |
| Konva / react-konva | Runner-up. Good drag handles and hit-testing, but output is a bitmap that must be redrawn at each zoom level, there is no DOM for accessibility or simple test selectors, and Konva's own tips warn about layer count and retina scaling costs on mobile (https://konvajs.org/docs/performance/All_Performance_Tips.html). |
| PixiJS 8.24.0 (WebGL) | Overkill for this element count; text, accessibility and testing all need extra work. |
| tldraw 5.7.0 | Rejected. The licence is not MIT (`SEE LICENSE IN LICENSE.md`), and the SDK needs a licence key in production; the free hobby key adds a "made with tldraw" watermark (https://tldraw.dev/sdk-features/license-key). It is also a whiteboard, not a to-scale plan editor. |
| Fully custom canvas | No benefit over SVG at this scale. |

**Known SVG weak points on iOS Safari, and the rules that avoid them**

Practitioner reports (not controlled benchmarks) say WebKit re-rasterises SVG `<pattern>` fills and everything in view on each pan/zoom step, and that SVG `<filter>` and per-node `drop-shadow()` are slow (https://github.com/andreabuttarelli/feega/pull/553, https://codepen.io/tigt/post/improving-svg-rendering-performance). So:

1. **No SVG `<filter>` in the live scene.** Shadows and soft edges are drawn as extra shapes or gradients.
2. **Textures are pre-made tiles** (soil, mulch, grass, paving as small WebP/PNG tiles referenced by `<pattern><image>`), limited to bed fills. Keep a flat-colour fallback behind a `textures: off` setting.
3. **Camera moves do not go through React.** During a gesture, write the transform straight to the camera `<g>` in a `requestAnimationFrame` callback; commit to the store when the gesture ends.
4. **Level of detail.** Below a zoom threshold, plant glyphs collapse to a per-bed summary. Glyphs are `<use href="#sym-…">` instances of shared `<symbol>`s.
5. **Keep the renderer swappable.** A pure function turns domain records into a flat `SceneNode[]`; the SVG components only draw that list. If profiling on the real iPhone shows sustained frame drops, a Konva renderer can consume the same list.

Rule 5 matters because the iOS evidence is anecdotal. Budget an early spike: 60 beds, 400 glyphs, textures on, measured on the owner's phone through a PR preview.

**Gestures: native Pointer Events in a small, pure camera module. Runner-up: @use-gesture/react 10.3.1.**

- `@use-gesture/react` installs fine with React 19.3 but its last release was March 2024 [verified, npm], so it is effectively frozen.
- `react-zoom-pan-pinch` 4.4.0 and `panzoom` 9.4.4 transform a DOM wrapper with CSS, which fights an editor that also needs drag handles in world coordinates.
- `d3-zoom` 3.0.1 is solid but brings d3-selection's event model into React.
- A custom module is about 150 lines: track up to two pointers, compute pan and zoom about the pinch midpoint, add wheel/trackpad zoom. Its maths (`applyPinch(camera, before, after)`) is pure and unit-testable. Set `touch-action: none` on the editor surface and call `preventDefault()` on Safari's `gesturestart` so the page itself never zooms [unverified detail, standard practice].

**Coordinate system and scene graph**

- **World units: integer centimetres.** Whole numbers avoid float drift and compare cleanly in tests; display formats to metres. Origin is the plot's top-left corner, x to the right, y down, matching SVG. The plot record stores `northBearingDeg` for sun and shade.
- **Camera:** `{ x, y, zoom }` where `zoom` is CSS pixels per centimetre. `screen = (world − camera) × zoom`. Conversion helpers live in `domain/geometry` and are the only place the maths is written.
- **Shapes:** `rect | polygon | circle | path`, each with `x, y, rotationDeg` about its centre and a `z` order. Snap grid 5 cm by default, 1 cm with a modifier.
- **Layers, bottom to top:** ground and plot boundary → paths → beds → structures (shed, greenhouse, water butts, compost) → trees and root/shade influence zones → plantings and glyphs → overlays (moisture heat map, rotation colours) → selection handles and guides → screen-space HUD (not zoomed).
- **Handles** are drawn in world space but sized by `1/zoom` so touch targets stay at least 44 px.
- **Accessibility:** each bed is a focusable `<g role="button" aria-label="Bed 4, onions, dry">`, and a list view of the same data is always available as the non-visual equivalent.

---

## 3. Local-first storage

**Pick: Dexie 4.4.7 on IndexedDB (+ dexie-react-hooks 4.4.0). Runner-up: SQLite WASM (`@sqlite.org/sqlite-wasm` 3.55.0) on OPFS.**

| Option | Verdict |
|---|---|
| **Dexie 4** | Chosen. Mature, tiny, versioned schema migrations, and `liveQuery` re-runs queries when relevant rows change, including changes from other tabs (https://dexie.org/docs/Tutorial/React). Works everywhere IndexedDB does, with no workers or special headers. |
| idb 8.0.4 | Fine but lower level: no live queries, hand-written migrations. |
| SQLite WASM + OPFS | Real SQL, but it needs a worker, and the standard OPFS VFS needs SharedArrayBuffer, which needs COOP/COEP headers that GitHub Pages cannot set [unverified, from general knowledge; searches returned only 2023–24 material on iOS behaviour]. Too much risk for week one. |
| CRDT and sync engines (Automerge 3.6, Yjs, Jazz 2.0 beta, TinyBase 10, RxDB 17, PowerSync, ElectricSQL, Triplit, Evolu, InstantDB) | Built for multi-user concurrent editing or hosted backends. One person on two devices rarely edits the same record offline on both. Several are beta, stale (Triplit client last published Jul 2025) or need a hosted service. |
| Dexie Cloud | Closest fit and the upgrade path if hand-rolled sync disappoints, but self-hosting terms are unverified. |
| PouchDB 9 / CouchDB | Proven replication, but PouchDB's last release was Oct 2025 and it would replace Dexie entirely. |

**Data shape: plain records with sync metadata, not full event sourcing.** Event sourcing makes every read a projection and every agent's feature harder. Instead, mutable entities are ordinary rows, and facts that are naturally events (waterings, rainfall days, harvests, observations, soil amendments) are append-only tables. That gives the history the app needs without a replay engine.

Every synced row carries:

```ts
interface SyncMeta {
  id: string;          // UUIDv7 (uuid 14.0.3, `v7()`): time-ordered, safe to create offline
  createdAt: number;   // epoch ms
  updatedAt: number;   // epoch ms, bumped on every write
  deletedAt: number | null; // tombstone; rows are never hard-deleted before sync confirms
  rev: number;         // local write counter, used as a tie-breaker
}
```

All writes go through one repository layer (`db/repo.ts`) that stamps these fields and appends the row key to an `outbox` table. Agents never call `db.table.put` directly; a lint rule or review check enforces it.

**Migrations:** Dexie `version(n).stores().upgrade()`; one file per version, append-only, with a test that upgrades a fixture of every earlier version.

**Backup:** JSON export and import from day one, validated with Zod 4.6.7, carrying `schemaVersion`. Offer the Web Share sheet so the file can go to Files or email from the phone. Show "last backup: N days ago" and nudge weekly. Export is also how data moves between origins (see section 9).

**Durability:** call `navigator.storage.persist()` on each launch and show the result in Settings. WebKit grants it by heuristic, one example being that the site is opened as a Home Screen web app; persistent origins are excluded from eviction; IndexedDB, Cache API and service-worker data are all covered by the policy (https://webkit.org/blog/14403/updates-to-storage-policy/). Reports conflict on whether data in an installed web app is ever cleared after inactivity (https://bugs.webkit.org/show_bug.cgi?id=237350), so treat export and later sync as the real safety net.

**Later sync design (week two): tiny Hono 5.0.5 server + SQLite, last-write-wins per record.**

- Server tables: `records(collection, id, json, updatedAt, deletedAt, serverSeq)` and a monotonically increasing `serverSeq`.
- `POST /api/sync/push { deviceId, changes[] }`: for each change, accept it if its `updatedAt` is newer than the stored row (tie broken by `deviceId`), then assign a new `serverSeq`.
- `GET /api/sync/pull?since=<serverSeq>`: returns rows with a higher `serverSeq`. The client applies them through the repository with outbox writes suppressed, then stores the new cursor.
- Append-only tables never conflict; they merge by id.
- Trigger on app start, on regaining connectivity, and after writes (debounced). Authentication is the tailnet itself plus a shared token header.
- The same server serves the static `dist/`, so one process gives one HTTPS origin.

Last-write-wins per record loses a field-level edit only when the same record is changed offline on both devices before either syncs, which is acceptable for one user. If it proves otherwise, move to per-field timestamps without changing ids or tables.

---

## 4. State management and domain logic

**Pick: Dexie `useLiveQuery` for persisted data + Zustand 5.1.1 for transient UI state. Runner-up: Jotai 3.1.1.**

- **Persisted data has one source of truth: the database.** Components read with `useLiveQuery`; writes go through the repository. No copy of persisted data is held in a store, which removes a whole class of sync bugs.
- **Zustand** holds what should not be persisted on every frame: camera, selection, active tool, in-progress drag geometry, open sheet. A drag commits one write on pointer-up.
- **TanStack Query is not needed.** The only remote call is Open-Meteo; a small `services/weather.ts` fetches, validates with Zod and writes daily rows into Dexie, and the UI reads them like any other table.

**Domain core: pure TypeScript, no React, no Dexie, no `Date.now()`, no `fetch`.**

```
src/domain/
  geometry/   areas, overlaps, world↔screen, snapping
  water/      daily soil-water balance per bed: rain + irrigation − ET0×crop factor − tree-root draw
  schedule/   sow indoors / harden off / plant out / direct sow / harvest windows from frost dates
  rotation/   crop-family history per bed, rule checks
  spacing/    plants per bed from spacing rules
  suggest/    "what to do this week" from the modules above
```

Each function takes plain data and an explicit `today` and returns plain data. That makes every module a separate unit-test target that a single agent can own, and lets the suggestion engine be tested with fixed fixtures. Dates are ISO `YYYY-MM-DD` strings in Europe/London for day-level facts and epoch milliseconds for timestamps; `date-fns` 4.4.0 covers arithmetic.

Open-Meteo provides `precipitation_sum`, `et0_fao_evapotranspiration` (FAO-56), soil moisture layers and `past_days` up to 92, with no key for non-commercial use (https://open-meteo.com/en/docs). CORS is open: a live response returned `access-control-allow-origin: *` [verified]. The same test call from a shared cloud IP returned HTTP 429 "Daily API request limit exceeded", so cache results in Dexie, fetch at most a few times a day, and handle 429 gracefully. Check https://open-meteo.com/en/licence for attribution wording.

---

## 5. Styling and design system

**Styling pick: Tailwind CSS 4.3.5 (`@tailwindcss/vite` 4.3.5) with design tokens as CSS variables in `@theme`. Runner-up: CSS Modules.**
Tailwind keeps styles next to markup, so parallel agents do not collide in shared stylesheets, and agents know it well. Tokens (colour, radius, spacing, type scale, elevation, motion durations) live in one `ui/tokens.css`; components may only use tokens. vanilla-extract 1.21.3 gives typed tokens but adds a build step and is less familiar to agents.

**Components pick: Base UI 1.10.0 (`@base-ui/react`). Runner-up: Radix (`radix-ui` 1.9.1) + react-modal-sheet 5.7.1.**
Base UI is stable (1.x, published Dec 2026) and includes a **Drawer** with snap points, swipe-to-dismiss, nested drawers and a non-modal mode, which is exactly the phone bottom-sheet pattern for bed details over the map (https://base-ui.com/react/components/drawer). Whether Drawer still carries a preview label is unconfirmed: a third-party mirror said so, while the official page shows no such notice. **Vaul is out:** its README says "This repo is unmaintained" (https://github.com/emilkowalski/vaul); last publish Dec 2024. React Aria Components 1.23.0 and Ark UI 5.40.3 are healthy alternatives with heavier APIs.

**Animation:** Motion 15.0.3 (`motion/react`) for sheets, list reordering and shared-element transitions; plain CSS transitions for hover and press. Respect `prefers-reduced-motion`.

**Icons:** Lucide (`lucide-react` 1.96.0) for interface icons. Crop and structure illustrations are a custom SVG symbol set in `src/assets/glyphs/`, one file per crop, so they can be drawn in parallel. Phosphor's React package was last published May 2025.

**Mobile rules:** 44 px minimum touch targets, `env(safe-area-inset-*)` padding, `100dvh` not `100vh`, inputs at 16 px or larger to stop iOS zooming on focus, bottom tab bar plus sheets rather than modals.

---

## 6. Testing and CI for autonomous agents

**Tools**

| Purpose | Pick | Note |
|---|---|---|
| Unit and component | Vitest 5.1.2, happy-dom 21.0.4, Testing Library 16.3.3, fake-indexeddb 6.2.9 | Domain modules need no DOM environment at all. |
| End to end | Playwright 1.66.1, projects `iPhone` (WebKit) and `Pixel` (Chromium) | Build, then test `vite preview` served **under a sub-path** to catch base-path bugs. |
| Lint and format | **Biome 2.6.12** | One fast tool, no dependency on the TypeScript API, so TS 7 is fine. Runner-up: ESLint 10.17.0 + typescript-eslint 8.77.0 with TypeScript pinned to 6.0.3. |
| Types | `tsc --noEmit` (7.1.2), `strict`, `noUncheckedIndexedAccess` | |

Screenshots: Playwright captures key screens at phone size on every PR and uploads them as an artifact, so reviewing agents can look at the result. Use `toHaveScreenshot` only for a few stable screens, with baselines generated in CI (Linux), because rendering differs between operating systems.

Limits to be honest about: Playwright's WebKit build is not iOS Safari, and multi-touch pinch can only be simulated by dispatching synthetic events (https://playwright.dev/docs/touch-events). Pinch smoothness and install behaviour must be checked on the real phone through the PR preview link. The pure camera maths is unit-tested instead.

**Repository settings required**

1. Settings → Actions → General → Workflow permissions: **Read and write**.
2. Settings → Pages → Source: **Deploy from a branch**, `gh-pages`, `/ (root)`. The "GitHub Actions" source does not work with branch-based PR previews (https://github.com/rossjrw/pr-preview-action).
3. Branch protection on `main`: require the `ci` check; allow squash merges; enable auto-merge so agents can queue merges.
4. Commit an empty `public/.nojekyll` so Pages serves files untouched.

Previews from forks are unsupported by the action, which is fine because all agents push branches to the same repo.

**`.github/workflows/ci.yml`**

```yaml
name: ci
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npx biome ci .
      - run: npx tsc --noEmit
      - run: npx vitest run --coverage
      - run: npm run build
      - run: npx playwright install --with-deps chromium webkit
      - run: npx playwright test
      - uses: actions/upload-artifact@v7   # major tag unverified; check before use
        if: always()
        with: { name: playwright-report, path: playwright-report/ }
```

**`.github/workflows/deploy.yml`** (main → root of `gh-pages`, keeping previews)

```yaml
name: deploy
on:
  push:
    branches: [main]
permissions:
  contents: write
concurrency:
  group: gh-pages-write        # shared with preview.yml so pushes never race
  cancel-in-progress: false
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 24, cache: npm }
      - run: npm ci && npm run build
      - uses: JamesIves/github-pages-deploy-action@v4   # version tag unverified
        with:
          branch: gh-pages
          folder: dist
          clean-exclude: pr-preview/
          force: false
```

The `clean-exclude` and `force: false` settings are the combination the preview action's README prescribes so that a main deploy does not delete previews. Alternative: `peaceiris/actions-gh-pages@v4` (latest v4.1.0) with `keep_files: true` [option name unverified], at the cost of old hashed assets accumulating.

**`.github/workflows/preview.yml`** (each PR at `…/pr-preview/pr-<n>/`)

```yaml
name: preview
on:
  pull_request:
    types: [opened, reopened, synchronize, closed]
permissions:
  contents: write
  pull-requests: write
concurrency:
  group: gh-pages-write
  cancel-in-progress: false
jobs:
  preview:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        if: github.event.action != 'closed'
        with: { node-version: 24, cache: npm }
      - if: github.event.action != 'closed'
        run: npm ci && npm run build
        env:
          VITE_DB_NAMESPACE: pr-${{ github.event.number }}   # isolate preview data, see §9
      - uses: rossjrw/pr-preview-action@v1    # latest v1.8.2; QR code in the PR comment is on by default
        with:
          source-dir: dist
          preview-branch: gh-pages
          umbrella-dir: pr-preview
```

Verified action tags: `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0, `peaceiris/actions-gh-pages` v4.1.0, `rossjrw/pr-preview-action` v1.8.2. The shared concurrency group is this document's recommendation, not something the action's README specifies.

---

## 7. Self-hosting over Tailscale

Service workers and install need a secure context, so the tailnet origin must be HTTPS.

1. In the Tailscale admin console, DNS page: enable **MagicDNS**, then **HTTPS Certificates**. Machine names are published in the public certificate transparency log, so pick an unrevealing machine name (https://tailscale.com/docs/how-to/set-up-https-certificates).
2. Run the app server (Hono serving `dist/` and `/api/sync`) on the home machine, say on port 8787.
3. `tailscale serve --bg 8787` proxies it at `https://<machine>.<tailnet>.ts.net`, terminates TLS with an auto-provisioned certificate, and survives reboots (https://tailscale.com/kb/1242/tailscale-serve). `tailscale serve status` shows it; `tailscale serve reset` clears it.

Serving a directory directly (`sudo tailscale serve /path`) works for a static-only stopgap but needs root and is unavailable in the sandboxed macOS app, so proxying a port is the better default.

**Docker Compose option** [unverified in detail]: one `app` container (Node 24, Hono, SQLite file on a named volume) publishing 8787 to localhost only, with Tailscale running on the host as above. A Tailscale sidecar container with a serve config file is possible but adds moving parts for no gain on a single home machine.

Because the tailnet URL is a new origin, the phone starts with an empty database there: export from the GitHub Pages copy and import, or let the first sync pull from the server after the laptop has pushed.

---

## 8. Repository layout and conventions

```
src/
  app/            shell, routes, providers, tab bar          (owned by one "shell" thread)
  domain/         pure TS: geometry, water, schedule, rotation, spacing, suggest
  db/             schema.ts, migrations/NNN-*.ts, repo.ts, export.ts
  data/crops/     one file per crop: carrot.ts, leek.ts …    (typed with domain/crop.ts)
  data/varieties/ one file per crop
  services/       weather.ts (Open-Meteo), sync.ts (later)
  ui/             tokens.css, primitives (Button, Sheet, Chip …)
  features/
    plot-editor/  canvas, camera, tools
    beds/  plantings/  watering/  calendar/  rotation/  journal/  settings/
  assets/glyphs/  one SVG per crop or structure
e2e/              Playwright specs, one per feature
server/           added in week two (Hono + SQLite)
docs/             research, ADRs
```

Conventions that keep parallel agents from colliding:

- **One file per crop, per migration, per glyph, per route module.** Registries are built with `import.meta.glob`, so adding an item never edits a shared index file.
- **Dependency direction is one-way:** `features → ui, domain, db, services`; `domain` imports nothing outside itself; features never import each other. Shared needs move down into `domain` or `ui` in their own PR.
- **Shared contracts first.** `domain/types.ts`, `db/schema.ts` and `ui/tokens.css` are changed only in small dedicated PRs that merge before dependent work.
- **Dependencies are pre-installed in the scaffold.** Adding a package needs its own PR, because `package-lock.json` is the most likely conflict.
- **Small PRs, squash-merged, rebased on `main` before merge.**

**`CLAUDE.md` / `AGENTS.md` should state:**

1. Commands: `npm run dev | build | test | e2e | check` (`check` = biome + tsc + vitest), and that all must pass before opening a PR.
2. The pinned versions from this document, with a warning that they are newer than most training data: read the installed package's types or docs rather than guessing an API.
3. Hard rules: relative URLs only; hash routes only; integer centimetres in world space; all writes through `db/repo.ts`; no SVG filters in the scene; domain code is pure and takes `today` as an argument; no new dependencies without a dedicated PR; tokens only, no raw colour values.
4. Mobile rules from section 5, and "every feature works one-handed at 390 px wide".
5. Test expectations: unit tests for every domain function, one Playwright path per feature, a migration test for every schema change.
6. Folder ownership and the dependency-direction rule.
7. UK English copy; metric units; dates as `YYYY-MM-DD` internally.

---

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| **iOS deletes local data** (inactivity or storage pressure; reports conflict for installed web apps) | Install to the Home Screen early, call `persist()` each launch and surface the result, weekly export nudge, sync in week two. |
| **Home Screen app and Safari tab keep separate storage on iOS** [unverified] | Tell the owner to pick one (the installed app) and move data by export/import. |
| **raw.githack.com shares one origin across every project it serves.** IndexedDB there is readable by any other page on that host, and it shows a confirmation page before HTML loads (https://raw.githack.com/). Branch URLs are cached for minutes, up to an hour under load. | Treat githack as a look-only preview: detect the hostname, **do not register the service worker**, show a "demo data, not saved permanently" banner, and offer export. Enable GitHub Pages as soon as possible. Service-worker behaviour on githack was not tested. |
| **PR previews share the github.io origin with the real app**, so a preview with a new migration could upgrade the owner's real database | Preview builds set `VITE_DB_NAMESPACE`, giving a separate database name; previews seed demo data. Service-worker scopes are already separate because each preview lives in its own folder. |
| **Stale app after deploy.** GitHub Pages serves everything with `cache-control: max-age=600` [verified by header] and the service worker precaches the shell. | `registerType: 'prompt'` with a visible "Update available" toast, check for updates on launch and on return to foreground, `cleanupOutdatedCaches`, and show the build commit and time in Settings so the owner can confirm what is running. |
| **Base-path bugs** (absolute URLs break under `/repo/` and `/repo/pr-preview/pr-N/`) | `base: './'`, hash routing, relative manifest, a Biome/grep check that fails on `"/assets` or `href="/"`, and Playwright running against a nested sub-path. |
| **SVG slowness on the real iPhone** | Rules in section 2, an early on-device spike, and the swappable scene list with Konva as fallback. |
| **Toolchain is newer than agents' training data** (TS 7, Vite 8, React Router 8, Vitest 5, Zod 4, Tailwind 4, Base UI 1.x) | Pin exact versions, ship a working scaffold with one example of each pattern, and tell agents to read installed types. |
| **typescript-eslint incompatible with TS 7** | Biome; or pin TS 6.0.3 if ESLint is wanted. |
| **Open-Meteo rate limiting (429 seen from a shared IP)** | Cache in Dexie, at most a few fetches a day, back off on 429, show data age. |
| **Concurrent pushes to `gh-pages`** | One shared concurrency group across deploy and preview workflows. |
| **Origin changes lose data** (githack → github.io → tailnet) | Export/import from day one; first sync pulls from the server. |

---

## Recommended stack

| Area | Pick (version) | Runner-up |
|---|---|---|
| Language | TypeScript 7.1.2 | TypeScript 6.0.3 (if ESLint is required) |
| Build | Vite 8.4.5 + @vitejs/plugin-react 6.4.0, `base: './'` | — |
| Framework | React 19.3.1 SPA | SvelteKit 3.7.0 static |
| Router | react-router 8.5.5 `HashRouter` | wouter 3.13.0 |
| PWA | vite-plugin-pwa 2.0.0 (Workbox 7.4.1), prompt-to-update | hand-written service worker |
| Plot rendering | React-managed SVG, imperative camera, integer-centimetre world | Konva 10.14.0 + react-konva 19.3.2 |
| Gestures | Native Pointer Events in a pure camera module | @use-gesture/react 10.3.1 |
| Storage | Dexie 4.4.7 + dexie-react-hooks 4.4.0 | @sqlite.org/sqlite-wasm 3.55.0 on OPFS |
| Ids and validation | uuid 14.0.3 (v7), Zod 4.6.7 | — |
| Sync (week two) | Hono 5.0.5 + SQLite, last-write-wins per record, outbox + server sequence | Dexie Cloud |
| State | `useLiveQuery` + Zustand 5.1.1 | Jotai 3.1.1 |
| Styling | Tailwind CSS 4.3.5 with CSS-variable tokens | CSS Modules |
| Components | Base UI 1.10.0 (Drawer for bottom sheets) | radix-ui 1.9.1 + react-modal-sheet 5.7.1 |
| Animation | Motion 15.0.3 | CSS transitions only |
| Icons | lucide-react 1.96.0 + custom crop glyphs | @phosphor-icons/react 2.1.10 |
| Dates | ISO strings + date-fns 4.4.0 | temporal-polyfill 1.0.9 |
| Unit tests | Vitest 5.1.2, happy-dom 21.0.4, Testing Library 16.3.3, fake-indexeddb 6.2.9 | jsdom 31.3.0 |
| End-to-end | Playwright 1.66.1 (WebKit iPhone + Chromium Pixel) | — |
| Lint and format | Biome 2.6.12 | ESLint 10.17.0 + typescript-eslint 8.77.0 |
| CI and deploy | GitHub Actions; main → `gh-pages` root; rossjrw/pr-preview-action v1.8.2 for per-PR previews | peaceiris/actions-gh-pages v4.1.0 |
| Self-hosting | Hono on the home machine + `tailscale serve --bg <port>` | Docker Compose with host Tailscale |

## Sources

- npm registry (`npm view`), 23 Dec 2026, for all versions, peer dependencies and publish dates
- Vite build guide, relative base: https://vite.dev/guide/build#relative-base
- vite-plugin-pwa releases: https://github.com/vite-pwa/vite-plugin-pwa/releases
- tldraw licence key: https://tldraw.dev/sdk-features/license-key and https://tldraw.dev/pricing
- Konva performance tips: https://konvajs.org/docs/performance/All_Performance_Tips.html
- Safari SVG pan/zoom report: https://github.com/andreabuttarelli/feega/pull/553
- SVG runtime performance notes: https://codepen.io/tigt/post/improving-svg-rendering-performance
- Dexie React tutorial: https://dexie.org/docs/Tutorial/React
- WebKit storage policy: https://webkit.org/blog/14403/updates-to-storage-policy/
- WebKit bug on Home Screen app data deletion: https://bugs.webkit.org/show_bug.cgi?id=237350
- Open-Meteo API docs: https://open-meteo.com/en/docs
- Base UI Drawer: https://base-ui.com/react/components/drawer
- Vaul repository (unmaintained notice): https://github.com/emilkowalski/vaul
- Playwright touch events: https://playwright.dev/docs/touch-events
- rossjrw/pr-preview-action: https://github.com/rossjrw/pr-preview-action and https://github.com/rossjrw/pr-preview-action/releases
- peaceiris/actions-gh-pages releases: https://github.com/peaceiris/actions-gh-pages/releases
- actions/checkout releases: https://github.com/actions/checkout/releases
- actions/setup-node releases: https://github.com/actions/setup-node/releases
- raw.githack.com: https://raw.githack.com/
- Tailscale Serve CLI: https://tailscale.com/kb/1242/tailscale-serve
- Tailscale HTTPS certificates: https://tailscale.com/docs/how-to/set-up-https-certificates
