import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { followersOf } from '@/domain/grow-list/company';
import { describeReasons } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { frost } from '@/domain/schedule/test-crops';
import { fitOf } from '@/domain/sharing';
import type { Bed, Crop, GrowItem, Planting } from '@/domain/types';
import { type Grown, placeIn } from './grown';
import {
  companionsOf,
  following,
  guestOptions,
  mixFrom,
  pickedOf,
  sharersFor,
  usualSharers,
} from './guests';
import { type Among, asPlanting } from './mix';
import { heldUpBy } from './propose';
import { knownFor, type Listed, proposalFor, type Subject } from './subject';
import { aBed, aGrown, day, growing } from './test-grown';
import type { Own } from './when';
import { fitWords, proposalWords } from './words';

const today = '2027-01-05';
const place = { bed: aBed, neighbours: [], frost, today };
/** The same bed on another day. */
const placeOn = (today: string) => ({ ...place, today });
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

/** The same planting on another day, with what has been done by then. */
const on = (today: string, { crop, row }: Grown, actual: Planting['actual'] = row.actual): Grown =>
  aGrown(today, crop, { ...row, actual }, { catalogue: builtInCatalogue });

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

  it('goes by what a new main crop takes in as if that had been picked', () => {
    const [, , squash] = sisters();
    const bed = { ...aBed, plotId: 'plot' };
    const mixWith = (...around: Grown[]) => {
      const offer = propose('sweetcorn', { around });
      return mixFrom(offer, following([], offer, bed, undefined, around, place), bed, place);
    };
    const pumpkins = (among = mixWith()) =>
      among &&
      optionsFor(among).find((option) => option.crop.id === 'pumpkin')?.proposal.sowings[0];
    expect(pumpkins()?.fit).toMatchObject({ count: 3, tight: false });
    // Those are its own already.
    const stored = { ...squash, row: { ...squash.row, id: 'squash', hostId: undefined } };
    const mix = mixWith(on(today, stored));
    expect(mix?.map(({ row }) => [row.id, row.hostId])).toEqual([
      ['new', undefined],
      ['squash', 'new'],
    ]);
    expect(pumpkins(mix)?.fit).toMatchObject({ count: 1, tight: true });
  });

  it('says what it does to those that are there, and those that are picked say it themselves', () => {
    const [corn, , squash] = sisters();
    const [lettuces] = optionsFor([corn], 'lettuce-loose-leaf')
      .filter(({ isPicked }) => isPicked)
      .map(({ proposal }) => saved(proposal)) as [Grown];
    const upsetIn = (among: Among, ...picked: string[]) =>
      optionsFor(among, ...picked)
        .filter((option) => option.crop.id === 'winter-squash')
        .flatMap(({ proposal: { upset = [] } }) => upset.map(({ one }) => one.crop.id));
    expect(upsetIn([corn, lettuces])).toEqual(['lettuce-loose-leaf']);
    expect(upsetIn([corn, lettuces], 'winter-squash')).toEqual(['lettuce-loose-leaf']);
    expect(upsetIn([corn], 'winter-squash', 'lettuce-loose-leaf')).toEqual([]);
    const [option] = optionsFor([corn], 'winter-squash', 'lettuce-loose-leaf').filter(
      ({ crop }) => crop.id === 'lettuce-loose-leaf',
    );
    const facts = option?.proposal.company?.reasons.map(({ fact, cropId }) => [fact, cropId]);
    expect(facts).toContainEqual(['crowded', squash.crop.id]);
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

  it('is on offer again once it has failed there', () => {
    const corn = saved(propose('sweetcorn'));
    const lettuces = saved(propose('lettuce-loose-leaf'), { hostId: corn.row.id });
    const isOffered = (among: Among) =>
      optionsFor(among).some((option) => option.crop === lettuces.crop);
    expect(isOffered([corn])).toBe(true);
    expect(isOffered([corn, lettuces])).toBe(false);
    const failed = on(today, { ...lettuces, row: { ...lettuces.row, failed: true } });
    expect(isOffered([corn, failed])).toBe(true);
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

describe('what is too late for the main crop', () => {
  const planted = { sowIndoors: '2027-04-28', plantOut: '2027-06-08' };
  const cornOn = (today: string) => on(today, sisters()[0], planted);
  const offered = (today: string, ...picked: string[]) =>
    guestOptions([cornOn(today)], picked, placeOn(today), { cropOf: builtInCatalogue.crop });
  const idsOf = (options: { crop: Crop }[]) => options.map(({ crop }) => crop.id);
  const late = (today: string) => idsOf(offered(today).filter(({ isTooLate }) => isTooLate));

  it('is said, and is never planned for a year in which that is not there', () => {
    expect(late('2027-06-20')).toEqual([]);
    expect(late('2027-07-06')).toEqual(['climbing-french-bean', 'winter-squash', 'pumpkin']);
    expect(late('2027-09-10')).toHaveLength(5);
    for (const today of ['2027-06-20', '2027-07-06', '2027-08-10']) {
      const open = offered(today).filter(({ isTooLate }) => !isTooLate);
      expect(open.map(({ proposal }) => proposal.sowings[0]?.from.slice(0, 4))).toEqual(
        open.map(() => '2027'),
      );
    }
  });

  it('is also what could only go in for its last days', () => {
    // Lettuces from pots would be in the way of the cabbages for most of the summer.
    const place = placeOn('2027-05-05');
    const { crop: cabbage } = propose('red-cabbage');
    const proposal = proposalFor({ crop: cabbage, variety: undefined }, {}, place);
    const host = asPlanting(proposal, place, { id: 'main', plotId: 'plot', bedId: aBed.id });
    const options = guestOptions([host as Grown], [], place, { cropOf: builtInCatalogue.crop });
    expect(options.map((option) => option.proposal.sowings[0]?.from.slice(5, 7))).toEqual([
      '06',
      '06',
      '06',
    ]);
  });

  it('cannot be picked, also when it was ticked while there was time', () => {
    const picked = offered('2027-07-06', 'climbing-french-bean', 'lettuce-loose-leaf');
    expect(idsOf(pickedOf(picked))).toEqual(['lettuce-loose-leaf']);
  });

  it('has ground of its own, whatever crop it is', () => {
    const today = '2027-09-10';
    const own = { among: [cornOn(today)] } satisfies Own;
    const inBed = (id: string) =>
      proposalFor({ crop: crop(id), variety: undefined }, own, placeOn(today));
    expect(inBed('broad-bean').wish.among).toBeUndefined();
    expect(inBed('broad-bean').guest).toBeUndefined();
    // Something that can still be picked before the sweetcorn is out stays among it.
    expect(
      proposalFor(
        { crop: crop('radish'), variety: undefined },
        { among: [cornOn('2027-07-20')] },
        placeOn('2027-07-20'),
      ).wish.among,
    ).toBeDefined();
  });
});

describe('what goes in among a crop of another year', () => {
  it('is started as usual, whatever can still be done this year', () => {
    const late = '2027-06-10';
    const start = { from: '2028-04-20', to: '2028-04-30' };
    const next = on(late, saved(propose('sweetcorn', { start })));
    const ways = guestOptions([next], [], placeOn(late), { cropOf: builtInCatalogue.crop }).map(
      ({ crop, proposal }) => [crop.id, proposal.wish.method.id],
    );
    const [corn] = sisters();
    expect(ways).toEqual(
      optionsFor([corn]).map(({ crop, proposal }) => [crop.id, proposal.wish.method.id]),
    );
  });
});

describe('what a crop could share its ground with', () => {
  const others = sisters();
  const [corn] = others;
  const sharersOf = (cropId: string, all: readonly Grown[], own: Own = {}, isHost = false) => {
    const place = placeIn(aBed, all, growing(today, { catalogue: builtInCatalogue }));
    const proposal = proposalFor({ crop: crop(cropId), variety: undefined }, own, place);
    const { among, around } = sharersFor(proposal, { bed: aBed, place, all }, isHost);
    return { among: among?.[0].row.id, around: around?.map(({ row }) => row.id) };
  };
  const hostOf = (cropId: string, all: readonly Grown[] = others) => sharersOf(cropId, all).among;

  it('is a main crop that it does well with, at the same time in the same bed', () => {
    expect(hostOf('pumpkin')).toBe('sweetcorn');
    const elsewhere = on(today, { ...corn, row: { ...corn.row, bedId: 'other' } });
    expect(hostOf('pumpkin', [elsewhere])).toBeUndefined();
    const nextYear = saved(propose('sweetcorn', { start: day('2028-05-20') }));
    expect(hostOf('pumpkin', [nextYear])).toBeUndefined();
  });

  it('is else all that can grow among it, which it takes in', () => {
    const guests = others.slice(1).map((g) => on(today, { ...g, row: { ...g.row, hostId: 'x' } }));
    expect(sharersOf('sweetcorn', guests)).toEqual({
      among: undefined,
      around: ['climbing-french-bean', 'winter-squash'],
    });
    expect(sharersOf('sweetcorn', guests, { start: day('2028-05-20') })).toEqual({});
  });

  it('is else a main crop that has the ground that it wants, but never a guest', () => {
    // Runner beans pull sweetcorn over, but there is nowhere else for them on that day.
    const own = { start: day('2027-06-01') };
    expect(sharersOf('runner-bean', others, own)).toEqual({ among: 'sweetcorn' });
    expect(sharersOf('runner-bean', others.slice(1), own)).toEqual({});
  });

  it('is never a main crop for one that others are to grow among', () => {
    expect(sharersOf('climbing-french-bean', [corn], {}, true)).toEqual({});
  });
});

describe('what a new crop goes in among unless the user says otherwise', () => {
  const sweetcorn = saved(propose('sweetcorn'));
  const among = (cropId: string, all: readonly Grown[], more: Partial<Subject> = {}) => {
    const place = placeIn(aBed, all, growing(today, { catalogue: builtInCatalogue }));
    const subject = { crop: crop(cropId), ...more };
    return usualSharers(subject, { bed: aBed, place, all }).among?.map(({ row }) => row.id);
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
    const inOther = (over: Partial<Planting>) =>
      on(today, { ...beans, row: { ...beans.row, bedId: 'other', ...over } });
    const elsewhere = inOther({ hostId: undefined });
    const other = { id: 'other', name: 'Bed 2', shape: aBed.shape };
    const from = (bed: typeof other, ...plantings: Grown[]) =>
      among('climbing-french-bean', [sweetcorn, ...plantings], { plan: { plantings, bed } });
    expect(from(other, elsewhere)).toEqual(['sweetcorn']);
    const here = inOther({ hostId: undefined, bedId: aBed.id });
    expect(from({ ...other, id: aBed.id }, here)).toBeUndefined();
    // What others are to grow among cannot be a guest itself.
    const lettuces = inOther({ id: 'x', hostId: beans.row.id });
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

  it('keeps its number when something else holds it up', () => {
    const { wish, company } = propose('pea', { among: [sweetcorn] });
    // It has no region, as the sweetcorn has all of the bed.
    const amount = { spots: [{ region: undefined, plantCount: 35 }] };
    expect(heldUpBy('net', { wish: { ...wish, amount }, company }, aBed).amount).toEqual({
      plants: 35,
    });
  });

  it('holds up what climbs it, whatever was picked for that in a place of its own', () => {
    const upWith = (own: Own) =>
      propose('climbing-french-bean', { support: 'wigwam', ...own }).support;
    expect(upWith({ among: [sweetcorn] })).toBe('none');
    expect(upWith({})).toBe('wigwam');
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

describe('a plan that others have taken in', () => {
  // Squash has all of the bed, and the sweetcorn came to part of it.
  const squash = saved(propose('winter-squash'), { id: 'squash' });
  const corn = saved(propose('sweetcorn', { amount: { share: 0.5 } }), { id: 'corn' });
  const taken = aGrown(
    today,
    squash.crop,
    { ...squash.row, hostId: 'corn' },
    { catalogue: builtInCatalogue },
  );
  const form = (bed: Pick<Bed, 'id' | 'shape'>, own: Own = {}) => {
    const plan = { plantings: [taken], bed: { ...aBed, name: 'Bed 1' } };
    const subject: Subject = { crop: squash.crop, plan, sharers: { among: [corn] } };
    const known = knownFor(subject, bed, { ...place, bed }).own;
    return proposalFor(squash, { ...known, ...own }, { ...place, bed });
  };

  it('keeps its own ground when its form is opened, whatever number it is to have', () => {
    expect(corn.row.region).toBeDefined();
    expect(squash.row.region).toBeUndefined();
    const [as, fewer] = [form(aBed), form(aBed, { amount: { plants: 1 } })];
    expect(as.sowings).toMatchObject([{ fit: { count: squash.row.plantCount } }]);
    expect(as.sowings[0]?.region).toBeUndefined();
    expect(as.sowings[0]?.fit.capacity).toBeGreaterThanOrEqual(squash.row.plantCount as number);
    expect(fewer.sowings).toMatchObject([{ fit: { count: 1 } }]);
    expect(fewer.sowings[0]?.region).toBeUndefined();
  });

  it('has the ground of the main crop in another bed', () => {
    const [sowing] = form({ ...aBed, id: 'bed-5' }).sowings;
    expect(sowing?.region).toEqual(corn.row.region);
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
    const there = { ...placeOn(corn.ctx.today), bed: to };
    const proposal = proposalFor(corn, own, there);
    return following([corn], proposal, to, aBed, all, there).map(({ grown: { row }, fields }) => {
      const { bedId, plantCount, methodId, plan } = fields;
      const { sowIndoors, sowDirect = plan.plantOut } = plan;
      return { id: row.id, bedId, plantCount, methodId, sowIndoors, inTheBed: sowDirect };
    });
  };
  const yearsOf = (some: ReturnType<typeof moved>) =>
    some.map(({ id, inTheBed }) => [id, inTheBed?.from.slice(0, 4)]);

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
    const few = on(today, { ...beans, row: { ...beans.row, plantCount: 6 } });
    expect(moved([corn, few, squash], {}, bed5).map(({ plantCount }) => plantCount)).toEqual([
      6, 6,
    ]);
  });

  it('goes to another year with the main crop', () => {
    const next = [
      ['climbing-french-bean', '2028'],
      ['winter-squash', '2028'],
    ];
    const inMay = sisters().map((g) => on('2027-05-25', g));
    const april = { from: '2028-04-01', to: '2028-04-30' };
    expect(yearsOf(moved(inMay, { start: april }))).toEqual(next);
    // By June it is too late for the sweetcorn, and not yet for the beans.
    const inJune = sisters().map((g) => on('2027-06-20', g));
    const along = moved(inJune, {}, bed5);
    expect(yearsOf(along).sort()).toEqual(next);
    // There are as many as there is room for among sweetcorn, although that is not coming this year.
    const numbers = new Map(along.map(({ id, plantCount }) => [id, plantCount]));
    expect(numbers.get('climbing-french-bean')).toBe(45);
    expect(numbers.get('winter-squash')).toBe(6);
  });

  it('keeps its dates when there are none at which the two would meet', () => {
    const all = sisters();
    const inWinter = { start: { from: '2027-11-01', to: '2027-11-30' } };
    expect(moved(all, inWinter).map(({ inTheBed }) => inTheBed)).toEqual(
      all.slice(1).map(({ row: { plan } }) => plan.sowDirect ?? plan.plantOut),
    );
  });

  it('stays where it is once it is in the ground', () => {
    const [corn, beans, squash] = sisters();
    const sown = on('2027-06-20', beans, { sowDirect: '2027-06-18' });
    expect(moved([corn, sown, squash], {}, bed5).map(({ id }) => id)).toEqual(['winter-squash']);
  });

  it('goes along in its pots, if the main crop will be there for it', () => {
    const [corn, beans, squash] = sisters().map((g) => on('2027-05-25', g)) as [
      Grown,
      Grown,
      Grown,
    ];
    const pots = on('2027-05-25', squash, { sowIndoors: '2027-05-12' });
    const few = on('2027-05-25', { ...pots, row: { ...pots.row, plantCount: 3 } });
    const along = moved([corn, beans, few], {}, bed5).find(({ id }) => id === squash.row.id);
    // There is room for more there, but no more were sown.
    expect(along).toMatchObject({ bedId: 'bed-5', plantCount: 3 });
    const april = { start: { from: '2028-04-01', to: '2028-04-30' } };
    expect(moved([corn, beans, few], april, bed5).map(({ id }) => id)).toEqual([beans.row.id]);
  });
});
