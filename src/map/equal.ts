import type { ReactElement } from 'react';

/** Compares plain data and React elements by what they hold, not by identity. */
export function isDeepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if ('$$typeof' in a && '$$typeof' in b) {
    // An element also points at the component that made it, which says nothing about its looks.
    const [x, y] = [a as unknown as ReactElement, b as unknown as ReactElement];
    return x.type === y.type && x.key === y.key && isDeepEqual(x.props, y.props);
  }
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every(
    (k) =>
      Object.hasOwn(b, k) &&
      isDeepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}
