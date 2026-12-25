import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { describeReasons } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { frost } from '@/domain/schedule/test-crops';
import type { Bed, Crop, GrowItem, Planting } from '@/domain/types';
import { type Grown, placeIn } from './grown';
import {
  asPlanting,
  companionsOf,
  followersOf,
  following,
  guestOptions,
  hostIn,
  pickedOf,
  usualCompany,
} from './guests';
import { type Among, fitOf } from './mix';
import { type Listed, proposalFor, type Subject } from './subject';
import { aBed, aGrown, day, growing } from './test-grown';
import type { Own } from './when';
import { fitWords, proposalWords } from './words';

const today = '2027-01-05';
const place = { bed: aBed, neighbours: [], frost, today };
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
const names = { crops: (id: string) => cropNoun(crop(id)) };

const propose = (cropId: string, own: Own = {}) =>
  proposalFor({ crop: crop(cropId), variety: undefined }, own, place);

/** What a proposal would be once it is saved. */
const saved = (proposal: ReturnType<typeof propose>, over: Partial<Planting> = {}): Grown => {
  const where = { id: proposal.crop.id, plotId: 'plot', bedId: aBed.id };
  const { row } = asPlanting(proposal, place, where) as Grown;
  return aGrown(today, proposal.crop, { ...row, ...over }, { catalogue: builtInCatalogue });
};

const optionsFor = (among: Among, ...picked: string[]) =>
  guestOptions(among, picked, place, { cropOf: builtInCatalogue.crop });

/** The three sisters, planned in one go. */
function sisters(own: Own = {}): [Grown, Grown, Grown] {
  const corn = saved(propose('sweetcorn', own));
  const [beans, squash] = optionsFor([corn], 'climbing-french-bean', 'winter-squash')
    .filter(({ isPicked }) => isPicked)
    .map(({ proposal }) => saved(proposal));
  return [corn, beans as Grown, squash as Grown];
}

describe('what could grow among a crop', () => {
  it('is what is known to do well there, each with its number, its dates and what it gains', () => {
    const [corn] = sisters();
    expect(
      optionsFor([corn]).map(({ proposal }) => [
        proposalWords(proposal, today),
        fitWords(proposal.sowings[0]?.fit as never, 'm'),
        describeReasons(proposal.company?.reasons ?? [], names),
      ]),
    ).toMatchInlineSnapshot(`
      [
        [
          "21 climbing French bean plants. Sow outdoors from 10 to 26 Jun, and pick from about mid Aug.",
          "One at the foot of each plant that they climb",
          "They climb the sweetcorn, so they need no canes.",
        ],
        [
          "3 winter squash plants. Sow indoors from 9 to 19 May, and cut from about mid Sep.",
          "One row of 3, 100 cm apart",
          "Their leaves cover the soil below the sweetcorn, which keeps it moist and the weeds down.",
        ],
        [
          "3 pumpkin plants. Sow indoors from 9 to 19 May, and cut from about mid Sep.",
          "One row of 3, 100 cm apart",
          "Their leaves cover the soil below the sweetcorn, which keeps it moist and the weeds down.",
        ],
        [
          "40 loose-leaf lettuce plants. Sow outdoors from 22 May to 5 Jun, and cut from about early Jul.",
          "2 rows of 20, 15 cm apart with 30 cm between the rows",
          "The sweetcorn will shade them in summer, which suits them.",
        ],
        [
          "24 hearting lettuce plants. Sow indoors from 24 Apr to 8 May, and cut from about early Jul.",
          "2 rows of 12, 25 cm apart with 30 cm between the rows",
          "Picked by about early Jul, before they are in the way of the sweetcorn.",
        ],
      ]
    `);
  });

  it('is set out round those that are picked, and not offered twice', () => {
    const [corn, beans, squash] = sisters();
    const idsOf = (...among: Grown[]) =>
      optionsFor([corn, ...among]).map(({ partner }) => partner.cropId);
    expect(idsOf(beans)).not.toContain('climbing-french-bean');
    expect(idsOf(beans, squash)).toEqual(['pumpkin', 'lettuce-loose-leaf', 'lettuce-hearting']);
    // Where squash sprawls, there is no room left for pumpkins.
    const pumpkins = (...picked: string[]) =>
      optionsFor([corn], ...picked).find((option) => option.crop.id === 'pumpkin')?.proposal
        .sowings[0]?.fit;
    expect(pumpkins()).toMatchObject({ count: 3, tight: false });
    expect(pumpkins('winter-squash')).toMatchObject({ count: 1, tight: true });
  });

  it('comes to the same once it is saved, in whichever order it was ticked', () => {
    const [corn] = sisters();
    const ids = ['winter-squash', 'lettuce-loose-leaf', 'climbing-french-bean', 'lettuce-hearting'];
    const inOrder = pickedOf(optionsFor([corn], ...ids));
    // The lettuces go in first, and then the rest in the order in which they were offered.
    expect(inOrder.map(({ crop }) => crop.id)).toEqual([
      'lettuce-loose-leaf',
      'lettuce-hearting',
      'climbing-french-bean',
      'winter-squash',
    ]);
    const all = [corn, ...inOrder.map(({ proposal }, i) => saved(proposal, { createdAt: i + 1 }))];
    const stored = all.slice(1).map((g) => fitOf(g, aBed, all).positions);
    expect(companionsOf(inOrder).map(({ fit }) => fit.positions)).toEqual(stored);
    const other = pickedOf(optionsFor([corn], ...[...ids].reverse()));
    expect(other.map(({ crop }) => crop.id)).toEqual(inOrder.map(({ crop }) => crop.id));
  });

  it('is of the variety that the grow list names, with its own dates', () => {
    const [corn] = sisters();
    const item = { id: 'item', cropId: 'winter-squash', varietyId: 'uchiki-kuri' } as GrowItem;
    const options = guestOptions([corn], [], place, {
      cropOf: builtInCatalogue.crop,
      itemFor: ({ crop }) => (crop.id === item.cropId ? item : undefined),
    });
    expect(options.map((option) => [option.proposal.variety?.id, option.item?.id])).toEqual([
      [undefined, undefined],
      ['uchiki-kuri', 'item'],
      [undefined, undefined],
      [undefined, undefined],
      [undefined, undefined],
    ]);
  });
});

