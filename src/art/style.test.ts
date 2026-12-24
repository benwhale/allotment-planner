import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ALPHA,
  ART,
  type ArtColour,
  artCss,
  DASH,
  DEEP_TONES,
  isPaint,
  mix,
  PALE_TONES,
  paintCss,
  paintHex,
  paintVar,
  SOIL_TILE,
  STROKE,
  SUN,
  shadowReach,
  THEMES,
  TOKEN,
  type TokenColour,
} from './style';

const tokens = readFileSync('src/ui/tokens.css', 'utf8');

function themeTokens(name: string): Record<string, string> {
  const block = new RegExp(`\\[data-theme="${name}"\\]\\s*\\{([^}]*)\\}`).exec(tokens)?.[1] ?? '';
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').trim()]),
  );
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('the art style', () => {
  it('writes every colour as a six-digit hex value', () => {
    for (const value of Object.values(ART)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
    for (const byTheme of Object.values(TOKEN)) {
      for (const value of Object.values(byTheme)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it.each(THEMES)('keeps its copies of the map tokens equal to tokens.css in %s', (theme) => {
    const css = themeTokens(theme);
    for (const name of Object.keys(TOKEN) as TokenColour[]) {
      expect([name, TOKEN[name][theme]]).toEqual([
        name,
        css[paintVar(name).slice(2)]?.toLowerCase(),
      ]);
    }
  });

  it('names no colour twice', () => {
    const shared = Object.keys(ART).filter((name) => Object.hasOwn(TOKEN, name));
    expect(shared).toEqual([]);
    expect(Object.hasOwn(ART, 'accent') || Object.hasOwn(TOKEN, 'accent')).toBe(false);
  });

  it('knows which names are paints', () => {
    expect(isPaint('leaf')).toBe(true);
    expect(isPaint('soilWet')).toBe(true);
    expect(isPaint('accent')).toBe(true);
    expect(isPaint('#ff0000')).toBe(false);
    expect(isPaint('toString')).toBe(false);
  });

  it('reads art colours and tokens through their own custom properties', () => {
    expect(paintVar('leafDeep')).toBe('--art-leaf-deep');
    expect(paintVar('soilWet')).toBe('--map-soil-wet');
    expect(paintCss('leaf')).toBe('var(--art-leaf)');
    expect(paintCss('grassShade')).toBe('var(--map-grass-shade)');
  });

  it('paints the accent with the crop colour, or the fallback without one', () => {
    expect(paintCss('accent', undefined, 'orange')).toBe('var(--art-orange)');
    expect(paintHex('accent', 'light', '#123456')).toBe('#123456');
    expect(paintHex('accent', 'sun', '#123456')).toBe('#123456');
    expect(paintHex('accent', 'light', undefined, 'orange')).toBe(ART.orange);
  });

  it('dims the crop colour with the rest of the art in the dark theme', () => {
    // On a page the amount comes from `--art-dim`, so a change of theme needs no redrawing.
    expect(paintCss('accent', '#123456')).toBe(
      'color-mix(in srgb, #101812 var(--art-dim, 0%), #123456)',
    );
    expect(paintCss('accent', 'var(--rot-legume)')).toBe(
      'color-mix(in srgb, #101812 var(--art-dim, 0%), var(--rot-legume))',
    );
    const css = artCss();
    expect(css).toMatch(/\[data-theme="light"\],\[data-theme="sun"\]\{--art-dim:0%;/);
    expect(css).toMatch(/\[data-theme="dark"\]\{--art-dim:24%;/);
    // On a canvas the same mix is worked out here, and it is the one the art colours get.
    expect(paintHex('accent', 'dark', ART.orange)).toBe(paintHex('orange', 'dark'));
    expect(paintHex('accent', 'dark', '#ffffff')).toBe(mix('#ffffff', '#101812', 0.24));
    expect(paintHex('accent', 'dark', '#FFF')).toBe(paintHex('accent', 'dark', '#ffffff'));
    expect(luminance(paintHex('accent', 'dark', '#e8792b'))).toBeLessThan(luminance('#e8792b'));
    // A colour in any other form cannot be mixed here, and is passed on untouched.
    expect(paintHex('accent', 'dark', 'rebeccapurple')).toBe('rebeccapurple');
  });

  it('gives an icon a square of soil that trims what falls outside it', () => {
    expect(SOIL_TILE).toEqual({ background: 'var(--map-soil)', overflow: 'hidden' });
  });

  it('gives plain colours for each theme', () => {
    expect(paintHex('leaf', 'light')).toBe(ART.leaf);
    expect(paintHex('leaf', 'sun')).toBe(ART.leaf);
    expect(luminance(paintHex('leaf', 'dark'))).toBeLessThan(luminance(ART.leaf));
    expect(paintHex('soil', 'dark')).toBe(TOKEN.soil.dark);
  });

  it('defines every art colour as a custom property for the light and dark themes', () => {
    const css = artCss();
    const [light = '', dark = '', key] = [...css.matchAll(/\{([^}]*)\}/g)].map((m) => m[1] ?? '');
    const blocks = [light, dark];
    // The key line follows `--stroke`, which Bright sun makes half as thick again.
    expect(key).toBe('stroke-width:calc(var(--stroke,2px)*0.6)');
    expect(css).toContain('.art-key{');
    for (const block of blocks) {
      for (const name of Object.keys(ART) as ArtColour[]) {
        expect(block).toMatch(new RegExp(`${paintVar(name)}:#[0-9a-f]{6}(;|$)`));
      }
    }
    expect(css).toContain(':root,[data-theme="light"],[data-theme="sun"]{');
    expect(css).toContain('[data-theme="dark"]{');
  });

  it('mixes two colours in a straight line', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });

  it('keeps the line weights, dashes and opacities in order', () => {
    const widths = Object.values(STROKE);
    expect([...widths].sort((a, b) => a - b)).toEqual(widths);
    const alphas = Object.values(ALPHA);
    expect([...alphas].sort((a, b) => a - b)).toEqual(alphas);
    expect(ALPHA.full).toBe(1);
    for (const [dash, gap] of Object.values(DASH)) {
      expect(dash).toBeGreaterThan(0);
      expect(gap).toBeGreaterThan(0);
    }
  });

  it('has one sun, a unit vector that throws shadows down and to the right', () => {
    expect(Math.hypot(SUN.x, SUN.y)).toBeCloseTo(1, 6);
    expect(SUN.x).toBeGreaterThan(0);
    expect(SUN.y).toBeGreaterThan(0);
    expect(shadowReach(200)).toBeGreaterThan(shadowReach(100));
  });

  // A plant has to read on wet soil, which is dark, and on dry soil, which is mid-brown, for
  // someone who sees only light and dark. These tones do on every soil; the mid greens do not.
  const soils = ['soil', 'soilWet', 'soilDry', 'soilManured'] as const;

  it.each(THEMES)('has deep tones that stand out from every soil in %s', (theme) => {
    for (const tone of DEEP_TONES) {
      for (const soil of soils) {
        const ratio = contrast(paintHex(tone, theme), TOKEN[soil][theme]);
        expect([tone, soil, ratio >= 1.3]).toEqual([tone, soil, true]);
      }
    }
  });

  it.each(THEMES)('has pale tones that stand out from every soil in %s', (theme) => {
    for (const tone of PALE_TONES) {
      for (const soil of soils) {
        const ratio = contrast(paintHex(tone, theme), TOKEN[soil][theme]);
        expect([tone, soil, ratio >= 1.9]).toEqual([tone, soil, true]);
      }
    }
  });

  it('knows that the mid greens are lost on dry soil, which is why the rule exists', () => {
    for (const tone of ['leaf', 'sage', 'olive'] as const) {
      expect(contrast(paintHex(tone, 'light'), TOKEN.soilDry.light)).toBeLessThan(1.3);
    }
  });
});
