import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { type Art, splitArt } from '../src/art/core/art';
import { type Glyph, STAGES, type Stage, stageName, weightForPixels } from '../src/art/core/glyph';
import { artMarkup, pathAttrs } from '../src/art/core/svg';
import { GLYPH_VARIANTS, groundId, variantId, variantSeed } from '../src/art/core/variants';
import { bedPlan } from '../src/art/gallery/bed-plan';
import { grownStages, SAMPLE_CROPS, type SampleCrop } from '../src/art/gallery/sample-crops';
import {
  ART,
  artCss,
  paintCss,
  paintHex,
  SOIL_TILE,
  THEMES,
  type Theme,
  TOKEN,
  type TokenColour,
} from '../src/art/style';
import { TEXTURE_KEYS } from '../src/art/textures';
import type { Crop } from '../src/domain/types';
import { misfits } from './helpers';
import { sharp } from './pictures';

test.use(sharp);

// All of these but the first draw straight from src/art in a real browser, on a blank page: they do
// not depend on any screen of the app. The place to look at the art by hand is #/dev/art.

const SOILS: TokenColour[] = ['soilWet', 'soil', 'soilDry'];
/** The plants are painted alike in the light and Bright sun themes, so the sheets show just one. */
const SHEET_THEMES: Theme[] = ['light', 'dark'];

const modulesIn = (folder: string): string[] =>
  readdirSync(folder)
    .filter((file) => file.endsWith('.ts') && !file.includes('.test.') && file !== 'index.ts')
    .sort();

/** Every glyph file, found by name as the app finds them. */
async function loadGlyphs(): Promise<Glyph[]> {
  const modules = await Promise.all(
    modulesIn('src/art/glyphs').map(
      (file) => import(`../src/art/glyphs/${file}`) as Promise<{ glyph: Glyph }>,
    ),
  );
  return modules.map((module) => module.glyph);
}

/** Every crop of the library, found the same way. */
async function loadCrops(): Promise<Crop[]> {
  const modules = await Promise.all(
    modulesIn('src/data/crops').map(
      (file) => import(`../src/data/crops/${file}`) as Promise<{ default: Crop }>,
    ),
  );
  return modules.map((module) => module.default);
}

const icon = (glyph: Glyph, stage: Stage, px: number, seed = 1, accent?: string): Art =>
  glyph.draw(stage, glyph.typicalCm, seed, accent, weightForPixels(px));

const picture = (art: Art, px: number, theme: Theme) =>
  `<svg width="${px}" height="${px}" viewBox="-56 -56 112 112">${artMarkup(art, theme)}</svg>`;

/**
 * A bed of one crop at its usual spacing, built the way the map builds a planting: a ground symbol
 * and a plant symbol for each variant, then the ground of every plant before any plant.
 */
function bed(glyph: Glyph, stage: Stage, theme: Theme, crop?: SampleCrop): string {
  const { size, widthCm, heightCm, spots } = bedPlan(glyph);
  // Crops share a glyph, and each needs symbols of its own to be drawn in its own colour.
  const id = `bed-${crop?.name.replace(/\W+/g, '-') ?? glyph.key}-${stage}`;
  const symbol = (name: string, art: Art) =>
    `<symbol id="${name}" viewBox="${art.box.join(' ')}" overflow="visible">${artMarkup(art, theme)}</symbol>`;
  const symbols = Array.from({ length: GLYPH_VARIANTS }, (_, variant) => {
    const name = variantId(id, variant);
    const { ground, standing } = splitArt(
      glyph.draw(stage, size, variantSeed(100, variant), crop?.colour),
    );
    return symbol(groundId(name), ground) + symbol(name, standing);
  });
  const use = (name: string, spot: { x: number; y: number }) =>
    `<use href="#${name}" x="${spot.x - size / 2}" y="${spot.y - size / 2}" width="${size}" height="${size}"/>`;
  const grounds = spots.map((spot) => use(groundId(variantId(id, spot.variant)), spot));
  const plants = spots.map((spot) => use(variantId(id, spot.variant), spot));
  return `<svg class="bed" viewBox="0 0 ${widthCm} ${heightCm}" style="background:${paintHex('soil', theme)}"><defs>${symbols.join('')}</defs>${grounds.join('')}${plants.join('')}</svg>`;
}