describe('what a crop could go in among', () => {
  const others = sisters();
  const [corn] = others;
  const hostOf = (cropId: string, all: readonly Grown[] = others) => {
    const place = placeIn(aBed, all, growing(today, { catalogue: builtInCatalogue }));
    const proposal = proposalFor({ crop: crop(cropId), variety: undefined }, {}, place);
    return hostIn(proposal, all, aBed, place)?.row.id;
  };

  it('is one that it does well with, at the same time in the same bed', () => {
    expect(hostOf('pumpkin')).toBe('sweetcorn');
    const elsewhere = { ...corn, row: { ...corn.row, bedId: 'other' } };
    expect(hostOf('pumpkin', [elsewhere])).toBeUndefined();
    const nextYear = saved(propose('sweetcorn', { start: day('2028-05-20') }));
    expect(hostOf('pumpkin', [nextYear])).toBeUndefined();
  });

  it('is else one that has the ground that it wants, but never a guest', () => {
    // Runner beans pull sweetcorn over, but there is nowhere else for them on that day.
    const place = placeIn(aBed, others, growing(today, { catalogue: builtInCatalogue }));
    const beans = proposalFor(
      { crop: crop('runner-bean'), variety: undefined },
      { start: day('2027-06-01') },
      place,
    );
    expect(beans.shares).not.toEqual([]);
    expect(hostIn(beans, others, aBed, place)?.row.id).toBe('sweetcorn');
    expect(hostIn(beans, others.slice(1), aBed, place)).toBeUndefined();
  });
});

describe('what a new crop goes in among unless the user says otherwise', () => {
  const sweetcorn = saved(propose('sweetcorn'));
  const among = (cropId: string, all: readonly Grown[], more: Partial<Subject> = {}) => {
    const place = placeIn(aBed, all, growing(today, { catalogue: builtInCatalogue }));
    const subject = { crop: crop(cropId), ...more };
    return usualCompany(subject, all, aBed, place)?.map(({ row }) => row.id);
  };

  it('is one that it does well with, where the bed has no other ground for it that year', () => {
    expect(among('climbing-french-bean', [sweetcorn])).toEqual(['sweetcorn']);
    expect(among('winter-squash', sisters().slice(0, 2))).toEqual([
      'sweetcorn',
      'climbing-french-bean',
    ]);
    const item = { seasonYear: 2027 };
    expect(among('climbing-french-bean', [sweetcorn], { item })).toEqual(['sweetcorn']);
  });

  it('is nothing where it has ground of its own', () => {
    expect(among('climbing-french-bean', [])).toBeUndefined();
    const half = saved(propose('sweetcorn', { amount: { share: 0.5 } }));
    expect(among('climbing-french-bean', [half])).toBeUndefined();
  });

  it('is nothing that it is not known to do well with', () => {
    expect(among('leek', [sweetcorn])).toBeUndefined();
    expect(among('runner-bean', [sweetcorn])).toBeUndefined();
  });

  it('is for a plan as well that comes from another bed, but not for one that is here', () => {
    const [, beans] = sisters();
    const elsewhere = { ...beans, row: { ...beans.row, bedId: 'other', hostId: undefined } };
    const other = { id: 'other', name: 'Bed 2', shape: aBed.shape };
    const from = (bed: typeof other, ...plantings: Grown[]) =>
      among('climbing-french-bean', [sweetcorn, ...plantings], { plan: { plantings, bed } });
    expect(from(other, elsewhere)).toEqual(['sweetcorn']);
    expect(from({ ...other, id: aBed.id }, elsewhere)).toBeUndefined();
    // What others are to grow among cannot be a guest itself.
    const lettuces = {
      ...beans,
      row: { ...beans.row, id: 'x', hostId: beans.row.id, bedId: 'other' },
    };
    const plan = { plantings: [elsewhere], bed: other };
    expect(
      among('climbing-french-bean', [sweetcorn, elsewhere, lettuces], { plan }),
    ).toBeUndefined();
  });

  it('is nothing at a time when that is not there', () => {
    const inBed = (own: Own) => {
      const { wish, sowings } = propose('climbing-french-bean', { among: [sweetcorn], ...own });
      return [wish.among?.map(({ row }) => row.id), sowings[0]?.from.slice(0, 4)];
    };
    expect(inBed({})).toEqual([['sweetcorn'], '2027']);
    expect(inBed({ start: day('2027-06-20') })).toEqual([['sweetcorn'], '2027']);
    expect(inBed({ start: day('2028-06-20') })).toEqual([undefined, '2028']);
    const started = { as: 'planted', date: '2026-06-01' } as const;
    expect(inBed({ started })).toEqual([undefined, '2026']);
  });

  it('is nothing where that has its drawbacks', () => {
    // Beans that are up before the sweetcorn is as tall as a foot pull it over.
    const start = day('2027-05-20');
    const item: Listed = { seasonYear: 2027, methodId: 'direct-sow', start };
    expect(among('climbing-french-bean', [sweetcorn], { item })).toBeUndefined();
    // And there is no room for pumpkins where squash sprawls.
    expect(among('pumpkin', sisters())).toBeUndefined();
  });
});

