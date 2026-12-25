/**
 * Guards the look in docs/02-design.md §5. The kit in src/ui carries it, so a screen has no need
 * to draw a shape or pick a colour of its own. These are the defaults from §5.5 that a machine
 * can spot. A reviewer still checks the screenshots.
 */
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('../**/*.{ts,tsx,css}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const files = Object.entries(sources)
  .map(([path, text]) => ({ path: path.replace(/^\.\.\//, ''), text }))
  .filter((f) => !f.path.includes('.test.') && !f.path.startsWith('test/'));

/** Comments blanked out, with every line still where it was. A PR number is not a colour. */
const withoutComments = (text: string): string =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, (found) => found.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

/** Every line under one of the folders that the pattern matches, as `path:line  text`. */
function lines(folders: string[], pattern: RegExp, read = (text: string) => text): string[] {
  return files
    .filter((f) => folders.some((folder) => f.path.startsWith(folder)))
    .flatMap((f) =>
      read(f.text)
        .split('\n')
        .map((text, i) => ({ text, at: `${f.path}:${i + 1}` }))
        .filter(({ text }) => pattern.test(text))
        .map(({ text, at }) => `${at}  ${text.trim().slice(0, 100)}`),
    );
}

const screens = ['features/', 'app/'];

describe('screens draw nothing of their own', () => {
  it('reads the screens and the kit', () => {
    expect(files.filter((f) => f.path.startsWith('app/')).length).toBeGreaterThan(5);
    expect(files.filter((f) => f.path.startsWith('ui/')).length).toBeGreaterThan(10);
  });

  it('no emoji: an icon is one of ours, or a crop’s own drawing', () => {
    expect(lines(screens, /\p{Extended_Pictographic}|\uFE0F/u)).toEqual([]);
  });

  it('no raw colour values: colours come from the tokens', () => {
    const hex = /(?<![\w&])#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(?![\w-])/i;
    const made = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;
    expect(lines(screens, hex, withoutComments)).toEqual([]);
    expect(lines(screens, made, withoutComments)).toEqual([]);
  });

  it('no capitals or letter-spacing: labels are plain sentence case', () => {
    const classes =
      /(?<=["'`\s:])(?:uppercase|capitalize|tracking-(?:tighter|tight|normal|wide|wider|widest|\[|\())(?=["'`\s])?/;
    const styles = /text-transform\s*:|letter-spacing\s*:|textTransform|letterSpacing/;
    expect(lines(screens, classes)).toEqual([]);
    expect(lines(screens, styles)).toEqual([]);
  });

  it('nothing pill-shaped: corners go by role', () => {
    expect(lines(screens, /\brounded(?:-[a-z]{1,2})?-full\b/)).toEqual([]);
  });

  it('no width of its own for room beside the page: a phone on its side has that too', () => {
    // `beside:` and `below:` ask for that room, and `@xl:` for the width of what it stands in.
    expect(lines(screens, /(?<=["'`\s:])(?:max-)?(?:sm|md|lg|xl|2xl):[a-z-]/)).toEqual([]);
  });
});

describe('it is print, not glass, in the kit and wherever it is used', () => {
  const kit = ['ui/'];
  const drawn = files.filter(
    (f) => /\.tsx$/.test(f.path) && [...kit, ...screens].some((dir) => f.path.startsWith(dir)),
  );

  it('nothing pill-shaped', () => {
    expect(lines(kit, /\brounded(?:-[a-z]{1,2})?-full\b/)).toEqual([]);
  });

  it('no tint stands for a state', () => {
    const tinted = drawn.filter((f) => /\b(?:leaf|water|amber|alert)-soft\b/.test(f.text));
    expect(tinted.map((f) => f.path)).toEqual([]);
  });

  it('no shadow but the hard rule along the top of a sheet', () => {
    // `shadow-card`, and values made on the spot: `shadow-[…]` and `shadow-(…)`.
    const shadow = /(?<=["'`\s:])(?:drop-)?shadow-(?:\[[^\]]*\]|\([^)]*\)|[\w-]+)/g;
    const shadows = drawn.flatMap((f) => [...f.text.matchAll(shadow)].map(([found]) => found));
    expect(
      [...new Set(shadows)].filter((s) => s !== 'shadow-sheet' && s !== 'shadow-none'),
    ).toEqual([]);
  });

  it('nothing fades or pulses', () => {
    expect(lines(kit, /\banimate-(?:pulse|ping|bounce)\b/)).toEqual([]);
    // Hidden inputs and things on their way out are the only uses of opacity.
    const faded = lines(kit, /(?<=["'`\s])(?:[\w-]+:)*opacity-(?!0\b)[\w/[\]().-]+/);
    expect(faded).toEqual([]);
  });
});
