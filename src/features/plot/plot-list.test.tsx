import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import type { AdvisedBedWater } from '@/domain/water';
import { layoutWith } from '@/map/dev/fixtures';
import { PlotList } from './PlotList';

const waters = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@/services/water', () => ({ usePlotWater: () => ({ beds: waters }) }));

const names = ['Wet bed', 'Good bed', 'Dry bed', 'Bone dry bed', 'Patient bed', 'Hopeful bed'];
const layout = layoutWith({
  beds: names.map((name) => ({
    id: name,
    name,
    shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 },
  })),
});
const size = '3 × 1.2 m';

type Part = Pick<AdvisedBedWater, 'state'> & { action: AdvisedBedWater['advice']['action'] };
const inWater = (bed: string, { state, action }: Part) =>
  waters.set(bed, { state, advice: { action } });

/** What each row says after the name of its bed. */
const rows = () => {
  render(<PlotList layout={layout} />, { wrapper: MemoryRouter });
  const said = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
  return names.map((name) => said(name).textContent?.slice(name.length));
};

it('says how wet every bed is, and asks for water only where Today does', () => {
  inWater('Wet bed', { state: 'wet', action: 'none' });
  inWater('Good bed', { state: 'fine', action: 'none' });
  inWater('Dry bed', { state: 'soon', action: 'water' });
  inWater('Bone dry bed', { state: 'today', action: 'water' });
  inWater('Patient bed', { state: 'today', action: 'hold-off' });
  inWater('Hopeful bed', { state: 'soon', action: 'maybe-rain' });
  expect(rows()).toEqual([
    `${size}Wet`,
    `${size}Fine`,
    `${size}Water soon`,
    `${size}Water today`,
    `${size}, can wait for rainDry`,
    `${size}, can wait for rainDry`,
  ]);
});

it('says nothing of water before there is any weather', () => {
  waters.clear();
  expect(new Set(rows())).toEqual(new Set([size]));
});