describe('what grows among a plan that is moved', () => {
  const here = { ...aBed, plotId: 'plot' };
  const bed5 = {
    ...here,
    id: 'bed-5',
    shape: { type: 'rect', x: 0, y: 0, w: 600, h: 120 },
  } satisfies Partial<Bed>;

  const moved = (all: readonly Grown[], own: Own, to: typeof here = here) => {
    const [corn] = all as [Grown];
    const proposal = proposalFor(corn, own, { ...place, bed: to });
    return following([corn], proposal, to, aBed, all, place).map(({ grown: { row }, fields }) => {
      const { bedId, plantCount, methodId, plan } = fields;
      const { sowIndoors, sowDirect = plan.plantOut } = plan;
      return { id: row.id, bedId, plantCount, methodId, sowIndoors, inTheBed: sowDirect };
    });
  };

  it('goes along, with its dates and with as many plants as there is room for', () => {
    const all = sisters();
    expect(followersOf(all.slice(0, 1), all).map(({ row }) => row.id)).toEqual([
      'climbing-french-bean',
      'winter-squash',
    ]);
    expect(moved(all, {}, bed5)).toMatchInlineSnapshot(`
      [
        {
          "bedId": "bed-5",
          "id": "climbing-french-bean",
          "inTheBed": {
            "from": "2027-06-10",
            "to": "2027-06-26",
          },
          "methodId": "direct-sow",
          "plantCount": 45,
          "sowIndoors": undefined,
        },
        {
          "bedId": "bed-5",
          "id": "winter-squash",
          "inTheBed": {
            "from": "2027-06-10",
            "to": "2027-06-20",
          },
          "methodId": "indoor-sow",
          "plantCount": 6,
          "sowIndoors": {
            "from": "2027-05-09",
            "to": "2027-05-19",
          },
        },
      ]
    `);
  });

  it('waits for a main crop that is planned for later', () => {
    const all = sisters();
    expect(moved(all, { start: day('2027-05-20') })).toMatchInlineSnapshot(`
      [
        {
          "bedId": "bed",
          "id": "climbing-french-bean",
          "inTheBed": {
            "from": "2027-07-04",
            "to": "2027-07-11",
          },
          "methodId": "indoor-sow",
          "plantCount": 21,
          "sowIndoors": {
            "from": "2027-05-22",
            "to": "2027-05-29",
          },
        },
        {
          "bedId": "bed",
          "id": "winter-squash",
          "inTheBed": {
            "from": "2027-06-14",
            "to": "2027-06-20",
          },
          "methodId": "indoor-sow",
          "plantCount": 3,
          "sowIndoors": {
            "from": "2027-05-13",
            "to": "2027-05-19",
          },
        },
      ]
    `);
  });

  it('keeps a number that is less than there was room for', () => {
    const [corn, beans, squash] = sisters();
    const few = { ...beans, row: { ...beans.row, plantCount: 6 } };
    expect(moved([corn, few, squash], {}, bed5).map(({ plantCount }) => plantCount)).toEqual([
      6, 6,
    ]);
  });

  it('stays where it is once it has been sown', () => {
    const [corn, beans, squash] = sisters();
    const sown = aGrown(
      '2027-06-20',
      beans.crop,
      { ...beans.row, actual: { sowDirect: '2027-06-18' } },
      { catalogue: builtInCatalogue },
    );
    expect(moved([corn, sown, squash], {}, bed5).map(({ id }) => id)).toEqual(['winter-squash']);
  });
});