function sheet(title: string, theme: Theme, body: string): string {
  const ink = paintHex(theme === 'dark' ? 'white' : 'pitch', theme);
  const paper = paintHex(theme === 'dark' ? 'pitch' : 'white', theme);
  return `<!doctype html><html lang="en-GB"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>
    body { margin: 0; padding: 12px; background: ${paper}; color: ${ink}; font: 13px/1.3 system-ui, sans-serif; }
    h1 { font-size: 18px; margin: 0 0 8px; } h2 { font-size: 14px; margin: 14px 0 4px; }
    figure { margin: 0; } figure div { line-height: 0; } figcaption { font-size: 11px; }
    .stages { display: flex; gap: 6px; } .small { display: flex; gap: 6px; margin-top: 4px; }
    .strip { display: inline-flex; gap: 1px; padding: 3px; line-height: 0; }
    .bed { width: 100%; margin-top: 4px; }
    .crops { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 8px; }
    .crops div { display: flex; gap: 3px; align-items: flex-end; padding: 3px; line-height: 0; }
    svg { display: block; }
  </style></head><body><h1>${title}, ${theme} theme</h1>${body}</body></html>`;
}

/** A page of every glyph at every stage, in plain colours, 390 px wide. */
function contactSheet(glyphs: Glyph[], theme: Theme): string {
  const rows = glyphs.map((glyph) => {
    const large = STAGES.map(
      (stage) =>
        `<figure><div style="background:${paintHex('soil', theme)}">${picture(icon(glyph, stage, 64), 64, theme)}</div><figcaption>${stageName(stage, glyph.lastStage)}</figcaption></figure>`,
    ).join('');
    const small = SOILS.map(
      (soil) =>
        `<span class="strip" style="background:${paintHex(soil, theme)}">${STAGES.map((stage) => picture(icon(glyph, stage, 16), 16, theme)).join('')}</span>`,
    ).join('');
    const beds = ([2, 3, 4] as const).map((stage) => bed(glyph, stage, theme)).join('');
    return `<section><h2>${glyph.name}</h2><div class="stages">${large}</div><div class="small">${small}</div>${beds}</section>`;
  });
  return sheet(
    'Plant glyphs',
    theme,
    `<p>Five stages at 64 px, then at 16 px on wet, usual and dry soil, then beds at the usual spacing: young, mature and the last stage.</p>${rows.join('')}`,
  );
}

/** Real crops in their own colours: mature and the last stage at 56 px and 16 px, then a bed. */
function cropSheet(glyphs: Glyph[], theme: Theme): string {
  const soil = paintHex('soil', theme);
  const crops = SAMPLE_CROPS.map((crop) => {
    const glyph = glyphs.find((g) => g.key === crop.glyph);
    if (!glyph) throw new Error(`No glyph for ${crop.name}`);
    const stages = grownStages(crop);
    const pictures = [56, 16]
      .flatMap((px) =>
        stages.map((stage) => picture(icon(glyph, stage, px, 1, crop.colour), px, theme)),
      )
      .join('');
    const names = stages.map((stage) => stageName(stage, glyph.lastStage).toLowerCase());
    return `<figure data-crop="${crop.name}"><div style="background:${soil}">${pictures}</div>${bed(glyph, stages.at(-1) ?? 3, theme, crop)}<figcaption>${crop.name}: ${names.join(', then ')}</figcaption></figure>`;
  });
  return sheet(
    'Crop colours',
    theme,
    `<p>Each crop in the colour its data gives it, mature and at its last stage, then a bed at that stage.</p><div class="crops">${crops.join('')}</div>`,
  );
}

