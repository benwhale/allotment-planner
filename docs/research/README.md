# Research

Five research passes were run on 23 Dec 2026. Each file ends with "Implications for our design" and marks what could not be verified. The decisions taken from them are in the numbered documents one level up; where a research file and a decision document disagree, the decision document wins.

| File | Headline findings |
|---|---|
| [01 Existing tools and pain points](01-existing-tools-and-pain-points.md) | GrowVeg is the functional benchmark but is weak on phones and subscription-only. No tool joins an accurate map with per-bed operating state. Nothing models tree-root competition or soil amendments as data. Top complaints: clunky phone map editing, subscriptions and lock-in, plans that do not re-flow from what happened, rain-blind watering reminders, task overload, US-centric dates. |
| [02 Horticulture and crop data](02-horticulture-knowledge-and-crop-data.md) | Model each planting as a chain of events anchored to frost dates and soil temperature. Rotation as history-based warnings with disease-specific gaps. Bed condition as a dated ledger with rules. Only three companion-planting effects have evidence. No open UK crop dataset exists (OpenFarm closed in 2025), so hand-curate about 100 crops with sources. Includes a schema, a 103-crop list and 15 worked records. |
| [03 Weather, water and frost](03-weather-water-and-frost.md) | Open-Meteo alone covers rain, evapotranspiration, forecast, soil temperature and 30-year history, keyless and callable from the browser. A per-bed daily water "bucket" from FAO-56 with default tables. A root-disc model for trees and a strip model for hedges. Frost dates computed from local history as median and 90%-safe dates. Hutton criteria for blight. Water-butt yield and level. |
| [04 UX and visual design](04-ux-and-visual-design.md) | Separate View and Edit modes, select-then-drag, 44 px handles, snapping, numeric entry, undo, three-height bottom sheet. Four tabs. Week-snapping season scrubber. "Living Plot" art direction with procedural plant glyphs. Double-encoded overlays. iOS PWA constraints. |
| [05 Technical architecture](05-technical-architecture.md) | React, Vite, TypeScript, Dexie, SVG map with an imperative camera, Biome, Vitest, Playwright; versions checked on npm and smoke-tested. Deploy to a `gh-pages` branch with per-PR previews. Later sync by a small Hono and SQLite server over Tailscale. |

## Where the decisions differ from a research file

- **Storage in week one.** Research 04 recommends a server as the source of truth because of Safari storage eviction. Until the owner can self-host, the app is local-first with export, an install coach and backup nudges; the sync server follows in Release 3 (architecture §7 and §8).
- **Look, icons and fonts.** Research 04 recommended the first "Living Plot" look: parchment and ink, Fraunces with Inter or Figtree, and Phosphor icons. The first design took Fraunces with Figtree, and Lucide, which research 05 had smoke-tested in the stack. [Research 13](13-visual-identity.md) found that look to be Claude's documented default and unfit for sunlight, and replaced it: flat inks on white, Besley with Fira Sans, names on plates, and our own icons for the app's actions. The decision is 02 §5.
- **Event sourcing.** Research 03 suggests replaying events for state; research 05 warns against full event sourcing. We store plain records plus append-only fact tables and compute derived state with pure functions.

## Known gaps to close during the build

- Frost statistics were verified on NASA POWER and Open-Meteo data for a Midlands location, not for the owner's; the app computes them for the real location at first run. (Package D2 checked the live Open-Meteo requests, which a shared quota had blocked during the research.)
- Reddit and the main UK allotment forums could not be fetched; forum pain points are at search-snippet level.
- Crop values marked ‡ and parameters marked ⚠️ in the research are from general knowledge and need a source or an "unreviewed" flag (package C1).
- SVG pan and zoom smoothness on a real iPhone is unproven; package P1 includes an on-device check.
