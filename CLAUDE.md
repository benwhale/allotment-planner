# Working rules for this repository

This is a personal, phone-first allotment planner built by several AI threads in parallel. Read these before writing code:

1. `docs/01-product-scope.md`: what we are building, principles, and the requirement ids (R1 to R33).
2. `docs/02-design.md`: screens, flows, tokens, art direction. For any screen work read §5 first: the seven rules, the components and the defaults we refuse.
3. `docs/03-architecture.md`: stack, folder layout, **the data model contract**, domain modules.
4. `docs/04-build-plan.md`: your package, its folders, its acceptance criteria, and the review and merge protocol.

`docs/research/` holds the evidence. Look there for formulas, parameter tables and sources before inventing numbers.

## Commands

- `npm run dev`: local dev server
- `npm run check`: Biome, `tsc --noEmit`, Vitest. Run it before every push.
- `npm run e2e`: Playwright on the iPhone and Pixel projects. Pass `--trace off` unless debugging. Run single files with it while you work on them. For all of them use `validate`, which is many times faster.
- `npm run validate -- <number of the PR>`: all of it, on the PR merged with the latest `main`, on 19 of GitHub's machines at once. It takes about two minutes, or longer when GitHub is busy, so allow it ten, and posts the result on the PR. Nothing starts it by itself, and nothing is merged without it (`docs/04-build-plan.md` section 2.2). With `--here` it runs on your own machine instead, in about twenty minutes.
- `scripts/get-webkit.sh`: once per cloud sandbox, gets the browser of the iPhone project.
- `npm run build`: production build into `dist/`
- `npm run preview`: serves the build under `/allotment-planner/`, as GitHub Pages does
- `npm run format`: fixes formatting and import order
- `npm run privacy`: looks for coordinates, postcodes and denylisted terms. Run it before every push, because what is pushed is public.

## Hard rules

- **Privacy.** This repository is public. Never commit the owner's site name, town, postcode, coordinates or photos. Location lives only in the app's storage. Test fixtures use made-up places.
- **Stay in your package's folders.** Features never import each other. Shared needs move down into `domain`, `ui` or `art` in their own PR.
- **Contract changes first.** `src/domain/types.ts`, `src/db/schema.ts`, `src/ui/tokens.css` and `package.json` change only in small dedicated PRs, with a migration and migration test for any schema change.
- **Domain code is pure.** No DOM, no database, no `Date.now()`; take `today` and data as arguments. Every domain function has unit tests.
- **All writes go through `src/db/repo.ts`.** Derived state (water, tasks, warnings) is computed, never stored.
- **World units are integer centimetres.** Dates are `YYYY-MM-DD` strings in the plot's time zone.
- **Works under any sub-path.** Relative asset URLs and hash routes only.
- **Tokens only.** No raw colour values or one-off font sizes in features. No SVG `<filter>` in the map scene.
- **Print, not glass.** The look is flat ink on white (`docs/02-design.md` §5). Build screens from the kit in `src/ui/` and from nothing else. The kit carries the look as labels, stamps, blocks, ruled sections and rows, and the app's own icons are in `src/ui/icons`. A screen never draws its own pills, cards, soft shadows, gradients, grey text, tints as states, emoji, or text on a texture, and `src/test/look.test.ts` fails on the ones a machine can spot. If the kit lacks a shape, add it to the kit in its own PR. Before a screen goes up for review, look at its screenshots beside §5.5.
- **Phone first.** Every flow works one-handed at 390 px wide, offline, in the light, dark and Bright sun themes, with targets of at least 48 px. On a computer the same screens stand side by side (`docs/02-design.md` §2). Every drag has a button alternative. Nothing is shown by colour alone.
- **Explain everything.** Recommendations and warnings carry structured reasons that the UI turns into a sentence.
- **Versions are newer than your training data.** Read the installed package's types or docs instead of guessing an API. Do not add a dependency outside a dedicated PR.
- **Crop data is our own wording**, checked against a named source whose URL goes in `sources`. Unchecked values are marked `quality: 'unreviewed'`. Never copy text from the RHS or other copyrighted sources.
- **Copy** is plain UK English in sentence case, metric units, and says "about" for estimates.

## Pull requests

- Small PRs, rebased on `main`, squash-merged.
- The description lists the requirement ids delivered, the package's acceptance criteria with evidence, phone-size screenshots for anything visible, and the preview link.
- The author never reviews their own PR. A feature gets one full review by an independent agent with fresh context, then a short check of the fixes. A small tweak gets none, only the tests (see `docs/04-build-plan.md` section 2.2).
- Never skip or disable a test to get a green check.
- If these docs are wrong, fix them in the same PR.