interface Job {
  layers: {
    d: string;
    fill: string;
    stroke?: string;
    width: number;
    dash: number[];
    alpha: number;
  }[];
  ground: string;
}

/**
 * Paints each job on a small canvas, as the canvas renderer would, and measures it against the
 * bare ground: `seen` is the share of pixels that differ from the ground in lightness, which
 * is what is left of a drawing for someone who cannot tell green from brown; `ink` is the share
 * that differ at all.
 *
 * `tones` and `lights` say what the picture is made of, leaving out where: the share of its
 * pixels near each of 125 colours, and near each of 9 steps from black to white. A pixel between
 * two of them counts partly towards each, so a small shift of colour is a small change. Two
 * pictures of the same plant with different seeds have nearly the same make-up, while a plant
 * that has come into fruit has not.
 */
async function measure(page: Page, jobs: Job[], px: number) {
  return page.evaluate(
    ({ jobs, px }) => {
      const light = (r: number, g: number, b: number) => {
        const f = (v: number) =>
          v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const canvas = document.createElement('canvas');
      canvas.width = px;
      canvas.height = px;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('No canvas');
      return jobs.map(({ layers, ground }) => {
        ctx.resetTransform();
        ctx.globalAlpha = 1;
        ctx.fillStyle = ground;
        ctx.fillRect(0, 0, px, px);
        const [r0 = 0, g0 = 0, b0 = 0] = ctx.getImageData(0, 0, 1, 1).data;
        const base = light(r0, g0, b0);
        ctx.scale(px / 112, px / 112);
        ctx.translate(56, 56);
        for (const layer of layers) {
          const path = new Path2D(layer.d);
          ctx.globalAlpha = layer.alpha;
          if (layer.fill !== 'none') {
            ctx.fillStyle = layer.fill;
            ctx.fill(path);
          }
          if (layer.stroke) {
            ctx.strokeStyle = layer.stroke;
            ctx.lineWidth = layer.width;
            ctx.lineCap = layer.dash.length ? 'butt' : 'round';
            ctx.lineJoin = 'round';
            ctx.setLineDash(layer.dash);
            ctx.stroke(path);
          }
        }
        const { data } = ctx.getImageData(0, 0, px, px);
        let seen = 0;
        let ink = 0;
        const steps = 5;
        const tones = new Array<number>(steps ** 3).fill(0);
        const lights = new Array<number>(9).fill(0);
        /** The two steps a value lies between, and how much of it belongs to each. */
        const between = (value: number, count: number): [number, number, number] => {
          const at = (value / 255) * (count - 1);
          const low = Math.min(Math.floor(at), count - 2);
          return [low, low + 1, at - low];
        };
        // The drawings are flat, so a picture has far fewer colours than pixels. Weigh each once.
        const areas = new Map<number, number>();
        for (let i = 0; i < data.length; i += 4) {
          const [r = 0, g = 0, b = 0] = [data[i], data[i + 1], data[i + 2]];
          const colour = (r << 16) | (g << 8) | b;
          areas.set(colour, (areas.get(colour) ?? 0) + 1);
        }
        for (const [colour, pixels] of areas) {
          const [r, g, b] = [colour >> 16, (colour >> 8) & 255, colour & 255];
          const share = pixels / (px * px);
          const l = light(r, g, b);
          const contrast = (Math.max(l, base) + 0.05) / (Math.min(l, base) + 0.05);
          if (contrast >= 1.3) seen += share;
          if (Math.abs(r - r0) + Math.abs(g - g0) + Math.abs(b - b0) > 36) ink += share;
          const [rs, gs, bs] = [between(r, steps), between(g, steps), between(b, steps)];
          for (const [ri, rw] of [
            [rs[0], 1 - rs[2]],
            [rs[1], rs[2]],
          ] as const) {
            for (const [gi, gw] of [
              [gs[0], 1 - gs[2]],
              [gs[1], gs[2]],
            ] as const) {
              for (const [bi, bw] of [
                [bs[0], 1 - bs[2]],
                [bs[1], bs[2]],
              ] as const) {
                const bin = (ri * steps + gi) * steps + bi;
                tones[bin] = (tones[bin] ?? 0) + rw * gw * bw * share;
              }
            }
          }
          // Lightness as the eye steps it, not as light is measured.
          const [low, high, part] = between(Math.sqrt(l) * 255, lights.length);
          lights[low] = (lights[low] ?? 0) + (1 - part) * share;
          lights[high] = (lights[high] ?? 0) + part * share;
        }
        return { seen, ink, tones, lights };
      });
    },
    { jobs, px },
  );
}

function job(art: Art, theme: Theme, soil: TokenColour): Job {
  return {
    layers: art.layers.map((layer) => {
      const attrs = pathAttrs(layer, art, theme);
      return {
        d: attrs.d,
        fill: attrs.fill,
        ...(attrs.stroke ? { stroke: attrs.stroke } : {}),
        width: attrs.strokeWidth ?? 0,
        dash: layer.dash ? [...layer.dash] : [],
        alpha: attrs.opacity ?? 1,
      };
    }),
    ground: paintHex(soil, theme),
  };
}

const PICTURE_HEIGHT = 8000;

test('the art gallery shows every glyph, in the three themes', async ({ page }, info) => {
  const glyphs = await loadGlyphs();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/dev/art');
  await expect(page.getByRole('heading', { level: 1, name: 'Art gallery' })).toBeVisible();
  await expect(page.locator('[data-glyph]')).toHaveCount(glyphs.length);
  // The ground, the structures, the supports and the trees are there too, and every texture has its pattern.
  await expect(page.locator('[data-texture]')).toHaveCount(TEXTURE_KEYS.length);
  await expect(page.locator('pattern')).toHaveCount(TEXTURE_KEYS.length);
  await expect(page.locator('[data-structure]')).toHaveCount(16);
  await expect(page.locator('[data-canopy]')).toHaveCount(5);
  // Ten kinds of support, and two of them as they are while they are only planned.
  await expect(page.locator('[data-support]')).toHaveCount(12);
  // A key line is as wide on screen at every zoom.
  const keyLine = page.locator('[data-structure="shed"] .art-key').first();
  expect(await keyLine.evaluate((el) => getComputedStyle(el).strokeWidth)).toBe('1.2px');
  expect(await keyLine.evaluate((el) => getComputedStyle(el).vectorEffect)).toBe(
    'non-scaling-stroke',
  );
  expect(await misfits(page)).toEqual({ width: 390, small: [] });
  await page.evaluate(() => document.fonts.ready);
  // The whole page, which the tab bar would lie across. It is taken in parts, because WebKit takes
  // no picture that is higher than 32,767 pixels.
  await page.addStyleTag({ content: 'nav { visibility: hidden }' });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (const name of ['Light', 'Dark', 'Bright sun']) {
    await page.getByRole('radio', { name }).check();
    for (let y = 0; y < height; y += PICTURE_HEIGHT) {
      const part = y / PICTURE_HEIGHT + 1;
      await page.screenshot({
        path: `screenshots/art-gallery-${name.toLowerCase().replace(' ', '-')}-${part}-${info.project.name}.png`,
        fullPage: true,
        clip: { x: 0, y, width: 390, height: Math.min(PICTURE_HEIGHT, height - y) },
        scale: 'css',
      });
    }
  }
});

for (const theme of SHEET_THEMES) {
  test(`a sheet of every plant glyph, ${theme} theme`, async ({ page }, info) => {
    const glyphs = await loadGlyphs();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setContent(contactSheet(glyphs, theme));
    await expect(page.locator('section')).toHaveCount(glyphs.length);
    // Nothing is wider than the phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await page.screenshot({
      path: `screenshots/art-glyphs-${theme}-${info.project.name}.png`,
      fullPage: true,
    });
  });

  test(`a sheet of real crops in their own colours, ${theme} theme`, async ({ page }, info) => {
    const glyphs = await loadGlyphs();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setContent(cropSheet(glyphs, theme));
    await expect(page.locator('figure')).toHaveCount(SAMPLE_CROPS.length);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await page.screenshot({
      path: `screenshots/art-crops-${theme}-${info.project.name}.png`,
      fullPage: true,
    });
  });
}

