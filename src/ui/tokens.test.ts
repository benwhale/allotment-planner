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

const textPairs: [string, string][] = [
  ['ink', 'parchment'],
  ['ink', 'surface'],
  ['ink-muted', 'parchment'],
  ['ink-muted', 'surface'],
  ['leaf', 'parchment'],
  ['leaf', 'surface'],
  ['ink', 'leaf-soft'],
  ['leaf', 'leaf-soft'],
  ['on-leaf', 'leaf'],
  ['water', 'surface'],
  ['water-deep', 'water-soft'],
  ['on-water', 'water'],
  ['amber', 'surface'],
  ['amber', 'amber-soft'],
  ['alert', 'surface'],
  ['alert', 'alert-soft'],
  ['on-alert', 'alert'],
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

  it.each(['light', 'dark', 'sun'])('%s control outlines reach 3:1', (name) => {
    const t = theme(name);
    expect(contrast(t['control-line'] ?? '', t.surface ?? '')).toBeGreaterThanOrEqual(3);
  });
});
