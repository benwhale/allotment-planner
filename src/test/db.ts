import { onTestFinished } from 'vitest';
import { createRepo, type RepoOptions } from '../db/repo';
import { createDb } from '../db/schema';
import type { Bed, New, Plot } from '../domain/types';

let count = 0;

/** A fresh database and repository with a clock the test controls. Removed when the test ends. */
export function testDb(options: Omit<RepoOptions, 'now'> = {}) {
  const db = createDb(`test-${++count}-${Math.random()}`);
  const clock = { now: Date.UTC(2027, 3, 10, 12) };
  const repo = createRepo(db, { now: () => clock.now, ...options });
  onTestFinished(() => db.delete());
  return { db, repo, clock };
}

export const aPlot = (over: Partial<New<Plot>> = {}): New<Plot> => ({
  name: 'Test plot',
  widthCm: 1000,
  heightCm: 500,
  northBearingDeg: 0,
  ground: 'grass',
  defaults: { soil: 'loam', wateringMethod: 'can', canLitres: 10, hoseLitresPerMin: 12 },
  ...over,
});

export const aBed = (plotId: string, over: Partial<New<Bed>> = {}): New<Bed> => ({
  plotId,
  name: 'Bed 1',
  shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 },
  z: 0,
  use: 'annual',
  soil: 'loam',
  soilDepthCm: null,
  raised: false,
  cover: 'open',
  mulch: 'none',
  exposure: 'normal',
  slope: false,
  ...over,
});
