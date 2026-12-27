import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/ui/tokens.css', 'utf8');

function theme(name: string): Record<string, string> {
  const block = new RegExp(`\\[data-theme="${name}"\\]\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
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

/** Text on its ground. `ground` and `surface` are both paper, so each is checked. */
const textPairs: [string, string][] = [
  ['ink', 'ground'],
  ['ink', 'surface'],
  ['ink', 'wash'],
  ['ink-muted', 'ground'],
  ['ink-muted', 'surface'],
  ['ink-muted', 'wash'],
  ['leaf', 'ground'],
  ['leaf', 'surface'],
  ['ink', 'leaf-soft'],
  ['leaf', 'leaf-soft'],
  ['on-leaf', 'leaf'],
  ['water', 'surface'],
  ['water-deep', 'water-soft'],
  ['on-water', 'water'],
  ['on-caution', 'caution'],
  ['amber', 'surface'],
  ['amber', 'amber-soft'],
  ['alert', 'surface'],
  ['alert', 'alert-soft'],
  ['on-alert', 'alert'],
  ['map-plate-ink', 'map-plate'],
  ['map-plate-ink', 'map-furniture'],
];

/**
 * Marks drawn on a map plate or on its colour: the drop of a quiet state, a root-zone ring on its casing,
 * the north point, the scale bar and the line round what is chosen. A plate is light in every theme,
 * so the interface's own blue cannot be used on it in the dark theme.
 */
const platePairs: [string, string][] = [
  ['map-plate-water', 'map-plate'],
  ['map-key', 'map-plate'],
  ['map-selection', 'map-plate'],
];

/** Words are one ink: there is no grey text, so the secondary ink is held well above the minimum. */
const inkPairs: [string, string][] = [
  ['ink', 'ground'],
  ['ink-muted', 'ground'],
  ['ink-muted', 'wash'],
];

describe('design tokens', () => {
  const names = Object.keys(theme('light')).sort();

  it('defines a full set of names', () => {
    expect(names.length).toBeGreaterThan(50);
  });

  it.each(['dark', 'sun'])('%s defines every name that light does', (name) => {
    expect(Object.keys(theme(name)).sort()).toEqual(names);
  });

  it.each([
    ['light', 4.5],
    ['dark', 4.5],
    ['sun', 7],
  ] as const)('%s text pairs reach %f:1', (name, minimum) => {
    const t = theme(name);
    const failures = textPairs
      .map(([fg, bg]) => ({ fg, bg, ratio: contrast(t[fg] ?? '', t[bg] ?? '') }))
      .filter((p) => !(p.ratio >= minimum));
    expect(failures).toEqual([]);
  });

  it.each([
    ['light', 7],
    ['dark', 7],
    ['sun', 12],
  ] as const)('%s has no grey text: both inks reach %f:1', (name, minimum) => {
    const t = theme(name);
    const failures = inkPairs
      .map(([fg, bg]) => ({ fg, bg, ratio: contrast(t[fg] ?? '', t[bg] ?? '') }))
      .filter((p) => !(p.ratio >= minimum));
    expect(failures).toEqual([]);
  });

  it.each([
    ['light', 4.5],
    ['dark', 4.5],
    ['sun', 7],
  ] as const)('%s marks on a map plate reach %f:1', (name, minimum) => {
    const t = theme(name);
    const failures = platePairs
      .map(([fg, bg]) => ({ fg, bg, ratio: contrast(t[fg] ?? '', t[bg] ?? '') }))
      .filter((p) => !(p.ratio >= minimum));
    expect(failures).toEqual([]);
  });

  /** From the lightest to the darkest, so that they can be told apart in grey. */
  const ramps = [
    ['sun-full', 'sun-part', 'sun-shade'],
    ['soil-lime', 'soil-mould', 'soil-compost', 'soil-manure'],
    ['pick-later', 'pick-soon', 'pick-now'],
  ];
  it.each(['light', 'dark', 'sun'])('%s steps the colours of a layer in lightness', (name) => {
    const t = theme(name);
    const steps = ramps.flatMap((ramp) =>
      ramp.slice(1).map((darker, i) => {
        const [light, dark] = [t[ramp[i] ?? ''] ?? '', t[darker] ?? ''].map(luminance);
        return { darker, step: ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05) };
      }),
    );
    expect(steps.filter(({ step }) => !(step > 1.7))).toEqual([]);
  });

  it.each(['light', 'dark', 'sun'])('%s outlines and rules can be seen', (name) => {
    const t = theme(name);
    expect(contrast(t['control-line'] ?? '', t.surface ?? '')).toBeGreaterThanOrEqual(7);
    expect(contrast(t.rule ?? '', t.ground ?? '')).toBeGreaterThanOrEqual(7);
    expect(contrast(t.line ?? '', t.ground ?? '')).toBeGreaterThanOrEqual(3);
  });

  it.each(['light', 'dark', 'sun'])('%s has no soft shadow and no hairline', (name) => {
    const t = theme(name);
    expect(t['shadow-card']).toBe('none');
    // A sheet is edged by a hard rule: an offset with no blur and no spread.
    expect(t['shadow-sheet']).toMatch(/^0 -\d+px 0 #[0-9a-f]{6}$/);
    expect(Number.parseInt(t.stroke ?? '', 10)).toBeGreaterThanOrEqual(2);
  });

  it.each(['light', 'dark', 'sun'])('%s keeps the old name of the ground equal to it', (name) => {
    const t = theme(name);
    expect(t.parchment).toBe(t.ground);
  });
});

describe('the design concept page', () => {
  const concept = readFileSync('docs/design/concept.html', 'utf8');

  function conceptTheme(name: string): Record<string, string> {
    const block =
      new RegExp(`\\[data-theme="${name}"\\]\\s*\\{([^}]*)\\}`).exec(concept)?.[1] ?? '';
    return Object.fromEntries(
      [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').trim()]),
    );
  }

  it.each(['light', 'dark', 'sun'])('draws %s with the values in tokens.css', (name) => {
    const t = theme(name);
    const drawn = conceptTheme(name);
    const shared = Object.keys(drawn).filter((token) => token in t);
    expect(shared.length).toBeGreaterThan(20);
    expect(Object.fromEntries(shared.map((token) => [token, drawn[token]]))).toEqual(
      Object.fromEntries(shared.map((token) => [token, t[token]])),
    );
  });
});
