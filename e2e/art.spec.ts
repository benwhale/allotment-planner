import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import type { Art } from '../src/art/core/art';
import { type Glyph, STAGES, type Stage, weightForPixels } from '../src/art/core/glyph';
import { artMarkup, pathAttrs } from '../src/art/core/svg';
import { paintHex, type Theme, type TokenColour } from '../src/art/style';

// These tests draw straight from src/art in a real browser, on a blank page: they do not depend
// on any screen of the app. The place to look at the art by hand is #/dev/art.

const STAGE_NAMES = ['Seed', 'Seedling', 'Young', 'Mature', 'Cropping'];
const SOILS: TokenColour[] = ['soilWet', 'soil', 'soilDry'];
const THEMES: Theme[] = ['light', 'dark'];

/** Every glyph file, found by name as the app finds them. */
async function loadGlyphs(): Promise<Glyph[]> {
  const files = readdirSync('src/art/glyphs').filter(
    (file) => file.endsWith('.ts') && !file.includes('.test.'),
  );
  const modules = await Promise.all(
    files.sort().map((file) => import(`../src/art/glyphs/${file}`) as Promise<{ glyph: Glyph }>),
  );
  return modules.map((module) => module.glyph);
}

const icon = (glyph: Glyph, stage: Stage, px: number, seed = 1): Art =>
  glyph.draw(stage, glyph.typicalCm, seed, undefined, weightForPixels(px));

/** A page of every glyph at every stage, in plain colours, 390 px wide. */
function contactSheet(glyphs: Glyph[], theme: Theme): string {
  const ink = paintHex(theme === 'dark' ? 'white' : 'pitch', theme);
  const paper = paintHex(theme === 'dark' ? 'pitch' : 'white', theme);
  const picture = (art: Art, px: number) =>
    `<svg width="${px}" height="${px}" viewBox="-56 -56 112 112">${artMarkup(art, theme)}</svg>`;
  const rows = glyphs.map((glyph) => {
    const large = STAGES.map(
      (stage) =>
        `<figure><div style="background:${paintHex('soil', theme)}">${picture(icon(glyph, stage, 64), 64)}</div><figcaption>${STAGE_NAMES[stage]}</figcaption></figure>`,
    ).join('');
    const small = SOILS.map(
      (soil) =>
        `<span class="strip" style="background:${paintHex(soil, theme)}">${STAGES.map((stage) => picture(icon(glyph, stage, 16), 16)).join('')}</span>`,
    ).join('');
    return `<section><h2>${glyph.name}</h2><div class="stages">${large}</div><div class="small">${small}</div></section>`;
  });
  return `<!doctype html><html lang="en-GB"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Plant glyphs</title><style>
    body { margin: 0; padding: 12px; background: ${paper}; color: ${ink}; font: 13px/1.3 system-ui, sans-serif; }
    h1 { font-size: 18px; margin: 0 0 8px; } h2 { font-size: 14px; margin: 14px 0 4px; }
    figure { margin: 0; } figure div { border-radius: 8px; line-height: 0; } figcaption { font-size: 11px; }
    .stages { display: flex; gap: 6px; } .small { display: flex; gap: 6px; margin-top: 4px; }
    .strip { display: inline-flex; gap: 1px; padding: 3px; border-radius: 6px; line-height: 0; }
    svg { display: block; }
  </style></head><body><h1>Plant glyphs, ${theme} theme</h1>
  <p>Five stages at 64 px, then at 16 px on wet, usual and dry soil.</p>${rows.join('')}</body></html>`;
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
 * Paints each job on its own small canvas, as the canvas renderer would, and measures it against
 * the bare ground: `seen` is the share of pixels that differ from the ground in lightness, which
 * is what is left of a drawing for someone who cannot tell green from brown; `ink` is the share
 * that differ at all.
 */
async function measure(page: Page, jobs: Job[], px: number) {
  return page.evaluate(
    ({ jobs, px }) => {
      const light = (r: number, g: number, b: number) => {
        const f = (v: number) =>
          v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      return jobs.map(({ layers, ground }) => {
        const canvas = document.createElement('canvas');
        canvas.width = px;
        canvas.height = px;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('No canvas');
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
        for (let i = 0; i < data.length; i += 4) {
          const [r = 0, g = 0, b = 0] = [data[i], data[i + 1], data[i + 2]];
          const l = light(r, g, b);
          const contrast = (Math.max(l, base) + 0.05) / (Math.min(l, base) + 0.05);
          if (contrast >= 1.3) seen++;
          if (Math.abs(r - r0) + Math.abs(g - g0) + Math.abs(b - b0) > 36) ink++;
        }
        return { seen: seen / (px * px), ink: ink / (px * px) };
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

for (const theme of THEMES) {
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
  // of the picture stands out from the soil in lightness, on every soil in both themes.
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