test('every glyph reads at 16 px on wet, usual and dry soil', async ({ page }, info) => {
  const glyphs = await loadGlyphs();
  await page.setContent('<!doctype html><title>Measuring</title>');
  // A 16 px picture on a phone is 32 to 48 device pixels across. Measure at the coarser end.
  const px = 32;
  const cases = glyphs.flatMap((glyph) =>
    THEMES.flatMap((theme) =>
      SOILS.flatMap((soil) =>
        STAGES.map((stage) => ({
          glyph: glyph.key,
          theme,
          soil,
          stage,
          art: icon(glyph, stage, 16),
        })),
      ),
    ),
  );
  const measured = await measure(
    page,
    cases.map((c) => job(c.art, c.theme, c.soil)),
    px,
  );
  const rows = cases.map(({ art: _art, ...about }, i) => ({
    ...about,
    seen: measured[i]?.seen ?? 0,
    ink: measured[i]?.ink ?? 0,
  }));
  expect(rows.length).toBe(glyphs.length * THEMES.length * SOILS.length * STAGES.length);
  mkdirSync('screenshots', { recursive: true });
  writeFileSync(
    `screenshots/art-legibility-${info.project.name}.json`,
    JSON.stringify(rows, null, 1),
  );

  const where = (r: (typeof rows)[number]) =>
    `${r.glyph} stage ${r.stage} on ${r.soil}, ${r.theme}`;
  // A grown plant is still there for someone who sees only light and dark: at least a twentieth
  // of the picture stands out from the soil in lightness, on every soil in every theme.
  expect(rows.filter((r) => r.stage >= 3 && r.seen < 0.05).map(where)).toEqual([]);
  // From the young stage on there is something to see at all.
  expect(rows.filter((r) => r.stage >= 2 && r.ink < 0.03).map(where)).toEqual([]);
  // Growth shows: each stage from seedling to mature covers more, and a mature plant covers at
  // least twice what a seedling does.
  const ink = (r: (typeof rows)[number], stage: Stage) =>
    rows.find(
      (o) => o.glyph === r.glyph && o.theme === r.theme && o.soil === r.soil && o.stage === stage,
    )?.ink ?? 0;
  const stalled = rows.filter(
    (r) =>
      r.stage === 3 && !(ink(r, 1) <= ink(r, 2) && ink(r, 2) <= r.ink && r.ink >= ink(r, 1) * 2),
  );
  expect(stalled.map(where)).toEqual([]);
});

