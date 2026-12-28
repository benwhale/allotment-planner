# Allotment Planner

A personal, phone-first web app for planning and running a UK allotment plot: a to-scale illustrated map, per-bed watering state driven by local weather and nearby trees, bed condition and rotation history, frost-anchored sowing and planting schedules with succession, problem alerts and suggestions.

Status: being built. The plan lives in [`docs/`](docs/README.md).

- The app, look only (data there is temporary): https://raw.githack.com/benwhale/allotment-planner/gh-pages/index.html
- The app, installable, once GitHub Pages is turned on: https://benwhale.github.io/allotment-planner/
- Design concept: https://raw.githack.com/benwhale/allotment-planner/gh-pages/design/concept.html
- Working rules for contributors and agents: [`CLAUDE.md`](CLAUDE.md)

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).

## Run it

Needs Node 22.12 or newer.

```
npm ci
npm run dev      # local dev server
npm run check    # lint, types, unit tests
npm run e2e      # phone-size browser tests against a real build
npm run validate # all of these in a clean folder, with the latest main; with a PR's number on GitHub, as before every merge
```

Every push to `main` is published to the `gh-pages` branch once its types, unit tests and build are in order, and every pull request gets its own preview there with a separate database.
