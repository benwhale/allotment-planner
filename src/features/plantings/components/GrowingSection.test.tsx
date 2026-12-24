import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, repo } from '@/db';
import type { Bed, New, Planting } from '@/domain/types';
import { aBed, aPlot } from '@/test/db';
import { GrowingSection } from './GrowingSection';

let bed: Bed;

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  const { result: plot } = await repo.add('plots', aPlot());
  ({ result: bed } = await repo.add('beds', aBed(plot.id)));
});

const add = (over: Partial<New<Planting>> = {}) =>
  repo.add('plantings', {
    plotId: bed.plotId,
    bedId: bed.id,
    cropId: 'leek',
    methodId: 'indoor-sow',
    layout: 'rows',
    seasonYear: 2026,
    plan: {},
    actual: { plantOut: '2026-06-01' },
    seed: 1,
    ...over,
  });
const show = () =>
  render(<GrowingSection target={{ kind: 'bed', id: bed.id }} />, { wrapper: MemoryRouter });

describe('what is growing in a bed', () => {
  it('is nothing at first', async () => {
    show();
    expect(await screen.findByText(/^Nothing has been planted here yet/)).toBeTruthy();
  });

  it('includes what the library does not know', async () => {
    await add({ cropId: 'moon-melon' });
    show();
    expect(await screen.findByText(/^1 planting here is of a crop that is not/)).toBeTruthy();
    expect(screen.queryByText(/^Nothing has been planted/)).toBeNull();
  });

  it('counts those apart from the rest', async () => {
    await add({ cropId: 'moon-melon' });
    await add({ cropId: 'star-fruit' });
    await add();
    show();
    expect(await screen.findByText(/^2 plantings here are of a crop that is not/)).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Growing now and next' });
    expect(within(list).getAllByRole('button')).toHaveLength(1);
  });
});