/** How much of one make-up would have to change to give the other: 0 the same, 1 nothing shared. */
function difference(a: readonly number[], b: readonly number[]): number {
  return a.reduce((sum, value, i) => sum + Math.abs(value - (b[i] ?? 0)), 0) / 2;
}

function average(rows: readonly (readonly number[])[]): number[] {
  const [first = []] = rows;
  return first.map((_, i) => rows.reduce((sum, row) => sum + (row[i] ?? 0), 0) / rows.length);
}

test('the last stage can be told from a mature plant at 16 px, in any crop colour', async ({
  page,
}, info) => {
  const [glyphs, crops] = await Promise.all([loadGlyphs(), loadCrops()]);
  expect(crops.length).toBeGreaterThan(100);
  await page.setContent('<!doctype html><title>Measuring</title>');
  const px = 32;
  const theme: Theme = 'light';
  const seedsA = Array.from({ length: 10 }, (_, i) => 11 + i * 7919);
  const seedsB = Array.from({ length: 10 }, (_, i) => 500_009 + i * 104_729);
  // Each glyph in its own colour, in the colour of every crop that it serves, and in the worst
  // case: a crop whose fruit or flower is the green of its own leaves, as a courgette's is. A crop
  // that the user adds can be any colour.
  const cases = glyphs.flatMap((glyph) =>
    [
      { crop: 'default', colour: undefined },
      ...crops
        .filter((c) => c.glyph === glyph.key)
        .map((c) => ({ crop: c.name, colour: c.colour as string | undefined })),
      { crop: 'as green as its leaf', colour: ART.leaf as string | undefined },
    ].map(({ crop, colour }) => ({ glyph, crop, colour })),
  );
  const sets = [
    { stage: 3 as Stage, seeds: seedsA },
    { stage: 3 as Stage, seeds: seedsB },
    { stage: 4 as Stage, seeds: seedsA },
  ];
  const jobs = cases.flatMap(({ glyph, colour }) =>
    sets.flatMap(({ stage, seeds }) =>
      seeds.map((seed) => job(icon(glyph, stage, 16, seed, colour), theme, 'soil')),
    ),
  );
  const measured = await measure(page, jobs, px);
  const perCase = sets.length * seedsA.length;
  const rows = cases.map(({ glyph, crop }, i) => {
    const of = (set: number, what: 'tones' | 'lights') =>
      average(
        measured
          .slice(i * perCase + set * seedsA.length, i * perCase + (set + 1) * seedsA.length)
          .map((m) => m[what]),
      );
    return {
      glyph: glyph.key,
      crop,
      // Mature against the last stage, and mature against mature with other seeds.
      change: difference(of(0, 'tones'), of(2, 'tones')),
      chance: difference(of(0, 'tones'), of(1, 'tones')),
      lightChange: difference(of(0, 'lights'), of(2, 'lights')),
      lightChance: difference(of(0, 'lights'), of(1, 'lights')),
    };
  });
  mkdirSync('screenshots', { recursive: true });
  writeFileSync(`screenshots/art-stages-${info.project.name}.json`, JSON.stringify(rows, null, 1));
  const where = (r: (typeof rows)[number]) =>
    `${r.glyph} as ${r.crop}: ${(r.change * 100).toFixed(1)}% changes, ${(r.chance * 100).toFixed(1)}% by chance; in lightness ${(r.lightChange * 100).toFixed(1)}% against ${(r.lightChance * 100).toFixed(1)}%`;
  expect(rows.length).toBe(glyphs.length * 2 + crops.length);
  // A fortieth of the picture's make-up changes, and several times more than a different seed
  // changes it. Drawings that a person could not tell apart at this size measured under 2%
  // (three plain fruit dots on a tomato, 1.2%); every glyph now measures 3% or more in every
  // colour, and the bar sits a little below that to allow for how browsers differ at the edges
  // of shapes.
  expect(rows.filter((r) => r.change < 0.025 || r.change < r.chance * 2.5).map(where)).toEqual([]);
  // The same in lightness alone, for someone who cannot tell the colours apart.
  expect(
    rows.filter((r) => r.lightChange < 0.008 || r.lightChange < r.lightChance * 2).map(where),
  ).toEqual([]);
});

