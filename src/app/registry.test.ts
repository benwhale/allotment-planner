import { expect, it } from 'vitest';
import { collectExtensions, collectRoutes } from './registry';

const card = (id: string, order: number) => ({ id, order, Component: () => null });

it('collects what features export, in order', () => {
  const found = collectExtensions({
    '../features/b/extensions.tsx': { todayCards: [card('late', 20), card('early', 10)] },
    '../features/a/extensions.tsx': { todayCards: [card('middle', 15)] },
  });
  expect(found.todayCards.map((c) => c.id)).toEqual(['early', 'middle', 'late']);
  expect(found.planViews).toEqual([]);
});

it('refuses two of one kind with the same id', () => {
  expect(() =>
    collectExtensions({
      '../features/a/extensions.tsx': { todayCards: [card('same', 1)] },
      '../features/b/extensions.tsx': { todayCards: [card('same', 2)] },
    }),
  ).toThrow('Two todayCards share the id "same" (second one in ../features/b/extensions.tsx)');
});

it('leaves the example feature out until it is asked for', () => {
  const ids = (examples: boolean) =>
    collectExtensions(undefined, examples).todayCards.map((c) => c.id);
  expect(ids(false)).not.toContain('example');
  expect(ids(true)).toContain('example');
  const paths = (examples: boolean) => collectRoutes(undefined, examples).map((r) => r.path);
  expect(paths(false)).not.toContain('/example');
  expect(paths(true)).toContain('/example');
});

it('has an example of every extension point', () => {
  for (const [key, items] of Object.entries(collectExtensions(undefined, true))) {
    expect(
      (items as { id: string }[]).some((i) => i.id.startsWith('example')),
      key,
    ).toBe(true);
  }
});
