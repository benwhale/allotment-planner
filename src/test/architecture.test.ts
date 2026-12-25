/** Guards the rules in docs/03-architecture.md §3 that keep parallel work from colliding. */
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const files = Object.entries(sources)
  .map(([path, text]) => ({ path: path.replace(/^\.\.\//, ''), text }))
  .filter((f) => !f.path.includes('.test.') && !f.path.startsWith('test/'));

/** Imports resolved to a path under src/, or the package name. The key `'from'` of a type is none. */
function importsOf({ path, text }: { path: string; text: string }): string[] {
  const dir = path.split('/').slice(0, -1);
  return [...text.matchAll(/(?<!')(?:from|import)\s*\(?\s*'([^']+)'/g)].map(([, spec = '']) => {
    if (spec.startsWith('@/')) return spec.slice(2);
    if (!spec.startsWith('.')) return `package:${spec}`;
    const parts = [...dir];
    for (const step of spec.split('/')) {
      if (step === '..') parts.pop();
      else if (step !== '.') parts.push(step);
    }
    return parts.join('/');
  });
}

const offenders = (
  inFolder: string,
  isBad: (imported: string, file: string) => boolean,
): string[] =>
  files
    .filter((f) => f.path.startsWith(inFolder))
    .flatMap((f) =>
      importsOf(f)
        .filter((i) => isBad(i, f.path))
        .map((i) => `${f.path} → ${i}`),
    );

describe('architecture', () => {
  it('reads the source tree', () => {
    expect(files.length).toBeGreaterThan(15);
  });

  it('domain imports only domain, data and plain libraries', () => {
    const libraries = ['package:zod', 'package:date-fns'];
    expect(
      offenders('domain/', (i) => !/^(domain|data)\//.test(i) && !libraries.includes(i)),
    ).toEqual([]);
  });

  it('domain never reads the clock or the page', () => {
    // `task.window.from` is a date range from the contract, not the browser's window.
    const impure =
      /Date\.now\(|new Date\(\)|(?<!\.)\bwindow\.|\bdocument\.|\blocalStorage\b|Math\.random/;
    const bad = files.filter((f) => f.path.startsWith('domain/') && impure.test(f.text));
    expect(bad.map((f) => f.path)).toEqual([]);
  });

  it('features never import each other', () => {
    const feature = (path: string) => /^features\/([^/]+)/.exec(path)?.[1];
    expect(
      offenders('features/', (i, file) => {
        const other = feature(i);
        return other !== undefined && other !== feature(file);
      }),
    ).toEqual([]);
  });

  it('features use only the public part of the shell', () => {
    const open = ['app/shell', 'app/extensions'];
    expect(offenders('features/', (i) => i.startsWith('app/') && !open.includes(i))).toEqual([]);
  });

  it('shared layers never import features or the shell', () => {
    for (const layer of ['domain/', 'data/', 'db/', 'services/', 'art/', 'ui/', 'map/']) {
      expect(offenders(layer, (i) => /^(features|app)\//.test(i))).toEqual([]);
    }
  });

  it('only src/db writes to the database', () => {
    const write = /\bdb\.\w+(?:\([^)]*\))?\.(?:put|add|update|delete|clear|bulk\w+|upsert)\(/;
    const bad = files.filter((f) => !f.path.startsWith('db/') && write.test(f.text));
    expect(bad.map((f) => f.path)).toEqual([]);
  });
});
