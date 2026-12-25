import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import type { Area, New, Tree } from '@/domain/types';
import { type MapTarget, useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { flush } from '../edits';
import { KindSection } from './KindSection';
import { SizeSection } from './SizeSection';

vi.mock('@/ui/Toast', () => ({ showToast: () => {} }));

let plotId: string;

beforeEach(async () => {
  await db.open();
  ({ id: plotId } = (await repo.add('plots', aPlot())).result);
});
afterEach(async () => {
  await flush();
  useMapStore.getState().clearDrafts();
  await db.delete();
});

const area = async (over: Partial<New<Area>>): Promise<MapTarget> => {
  const shape = { type: 'rect', x: 0, y: 0, w: 300, h: 60 } as const;
  const row = { plotId, kind: 'hedge', z: 0, shape, ...over } as New<Area>;
  return { kind: 'area', id: (await repo.add('areas', row)).result.id };
};
const tree = async (over: Partial<New<Tree>> = {}): Promise<MapTarget> => {
  const place = { x: 300, y: 300, canopyRadiusCm: 150, heightCm: 300 };
  const row = { plotId, name: 'Plum tree', cropId: 'plum', evergreen: false, ...place, ...over };
  return { kind: 'tree', id: (await repo.add('trees', row)).result.id };
};
const field = (name: string) => screen.findByRole<HTMLSelectElement>('combobox', { name });
const words = (select: HTMLSelectElement) => [...select.options].map((o) => o.text);
const choose = async (name: string, word: string) => {
  const select = await field(name);
  const option = [...select.options].find((o) => o.text === word);
  if (!option) throw new Error(`No ${word} among ${words(select)}`);
  fireEvent.change(select, { target: { value: option.value } });
};

describe('what a thing is', () => {
  it('can be anything that stands or lies on a plot, each by a word of its own', async () => {
    render(<KindSection target={await area({})} />);
    const offered = words(await field('Kind'));
    expect(offered).toContain('Tree stump');
    expect(offered).toContain('Path');
    expect(offered).toEqual([...offered].sort((a, b) => a.localeCompare(b)));
    expect(new Set(offered).size).toBe(18);
  });

  it('is changed where it stands', async () => {
    const target = await area({ name: 'East hedge', evergreen: true });
    render(<KindSection target={target} />);
    expect(await screen.findByRole('switch', { name: /Evergreen/ })).toBeTruthy();
    await choose('Kind', 'Fence');
    await vi.waitFor(async () => {
      expect(await db.areas.get(target.id)).toMatchObject({ kind: 'fence', name: 'East fence' });
    });
    // Only what keeps its leaves is asked whether it does.
    await vi.waitFor(() => expect(screen.queryByRole('switch')).toBeNull());
  });

  it('says what the ground is made of, for a path', async () => {
    const target = await area({ kind: 'path', surface: 'gravel' });
    render(<KindSection target={target} />);
    expect((await field('Made of')).value).toBe('gravel');
    await choose('Made of', 'Slabs or bricks');
    await vi.waitFor(async () => {
      expect(await db.areas.get(target.id)).toMatchObject({ surface: 'paving' });
    });
  });

  it('has nothing to say of the ground under a pond', async () => {
    render(<KindSection target={await area({ kind: 'pond' })} />);
    await field('Kind');
    expect(screen.queryByRole('combobox', { name: 'Made of' })).toBeNull();
  });

  it('is one of the trees in the library, or another', async () => {
    const target = await tree();
    render(<KindSection target={target} />);
    expect(words(await field('Kind'))).toEqual(['Apple', 'Cherry', 'Pear', 'Plum', 'Another tree']);
    await choose('Kind', 'Pear');
    await vi.waitFor(async () => {
      expect(await db.trees.get(target.id)).toMatchObject({ cropId: 'pear', name: 'Pear tree' });
    });
    await choose('Kind', 'Another tree');
    await vi.waitFor(async () => {
      const row = await db.trees.get(target.id);
      expect(row).toMatchObject({ name: 'Tree' });
      expect(row).not.toHaveProperty('cropId');
    });
  });

  it('keeps a tree of the owner’s own sort as it is until somebody says otherwise', async () => {
    render(<KindSection target={await tree({ cropId: 'medlar', name: 'Medlar' })} />);
    const select = await field('Kind');
    expect(select.selectedOptions[0]?.text).toBe('Another tree');
  });

  it('may keep its leaves in winter', async () => {
    const target = await tree();
    render(<KindSection target={target} />);
    fireEvent.click(await screen.findByRole('switch', { name: /Evergreen/ }));
    await vi.waitFor(async () => {
      expect(await db.trees.get(target.id)).toMatchObject({ evergreen: true });
    });
  });
});

describe('how wide a thing is', () => {
  it('goes on from the width of the plot when a button is pressed', async () => {
    const { widthCm = 0 } = (await db.plots.get(plotId)) ?? {};
    const shape = { type: 'rect', x: 0, y: 0, w: widthCm, h: 60 } as const;
    const target = await area({ kind: 'path', shape });
    render(<SizeSection target={target} />);
    fireEvent.click(await screen.findByRole('button', { name: 'More: Across' }));
    await flush();
    expect(await db.areas.get(target.id)).toMatchObject({ shape: { w: widthCm + 10 } });
  });
});

describe('how tall a thing is', () => {
  const height = () => screen.queryByRole<HTMLInputElement>('textbox', { name: /^Height/ });

  it('is the usual height until somebody has measured it', async () => {
    const target = await area({});
    render(<SizeSection target={target} />);
    await vi.waitFor(() => expect(height()?.value).toBe('1.8'));
    fireEvent.click(screen.getByRole('button', { name: 'More: Height' }));
    await flush();
    expect(await db.areas.get(target.id)).toMatchObject({ heightCm: 190 });
  });

  it('is not mistaken for centimetres because the plot is small', async () => {
    await repo.update('plots', plotId, { widthCm: 400, heightCm: 300 });
    const target = await tree({ heightCm: 400 });
    render(<SizeSection target={target} />);
    await vi.waitFor(() => expect(height()?.value).toBe('4'));
    const heightCm = async () => (await db.trees.get(target.id))?.heightCm;
    fireEvent.click(screen.getByRole('button', { name: 'More: Height' }));
    await flush();
    expect(await heightCm()).toBe(410);
    const type = async (value: string) => {
      const field = height() as HTMLInputElement;
      fireEvent.focus(field);
      fireEvent.change(field, { target: { value } });
      fireEvent.blur(field);
      await flush();
    };
    await type('5');
    expect(await heightCm()).toBe(500);
    await type('25');
    expect(await heightCm()).toBe(2500);
    await type('320'); // off a tape
    expect(await heightCm()).toBe(320);
  });

  it('can be typed in centimetres, and no slip makes it a tower', async () => {
    const target = await area({ heightCm: 200 });
    render(<SizeSection target={target} />);
    await vi.waitFor(() => expect(height()?.value).toBe('2'));
    const heightCm = async () => {
      await flush();
      return (await db.areas.get(target.id))?.heightCm;
    };
    const type = (value: string) => {
      const field = height() as HTMLInputElement;
      fireEvent.focus(field);
      fireEvent.change(field, { target: { value } });
      return field;
    };
    // Only a tree is as tall as 30 m, so this is a low hedge.
    fireEvent.blur(type('30'));
    expect(await heightCm()).toBe(30);
    type('190');
    fireEvent.click(screen.getByRole('button', { name: 'More: Height' }));
    expect(await heightCm()).toBe(200);
    fireEvent.blur(type('19000'));
    expect(await heightCm()).toBe(3000);
  });

  it('is not asked of what is flat, or of a bed', async () => {
    const { rerender } = render(<SizeSection target={await area({ kind: 'path' })} />);
    await screen.findAllByRole('textbox');
    expect(height()).toBeNull();
    const { result: bed } = await repo.add('beds', aBed(plotId));
    rerender(<SizeSection target={{ kind: 'bed', id: bed.id }} />);
    await screen.findAllByRole('textbox');
    expect(height()).toBeNull();
  });
});