/** A computed colour as red, green and blue from 0 to 255: `rgb(…)` or `color(srgb …)`. */
function channelsOf(colour: string): number[] {
  const numbers = (colour.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).slice(0, 3).map(Number);
  return colour.startsWith('color(') ? numbers.map((n) => n * 255) : numbers;
}

test('the crop colour dims with the dark theme, the same on a page as on a canvas', async ({
  page,
}) => {
  // On a page the dimming is `color-mix()` with a custom property, which the browser works out;
  // on a canvas it is worked out by `paintHex`. They have to agree, in every theme.
  const colours = ['#e8792b', '#E6DDE6', '#3f7d3a', '#fff'];
  const swatch = (theme: Theme, colour: string, i: number) =>
    `<svg data-theme="${theme}" width="8" height="8"><rect id="${theme}-${i}" width="8" height="8" fill="${paintCss('accent', colour)}"/></svg>`;
  await page.setContent(
    `<!doctype html><title>Crop colours</title><style>${artCss()}</style>${THEMES.flatMap((theme) =>
      colours.map((colour, i) => swatch(theme, colour, i)),
    ).join(
      '',
    )}<svg width="8" height="8"><rect id="bare" width="8" height="8" fill="${paintCss('accent', '#e8792b')}"/></svg>`,
  );
  const computed = await page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('rect')].map((rect) => [rect.id, getComputedStyle(rect).fill]),
    ),
  );
  for (const theme of THEMES) {
    colours.forEach((colour, i) => {
      const got = channelsOf(computed[`${theme}-${i}`] ?? '');
      const want = channelsOf(
        paintHex('accent', theme, colour).replace(
          /^#(..)(..)(..)$/,
          (_, r, g, b) => `rgb(${[r, g, b].map((c) => Number.parseInt(c, 16)).join(', ')})`,
        ),
      );
      expect(got, `${colour} in ${theme}: ${computed[`${theme}-${i}`]}`).toHaveLength(3);
      got.forEach((channel, c) => {
        expect(Math.abs(channel - (want[c] ?? -99)), `${colour} in ${theme}`).toBeLessThanOrEqual(
          1.5,
        );
      });
    });
  }
  // The dark theme really is darker, and where no theme is set the colour is left alone.
  expect(channelsOf(computed['dark-0'] ?? '')[0]).toBeLessThan(
    channelsOf(computed['light-0'] ?? '')[0] ?? 0,
  );
  expect(channelsOf(computed.bare ?? '').map(Math.round)).toEqual([232, 121, 43]);
});

