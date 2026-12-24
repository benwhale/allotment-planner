import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GlyphKeySchema, StructureSchema } from '@/domain/types';
import { glyphFor } from '../glyphs';
import { TextureDefs } from '../react/Textures';
import { TEXTURE_KEYS } from '../textures';
import { CANOPY_STATES } from '../trees/canopy';
import { ArtGallery, BedStrip } from './ArtGallery';
import { SAMPLE_CROPS } from './sample-crops';

const keys = GlyphKeySchema.options;

describe('the art gallery', () => {
  it('shows every glyph at its five stages, large and small, each with a spoken name', () => {
    const { container } = render(<ArtGallery />);
    const cards = [...container.querySelectorAll<HTMLElement>('[data-glyph]')];
    expect(cards.map((card) => card.dataset.glyph).sort()).toEqual([...keys].sort());
    for (const card of cards) {
      const figures = [...card.querySelectorAll('figure')];
      expect(figures).toHaveLength(5);
      for (const figure of figures) {
        const sizes = [...figure.querySelectorAll('svg')].map((svg) => svg.getAttribute('width'));
        expect(sizes).toEqual(['120', '16']);
        expect(figure.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBeTruthy();
      }
    }
  });

  it('names the fifth stage for what it shows: ready to pick, or gone over', () => {
    render(<ArtGallery />);
    expect(screen.getByRole('img', { name: 'Climbing legume, ready' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Salad, gone over' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Salad, ready' })).toBeNull();
    expect(screen.getByRole('img', { name: 'Red lettuce, gone over' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Gooseberry, ready' })).toBeTruthy();
  });

  it('shows each sample crop in its own colour, mature and at its last stage', () => {
    const { container } = render(<ArtGallery />);
    const crops = [...container.querySelectorAll<HTMLElement>('[data-crop]')];
    expect(crops.map((crop) => crop.dataset.crop)).toEqual(SAMPLE_CROPS.map((c) => c.name));
    const pictures = (name: string) =>
      container.querySelector(`[data-crop="${name}"]`)?.querySelectorAll('svg').length;
    for (const crop of SAMPLE_CROPS) expect(pictures(crop.name)).toBe(crop.matureOnly ? 2 : 4);
    const courgette = container.querySelector('[data-crop="Courgette"]');
    expect(courgette?.innerHTML).toContain('#3F7D3A');
  });

  it('shows every texture, every kind of structure and the five states of a tree', () => {
    const { container } = render(<ArtGallery />);
    const shown = (name: string) =>
      [...container.querySelectorAll<HTMLElement>(`[data-${name}]`)].map((el) => el.dataset[name]);
    expect(shown('texture')).toEqual(TEXTURE_KEYS);
    expect(new Set(shown('structure'))).toEqual(new Set(StructureSchema.shape.kind.options));
    expect(shown('canopy')).toEqual([...CANOPY_STATES]);
    // One pattern for each texture, and every fill that names one finds it.
    const ids = [...container.querySelectorAll('pattern')].map((p) => p.id);
    expect(ids).toHaveLength(TEXTURE_KEYS.length);
    const used = [...container.innerHTML.matchAll(/url\(#([\w-]+)\)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(40);
    for (const id of used) expect(ids).toContain(id);
    expect(screen.getByRole('img', { name: 'Water butt, a third full' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Under mesh, water today' })).toBeTruthy();
    expect(container.querySelector('filter')).toBeNull();
  });

  it('turns every tile back when the map is turned, but lets paving go round with the plot', () => {
    const { container } = render(
      <svg role="img" aria-label="Patterns">
        <TextureDefs turnDeg={90} />
      </svg>,
    );
    const turn = (id: string) =>
      container.querySelector(`#${id}`)?.getAttribute('patternTransform') ?? null;
    expect(turn('art-grass')).toBe('rotate(-90)');
    expect(turn('art-soil-wet')).toBe('rotate(-90)');
    expect(turn('art-paving')).toBeNull();
    const still = render(
      <svg role="img" aria-label="Patterns">
        <TextureDefs only={['water']} />
      </svg>,
    );
    expect(still.container.querySelector('pattern')?.hasAttribute('patternTransform')).toBe(false);
  });

  it('never shows chard with the root of a beetroot', () => {
    render(<ArtGallery />);
    expect(screen.getByRole('img', { name: 'Rainbow chard, mature' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Rainbow chard, ready' })).toBeNull();
    expect(screen.getByRole('img', { name: 'Beetroot, ready' })).toBeTruthy();
  });

  it('keeps the theme of the app until one is picked, and gives it back when asked', () => {
    const { container } = render(<ArtGallery />);
    const main = container.querySelector('main');
    const choice = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });
    expect(main?.hasAttribute('data-theme')).toBe(false);
    expect(choice('As set').checked).toBe(true);
    fireEvent.click(choice('Dark'));
    expect(main?.dataset.theme).toBe('dark');
    expect(choice('Dark').checked).toBe(true);
    fireEvent.click(choice('Bright sun'));
    expect(main?.dataset.theme).toBe('sun');
    fireEvent.click(choice('As set'));
    expect(main?.hasAttribute('data-theme')).toBe(false);
  });

  it('has a row of soils for every glyph, with nothing behind the small pictures but that soil', () => {
    const { container } = render(<ArtGallery />);
    const part = container.querySelector<HTMLElement>('[data-art="small-sizes"]');
    expect(part).not.toBeNull();
    const rows = within(part as HTMLElement).getAllByRole('listitem');
    expect(rows).toHaveLength(keys.length * 3);
    for (const svg of part?.querySelectorAll('svg') ?? []) {
      expect(svg.getAttribute('data-ground')).toBe('none');
    }
  });
});

describe('a sample bed', () => {
  const hrefs = (root: ParentNode, part: string) =>
    [...root.querySelectorAll(`[data-bed="${part}"] use`)].map((use) => use.getAttribute('href'));

  it('lays the ground of every plant before any plant, as the map does', () => {
    const { container } = render(<BedStrip glyph={glyphFor('potato')} stage={3} />);
    const ground = hrefs(container, 'ground');
    const plants = hrefs(container, 'plants');
    expect(ground.length).toBeGreaterThan(8);
    expect(ground).toEqual(plants.map((href) => `${href}-ground`));
    // The ground group comes first in the document, so it is painted first.
    const groups = [...container.querySelectorAll('[data-bed]')].map((g) =>
      g.getAttribute('data-bed'),
    );
    expect(groups).toEqual(['ground', 'plants']);
    // Every symbol a plant uses is defined, and more than one variant is in use.
    const defined = new Set([...container.querySelectorAll('symbol')].map((s) => `#${s.id}`));
    for (const href of [...ground, ...plants]) expect(defined.has(href ?? '')).toBe(true);
    expect(new Set(plants).size).toBeGreaterThan(1);
  });

  it('sets the plants as far apart as the crop is grown, and closer than they spread', () => {
    const { container } = render(<BedStrip glyph={glyphFor('potato')} stage={3} />);
    const uses = [...container.querySelectorAll('[data-bed="plants"] use')];
    const xs = uses.map((use) => Number(use.getAttribute('x')));
    expect((xs[1] ?? 0) - (xs[0] ?? 0)).toBeCloseTo(glyphFor('potato').rowCm, 5);
    expect(uses[0]?.getAttribute('width')).toBe(String(glyphFor('potato').typicalCm));
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toBe(
      'Potato, mature: a bed at 30 cm apart',
    );
  });

  it('says that a green manure is sown broadcast, and sets its patches close enough to join', () => {
    const glyph = glyphFor('green-manure');
    const { container } = render(<BedStrip glyph={glyph} stage={4} />);
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toBe(
      'Green manure, ready: a bed sown broadcast',
    );
    const xs = [...container.querySelectorAll('[data-bed="plants"] use')].map((use) =>
      Number(use.getAttribute('x')),
    );
    expect((xs[1] ?? 0) - (xs[0] ?? 0)).toBeLessThan(glyph.typicalCm / 2);
  });

  it('fits every plant inside the strip', () => {
    for (const key of keys) {
      const glyph = glyphFor(key);
      const { container, unmount } = render(<BedStrip glyph={glyph} stage={3} />);
      const [, , width = 0, height = 0] = (
        container.querySelector('svg')?.getAttribute('viewBox') ?? ''
      )
        .split(' ')
        .map(Number);
      for (const use of container.querySelectorAll('[data-bed="plants"] use')) {
        const [x, y, size] = ['x', 'y', 'width'].map((name) => Number(use.getAttribute(name)));
        expect(x).toBeGreaterThanOrEqual(-0.001);
        expect(y).toBeGreaterThanOrEqual(-0.001);
        expect((x ?? 0) + (size ?? 0)).toBeLessThanOrEqual(width + 0.001);
        expect((y ?? 0) + (size ?? 0)).toBeLessThanOrEqual(height + 0.001);
      }
      unmount();
    }
  });
});
