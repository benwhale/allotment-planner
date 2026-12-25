import { describe, expect, it } from 'vitest';
import { rotatePoint } from '../geometry';
import { type Rect, type Support, SupportSchema } from '../types';
import {
  canHaveSupport,
  type Fit,
  fitAmong,
  fitPlants,
  groupingOf,
  mostPlants,
  regionForCount,
  type Spacing,
  spacingOf,
  supportJobs,
  supportName,
  supportNeeds,
  supportNouns,
  supportOf,
  supportPieces,
  supportsFor,
} from '.';

const tall = { cm: 200, needsSupport: true };
const beans = { height: tall, supports: ['double-row' as const, 'wigwam' as const] };
const rect = (w: number, h: number): Rect => ({ type: 'rect', x: 0, y: 0, w, h });
const bed = rect(300, 120);

describe('what holds a crop up', () => {
  it('is what was picked, also where the crop needs nothing', () => {
    expect(supportOf({ support: 'wigwam' }, beans, false)).toBe('wigwam');
    expect(supportOf({ support: 'none' }, beans, false)).toBe('none');
    const squash = { height: { cm: 60, needsSupport: false }, supports: ['arch' as const] };
    expect(supportOf({ support: 'arch' }, squash, false)).toBe('arch');
    expect(supportOf({}, squash, false)).toBe('none');
  });

  it('is otherwise the usual one of a crop that has to have one', () => {
    expect(supportOf({}, beans, false)).toBe('double-row');
    const dwarf = { ...beans, height: { cm: 40, needsSupport: false } };
    expect(supportOf({}, dwarf, false)).toBe('none');
    // A crop of the user's own that says no more than that it needs one.
    expect(supportOf({}, { height: tall }, false)).toBe('canes');
    expect(supportOf({}, { height: tall, supports: [] }, false)).toBe('canes');
    // Pea sticks are too short for the tall kinds.
    const peas = (cm: number) => ({
      height: { cm, needsSupport: true },
      supports: ['sticks' as const, 'net' as const],
    });
    expect([75, 170].map((cm) => supportOf({}, peas(cm), false))).toEqual(['sticks', 'net']);
  });

  it('is nothing for a crop that climbs its host, whatever was picked for it', () => {
    expect(supportOf({}, beans, true)).toBe('none');
    expect(supportOf({ support: 'net' }, beans, true)).toBe('none');
  });

  it('is a choice for a crop that may need one, with what suits it first', () => {
    const [usual, ...others] = supportsFor(beans);
    expect(usual).toBe('double-row');
    expect(others.slice(0, 3)).toEqual(['wigwam', 'none', 'existing']);
    // Everything else can be picked as well, and nothing is there twice.
    expect(others).toContain('cage');
    expect(new Set(supportsFor(beans)).size).toBe(SupportSchema.options.length);
    expect(supportsFor(beans)).toHaveLength(SupportSchema.options.length);
    // A bush one of the same crop stands by itself, and can still have canes.
    const bush = { ...beans, height: { cm: 40, needsSupport: false } };
    expect(supportsFor(bush).slice(0, 3)).toEqual(['none', 'double-row', 'wigwam']);
    const leeks = { height: { cm: 60, needsSupport: false } };
    expect([beans, bush, { height: tall }, leeks].map(canHaveSupport)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });
});

/** Climbing beans, 20 cm apart. */
const spacing: Spacing = { inRowCm: 20, betweenRowCm: 60 };
const heldBy = (support: Support, over: Partial<Spacing> = {}): Spacing => ({
  ...spacing,
  ...over,
  grouping: groupingOf(support),
});
const rowsOf = ({ positions }: Fit) => [...new Set(positions.map(({ y }) => y))];

describe('the spacing that goes with it', () => {
  const crop = { ...beans, spacing: { inRowCm: 20, betweenRowCm: 100, perStation: 2 } };

  it('brings the rows of a double row together, and leaves those of a net as they are', () => {
    expect(spacingOf(crop)).toEqual({
      ...crop.spacing,
      betweenRowCm: 60,
      grouping: { by: 'pairs', apartCm: 60, pathCm: 150 },
    });
    expect(spacingOf(crop, { support: 'net' })).toEqual(crop.spacing);
    // The two feet of an arch are as wide apart as the crop has its rows.
    expect(spacingOf(crop, { support: 'arch' })).toMatchObject({
      betweenRowCm: 100,
      grouping: { by: 'pairs' },
    });
  });

  it('has the distances that somebody chose, whatever holds the crop up', () => {
    const own = { inRowCm: 15, betweenRowCm: 75 };
    expect(spacingOf(crop, { spacing: own })).toEqual({
      ...own,
      perStation: 2,
      grouping: { by: 'pairs', apartCm: 60, pathCm: 150 },
    });
  });
});

describe('a double row of canes', () => {
  it('fills a usual bed as two rows do', () => {
    const fit = fitPlants(bed, heldBy('double-row'), 'rows');
    expect(fit).toMatchObject({ count: 30, rows: 2, tight: false });
    expect(rowsOf(fit)).toEqual([30, 90]);
    // Two rows are what it is, so they stay that where a block had been picked before.
    expect(fitPlants(bed, heldBy('double-row'), 'block')).toEqual(fit);
  });

  it('leaves a path before the next two', () => {
    const fit = fitPlants(rect(300, 400), heldBy('double-row'), 'rows', { rowDirectionDeg: 0 });
    expect(rowsOf(fit)).toEqual([65, 125, 275, 335]);
    expect(fit.pathCm).toBe(150);
    // Beside a net each row has only the distance of the crop to the next.
    const net = fitPlants(rect(300, 400), heldBy('net'), 'rows', { rowDirectionDeg: 0 });
    expect(net.rows).toBe(6);
    expect(net.pathCm).toBeUndefined();
  });

  it('is two rows for a few plants as well, wherever there is room', () => {
    const few = regionForCount(bed, heldBy('double-row'), 'rows', 6);
    const { rowDirectionDeg } = few ?? {};
    const fit = few && fitPlants(few.region, heldBy('double-row'), 'rows', { rowDirectionDeg });
    expect(fit?.rows).toBe(2);
    // Where two do not fit, one row takes no more ground than it needs.
    const narrow = regionForCount(rect(300, 60), heldBy('double-row'), 'rows', 8);
    expect(narrow?.region.w).toBe(160);
  });

  it('is one row where there is no room for two', () => {
    const fit = fitPlants(rect(300, 80), heldBy('double-row'), 'rows');
    expect(fit).toMatchObject({ count: 15, rows: 1, tight: false });
  });
});

describe('wigwams', () => {
  const wigwam = heldBy('wigwam');

  it('have a plant at each cane, and as many of them stand there as there is room for', () => {
    const fit = fitPlants(bed, wigwam, 'rows');
    expect(fit).toMatchObject({ pattern: 'rings', count: 18, capacity: 18, tight: false });
    expect(fit.rings).toEqual([
      { at: { x: 75, y: 60 }, acrossCm: 90, canes: 9 },
      { at: { x: 225, y: 60 }, acrossCm: 90, canes: 9 },
    ]);
    for (const { x, y, row } of fit.positions) {
      const middle = row === 0 ? 75 : 225;
      expect(Math.hypot(x - middle, y - 60)).toBeCloseTo(45);
    }
    expect(mostPlants(bed, wigwam, 'rows')).toBe(18);
  });

  it('share the plants between them, and have five canes in any case', () => {
    const canesFor = (plantCount: number) => {
      const { rings = [], positions } = fitPlants(bed, wigwam, 'rows', { plantCount });
      return rings.map(({ canes }, row) => [
        canes,
        positions.filter((place) => place.row === row).length,
      ]);
    };
    expect(canesFor(11)).toEqual([
      [6, 6],
      [5, 5],
    ]);
    expect(canesFor(3)).toEqual([[5, 3]]);
  });

  it('have fewer plants of a crop that needs more ground', () => {
    const squash = fitPlants(bed, heldBy('wigwam', { inRowCm: 100 }), 'rows');
    expect(squash).toMatchObject({ count: 2, tight: false });
    expect(squash.rings?.map(({ canes }) => canes)).toEqual([5, 5]);
  });

  it('are smaller in a narrow bed, down to where one would fall over', () => {
    const narrow = fitPlants(rect(300, 75), wigwam, 'rows');
    expect(narrow.rings?.[0]?.acrossCm).toBe(55);
    expect(narrow.tight).toBe(false);
    expect(fitPlants(rect(300, 50), wigwam, 'rows').tight).toBe(true);
  });

  it('take the ground that a number of plants needs', () => {
    const found = regionForCount(bed, wigwam, 'rows', 9);
    expect(found?.region).toMatchObject({ x: 0, h: 120 });
    expect(found?.region.w).toBeGreaterThan(90);
    expect(found?.region.w).toBeLessThan(130);
  });

  it('are in nobody\u2019s way: another crop goes beside them', () => {
    const host = fitPlants(bed, wigwam, 'rows');
    const lettuces = { spacing: { inRowCm: 25, betweenRowCm: 30 }, layout: 'rows' as const };
    const fit = fitAmong(bed, host, 'between', lettuces);
    expect(fit.count).toBeGreaterThan(5);
    for (const a of fit.positions) {
      for (const b of host.positions) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(15);
    }
  });
});

describe('where it stands', () => {
  const piecesOf = (support: Support, over: Partial<Spacing> = {}, ground = bed) =>
    supportPieces(support, fitPlants(ground, heldBy(support, over), 'rows'));

  it('is over the rows, in twos where they lean on each other', () => {
    const [double, ...more] = piecesOf('double-row');
    expect(more).toEqual([]);
    expect(double).toMatchObject({ at: { x: 150, y: 60 }, deg: 0, lengthCm: 280, widthCm: 60 });
    expect(double?.feet).toHaveLength(30);
    const nets = piecesOf('net');
    expect(nets.map(({ at, lengthCm, widthCm }) => [at.y, lengthCm, widthCm])).toEqual([
      [30, 300, 0],
      [90, 300, 0],
    ]);
    // Posts at both ends and one between them.
    expect(nets[0]?.feet.map(({ x }) => x)).toEqual([-150, 0, 150]);
  });

  it('is round all of them with stakes and string, at the corners and every 1.2 m', () => {
    const [round] = piecesOf('stakes-and-string', { betweenRowCm: 45 });
    expect(round?.feet).toHaveLength(8);
    expect(round?.widthCm).toBeGreaterThan(45);
    expect(round?.widthCm).toBeLessThanOrEqual(120);
  });

  it('is one at each plant with canes, strings and cages', () => {
    for (const support of ['canes', 'strings', 'cage'] as const) {
      const [piece] = piecesOf(support, { inRowCm: 50, betweenRowCm: 75 });
      expect(piece?.feet).toHaveLength(6);
    }
  });

  it('turns with the rows', () => {
    const [double] = piecesOf('double-row', {}, rect(120, 300));
    expect(double).toMatchObject({ deg: 90, lengthCm: 280, widthCm: 60 });
    expect(double?.at.x).toBeCloseTo(60);
    expect(double?.at.y).toBeCloseTo(150);
  });

  it('is nowhere for a crop that has none, or that has no places', () => {
    expect(piecesOf('none')).toEqual([]);
    expect(piecesOf('existing')).toEqual([]);
    expect(supportPieces('sticks', fitPlants(bed, spacing, 'broadcast'))).toEqual([]);
  });

  it.each([rect(300, 120), rect(120, 300)])(
    'has a cane of a wigwam at every plant in %o',
    (ground) => {
      const fit = fitPlants(ground, heldBy('wigwam'), 'rows');
      const feet = supportPieces('wigwam', fit).flatMap(({ at, deg, feet }) =>
        feet.map((foot) => {
          const turned = rotatePoint(foot, { x: 0, y: 0 }, deg);
          return { x: at.x + turned.x, y: at.y + turned.y };
        }),
      );
      for (const { x, y } of fit.positions) {
        expect(Math.min(...feet.map((foot) => Math.hypot(foot.x - x, foot.y - y)))).toBeLessThan(
          0.1,
        );
      }
    },
  );

  it('stands in twos as well for plants that were in rows before it was a wigwam', () => {
    expect(supportPieces('wigwam', fitPlants(bed, spacing, 'rows'))).toHaveLength(1);
  });
});

describe('what it takes', () => {
  const needs = (support: Support, over: Partial<Spacing> = {}, height = tall, ground = bed) =>
    supportNeeds(support, fitPlants(ground, heldBy(support, over), 'rows'), { height });

  it('is counted from where the plants stand', () => {
    expect(needs('double-row')).toBe('30 canes of 2.4 m, and 2 more to lie along the top.');
    expect(needs('wigwam')).toBe('18 canes of 2.4 m, tied together at the top, for 2 wigwams.');
    expect(needs('double-row', {}, tall, rect(300, 80))).toBe(
      '15 canes of 2.4 m, and 2 more to lie along the top. In one row they need a stout post at each end.',
    );
    expect(needs('net')).toBe('About 6 m long in all and 2.1 m tall, on 6 posts.');
    expect(needs('net', { betweenRowCm: 100 })).toBe('About 3 m long and 2.1 m tall, on 3 posts.');
    expect(needs('arch')).toBe('About 3 m long.');
    const wide = rect(450, 400);
    expect(needs('arch', {}, tall, wide)).toBe('About 8.8 m long in all, for 2 of them.');
    const low = { cm: 75, needsSupport: true };
    expect(needs('sticks', { inRowCm: 5 }, low)).toBe('Twiggy sticks along 6 m, about 90 cm tall.');
    const tomatoes = { inRowCm: 50, betweenRowCm: 75 };
    expect(needs('canes', tomatoes)).toBe('6 canes of 2.1 m, one for each plant.');
    expect(needs('strings', tomatoes)).toBe(
      '6 strings from a wire or a bar overhead, one for each plant.',
    );
    expect(needs('cage', tomatoes)).toBe('6 cages, one round each plant.');
    expect(needs('stakes-and-string', { betweenRowCm: 45 }, { cm: 110, needsSupport: true })).toBe(
      '8 stakes of 1.2 m, with string round them every 30 cm up.',
    );
    expect(needs('wires', { inRowCm: 45, betweenRowCm: 180 })).toBe(
      '2 posts, with wires between them.',
    );
  });

  it('is tall enough for what creeps by itself', () => {
    const squash = { cm: 60, needsSupport: false };
    expect(needs('wigwam', { inRowCm: 100 }, squash)).toBe(
      '10 canes of 2.1 m, tied together at the top, for 2 wigwams.',
    );
    expect(needs('net', { inRowCm: 100 }, squash)).toMatch(/ and 1\.8 m tall/);
  });

  it('is nothing when nothing goes up', () => {
    expect(needs('none')).toBe('');
    expect(needs('existing')).toBe('');
    expect(supportJobs('none')).toBeUndefined();
    expect(supportJobs('existing')).toBeUndefined();
  });

  it('has a name to choose it by, and a job to put it up and to take it down', () => {
    expect(supportName('double-row')).toBe('Double row of canes');
    expect(supportName('existing')).toBe('Something that is there already');
    expect(supportName('none')).toBe('No support');
    expect(supportNouns(beans)).toEqual(['a double row of canes', 'a wigwam']);
    expect(supportNouns({})).toEqual([]);
    expect(supportJobs('wigwam')).toEqual({
      putUp: 'Put up a wigwam',
      takeDown: 'take down the canes',
    });
    expect(supportJobs('wigwam', 2)?.putUp).toBe('Put up 2 wigwams');
    expect(supportJobs('double-row', 2)?.putUp).toBe('Put up 2 double rows of canes');
    expect(supportJobs('canes', 2)?.putUp).toBe('Put in a cane for each');
  });
});