test('a crop tile is a square of soil that trims the shadow', async ({ page }) => {
  const glyphs = await loadGlyphs();
  const tree = glyphs.find((glyph) => glyph.key === 'tree');
  if (!tree) throw new Error('No tree');
  const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const tile = Object.entries(SOIL_TILE)
    .map(([name, value]) => `${kebab(name)}:${value}`)
    .join(';');
  // A mature tree throws the longest shadow of any glyph. It is drawn twice, on its tile and on the
  // bare page, to see what the tile takes away.
  const drawn = (left: number, style: string) =>
    `<svg width="100" height="100" viewBox="-56 -56 112 112" style="position:absolute;left:${left}px;top:20px;${style}">${artMarkup(icon(tree, 3, 100))}</svg>`;
  await page.setViewportSize({ width: 390, height: 300 });
  await page.setContent(
    `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tile</title>
    <style>${artCss()} :root{--map-soil:${TOKEN.soil.light}} body{margin:0;background:#fff}</style>
    ${drawn(20, tile)}${drawn(160, 'overflow:visible')}
    <div style="position:absolute;left:320px;top:20px;width:40px;height:40px;background:var(--map-soil)"></div>`,
  );
  const pixel = (x: number, y: number) =>
    page.screenshot({ clip: { x, y: 20 + y, width: 1, height: 1 } });
  const onTile = (x: number, y: number) => pixel(20 + x, y);
  const onPage = (x: number, y: number) => pixel(160 + x, y);
  const soil = await pixel(340, 20);
  const paper = await pixel(340, 100);
  expect(soil.equals(paper)).toBe(false);
  // It is square: all four corners are soil, and past them is the page.
  for (const [x, y] of [
    [1, 1],
    [98, 1],
    [1, 98],
    [98, 98],
  ] as const) {
    expect((await onTile(x, y)).equals(soil), `corner ${x},${y}`).toBe(true);
  }
  for (const [x, y] of [
    [-3, 1],
    [1, -3],
    [102, 98],
    [98, 102],
  ] as const) {
    expect((await onTile(x, y)).equals(paper), `outside at ${x},${y}`).toBe(true);
  }
  // On the bare page the shadow falls past the foot of the picture. The tile stops it there.
  for (const x of [62, 66, 70]) {
    expect((await onPage(x, 102)).equals(paper), `shadow at ${x}`).toBe(false);
    expect((await onTile(x, 102)).equals(paper), `under the tile at ${x}`).toBe(true);
  }
});
