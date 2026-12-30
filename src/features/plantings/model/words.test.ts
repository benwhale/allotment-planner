import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import {
  firstEarlyPotato,
  frost,
  garlic,
  leek,
  lettuce,
  parsnip,
  phacelia,
  rhubarb,
  tomato,
} from '@/domain/schedule/test-crops';
import { fitOf } from '@/domain/sharing';
import { fitPlants, spacingOf } from '@/domain/spacing';
import type { Crop, Planting, Shape, Support } from '@/domain/types';
import { placeIn } from './grown';
import { guestOptions } from './guests';
import { propose, usualWish, type Wish } from './propose';
import { proposalFor } from './subject';
import {
  aBed,
  aGrown,
  day,
  growing,
  libraryCrop,
  mixGround,
  onMixGround,
  threeSisters,
  toBeCleared,
} from './test-grown';
import {
  aboutWords,
  alongWords,
  cropLabel,
  cropLabels,
  cropsWords,
  dayWords,
  doneWords,
  doubtWords,
  fitWords,
  groundOfItsOwnWords,
  guestsDoneWords,
  guestWords,
  listOf,
  notThereWords,
  nounsOf,
  offerWords,
  peekWords,
  placesWords,
  proposalWords,
  putOff,
  sharedWords,
  sharersWords,
  statusWords,
  windowWords,
} from './words';

const says = (today: string, crop: Crop, over: Partial<Planting> = {}) =>
  statusWords(aGrown(today, crop, over), today);

describe('how a planting is doing', () => {
  it('says what to do first, and when', () => {
    const plan = { sowIndoors: { from: '2027-02-13', to: '2027-02-27' } };
    expect(says('2027-01-05', leek, { plan })).toBe('Sow indoors 13 to 27 Feb.');
    expect(says('2027-02-14', leek, { plan })).toBe('Sow indoors now, until Sat 27 Feb.');
    expect(says('2027-03-02', leek, { plan })).toBe(
      'Sow indoors soon. It was planned for 13 to 27 Feb.',
    );
  });

  it('says so when the season has gone by', () => {
    const plan = { sowIndoors: { from: '2027-02-13', to: '2027-02-27' } };
    expect(says('2027-08-02', leek, { plan })).toBe('It was not started in time for this season.');
  });

  it('follows young plants until they are out', () => {
    const actual = { sowIndoors: '2027-03-20' };
    expect(says('2027-04-02', tomato, { actual })).toBe(
      'Sown indoors Sat 20 Mar. Plant out from about late May.',
    );
    const hardening = { ...actual, hardenOff: '2027-05-10' };
    expect(says('2027-05-12', tomato, { actual: hardening })).toMatch(
      /^Began hardening off Mon 10 May\. Plant out from \w{3} 2\d May\.$/,
    );
    expect(says('2027-05-29', tomato, { actual: hardening })).toMatch(
      /^Began hardening off Mon 10 May\. Ready to plant out, until /,
    );
  });

  it('gives harvests as estimates', () => {
    const actual = { sowDirect: '2027-03-20' };
    expect(says('2027-04-02', parsnip, { actual })).toMatch(
      /^Sown outdoors Sat 20 Mar\. Ready to lift from about (early|mid|late) (Aug|Sep)\.$/,
    );
    expect(says('2027-11-02', parsnip, { actual })).toBe(
      'Sown outdoors Sat 20 Mar. Should be ready to lift by now.',
    );
  });

  it('says how much longer there is to pick', () => {
    const actual = { sowIndoors: '2027-03-20', plantOut: '2027-05-29', firstHarvest: '2027-08-02' };
    expect(says('2027-08-10', tomato, { actual })).toMatch(
      /^Picking since Mon 2 Aug\. Expect more until about \w+ Oct\.$/,
    );
    const potatoes = { plantOut: '2027-03-25', firstHarvest: '2027-06-20' };
    expect(says('2027-06-21', firstEarlyPotato, { actual: potatoes })).toMatch(
      /^Lifting since Sun 20 Jun\. Lift the rest by about (early|mid) Jul\.$/,
    );
    // From the very day of the last picking on, there is no more to come.
    const over = { ...actual, lastHarvest: '2027-09-05' };
    for (const day of ['2027-09-05', '2027-09-06']) {
      expect(says(day, tomato, { actual: over })).toBe('Picked from Mon 2 Aug to Sun 5 Sep.');
    }
  });

  it('knows the seasons of what crops every year', () => {
    const actual = { plantOut: '2024-03-20' };
    expect(says('2026-12-24', rhubarb, { actual, plan: {} })).toMatch(
      /^Planted Mar 2024\. Start pulling from about \w+ \w{3}\.$/,
    );
    expect(says('2027-05-10', rhubarb, { actual, plan: {} })).toMatch(
      /^Planted Mar 2024\. In season, until about /,
    );
  });

  it('says when what crops every year is to go, once no season is left before that', () => {
    const until = (day: string, today: string) =>
      says(today, rhubarb, toBeCleared(day, rhubarb, { plantOut: '2024-03-20' }));
    expect(until('2027-06-10', '2027-05-10')).toBe(
      'Planted Mar 2024. In season, until about early Jun.',
    );
    expect(until('2027-03-01', '2026-12-24')).toBe(
      'Planted Mar 2024. Clear the ground from about early Mar.',
    );
    expect(until('2027-03-01', '2027-02-20')).toBe(
      'Planted Mar 2024. Clear the ground from Mon 1 Mar.',
    );
    expect(until('2027-03-01', '2027-05-10')).toBe('Planted Mar 2024. Clear the ground now.');
    expect(says('2026-12-24', rhubarb, { actual: {}, plan: {} })).toBe(
      'Start pulling from about early Apr.',
    );
  });

  it('cuts down a green manure', () => {
    expect(says('2027-05-10', phacelia, { actual: { sowDirect: '2027-04-20' } })).toMatch(
      /^Sown outdoors Tue 20 Apr\. Cut down from about /,
    );
  });

  it('says when it went', () => {
    const actual = { plantOut: '2026-02-20', clear: '2026-08-02' };
    expect(says('2026-09-01', garlic, { actual })).toBe('Cleared Sun 2 Aug.');
    expect(says('2027-08-01', garlic, { actual })).toBe('Cleared Aug 2026.');
    expect(says('2026-09-01', garlic, { actual, failed: true })).toBe('It failed Sun 2 Aug.');
    const about = { clear: actual.clear };
    expect(says('2026-09-01', garlic, { actual, about })).toBe('Cleared about early Aug.');
    expect(says('2026-09-01', garlic, { actual, about, failed: true })).toBe(
      'It failed about early Aug.',
    );
    expect(says('2026-09-01', garlic, { failed: true })).toMatch(/^You left it out/);
  });

  it('does not make up a day for a crop from before the app, of which only the year is known', () => {
    const kept = (clear: string) => ({ seasonYear: 2025, plan: {}, actual: { clear } });
    expect(says('2026-09-01', garlic, kept('2025-10-31'))).toBe('Grew here in 2025.');
    expect(says('2026-09-01', garlic, kept('2025-08-02'))).toBe('Cleared Aug 2025.');
  });
});

describe('a proposal in a sentence or two', () => {
  const words = (today: string, crop: Crop, wish: Partial<Wish> = {}) => {
    const place = { bed: aBed, neighbours: [], frost, today };
    const growing = { crop, variety: undefined };
    const usual = usualWish(growing, place, wish);
    return proposalWords(propose(growing, { ...usual, ...wish }, place), today);
  };

  it('says how many, what to do first and when there is something to pick', () => {
    expect(words('2027-01-05', leek)).toMatch(
      /^80 leeks\. Sow indoors from 13 to 27 Feb, and lift from about (early|mid|late) \w+\.$/,
    );
    expect(words('2027-02-20', leek)).toMatch(/^80 leeks\. Sow indoors now, and lift from about /);
    expect(words('2027-04-20', phacelia)).toMatch(
      /^Phacelia\. Sow outdoors now, and cut down from about /,
    );
  });

  it('says “now” only when the days that it gives are not over', () => {
    // A plan that nobody got round to, as it is when it is opened to change it.
    const kept = [{ plan: { sowDirect: { from: '2027-03-01', to: '2027-03-07' } }, pinned: [] }];
    expect(words('2027-04-05', parsnip, { kept })).toMatch(
      /^80 parsnips\. Sow outdoors from 1 to 7 Mar\b/,
    );
    expect(words('2027-06-01', parsnip, { start: day('2027-06-01') })).toContain(
      'Sow outdoors now',
    );
  });

  it('counts repeat sowings', () => {
    const repeat = { everyDays: 14, times: 4 };
    const amount = { plants: 6 };
    expect(words('2027-01-05', lettuce, { repeat, amount })).toMatch(
      /^4 sowings of 6 hearting lettuce plants, every 14 days from 27 Mar\. Cut from about \w+ \w+ to \w+ \w+\.$/,
    );
  });

  it('takes up a crop that is growing already', () => {
    const today = '2026-12-24';
    const planted = (date: string) => ({ started: { as: 'planted', date } }) as const;
    expect(words(today, garlic, planted('2026-11-10'))).toBe(
      '80 garlic plants, planted Tue 10 Nov. Ready to lift from about early Jun.',
    );
    expect(words(today, leek, planted('2026-06-01'))).toBe(
      '80 leeks, planted out Mon 1 Jun. Should be ready to lift by now.',
    );
    // What comes back every year has a season, whenever it was first picked.
    expect(words(today, rhubarb, planted('2020-03-10'))).toMatch(
      /^\d rhubarb plants, planted Mar 2020\. Start pulling from about early Apr\.$/,
    );
    expect(words('2027-05-10', rhubarb, planted('2020-03-10'))).toMatch(
      /planted Mar 2020\. In season, until about mid Jul\.$/,
    );
    const growing = { started: { as: 'sown', date: '2027-04-20' } } as const;
    expect(words('2027-05-10', phacelia, growing)).toMatch(
      /^Phacelia, sown outdoors Tue 20 Apr\. Cut down from about /,
    );
  });
});

describe('a bed in one line', () => {
  const today = '2027-06-10';
  const out = { actual: { plantOut: '2027-06-02' } };
  const inBed = (crop: Crop) => aGrown(today, crop, out);

  it('says what is growing and what comes next', () => {
    const garlics = aGrown(today, garlic, {
      plan: { plantOut: { from: '2027-10-08', to: '2027-10-22' } },
    });
    expect(peekWords({ now: [inBed(leek)], next: [garlics] })).toBe(
      'Growing leeks. Garlic comes next, in October.',
    );
    expect(peekWords({ now: [], next: [aGrown('2027-01-05', leek)] })).toMatch(
      /^Nothing growing\. Leeks come next, in (May|June)\.$/,
    );
    expect(peekWords({ now: [], next: [] })).toBe('Nothing growing.');
  });

  it('names a few crops and counts the rest', () => {
    const many = [leek, tomato, garlic, rhubarb, firstEarlyPotato].map(inBed);
    expect(peekWords({ now: many.slice(0, 4), next: [] })).toBe(
      'Growing leeks, outdoor tomatoes, garlic and rhubarb.',
    );
    expect(peekWords({ now: many, next: [] })).toBe(
      'Growing leeks, outdoor tomatoes, garlic and 2 more.',
    );
  });
});

describe('dates', () => {
  it('have a year when they are far from today', () => {
    expect(dayWords('2027-05-14', '2027-01-05')).toBe('Fri 14 May');
    expect(dayWords('2025-05-14', '2027-01-05')).toBe('May 2025');
    expect(aboutWords('2027-05-14', '2027-01-05')).toBe('mid May');
    expect(aboutWords('2028-05-14', '2027-01-05')).toBe('mid May 2028');
  });

  it('are exact for jobs and rough for harvests', () => {
    const when = { from: '2027-07-13', to: '2027-08-27' };
    expect(windowWords('plantOut', when, '2027-01-05')).toBe('13 Jul to 27 Aug');
    expect(windowWords('firstHarvest', when, '2027-01-05')).toBe('mid Jul to late Aug');
    expect(windowWords('sowDirect', { from: '2028-03-01', to: '2028-03-14' }, '2027-01-05')).toBe(
      '1 to 14 Mar 2028',
    );
    const chosen = { from: '2027-07-13', to: '2027-07-13' };
    expect(windowWords('clear', chosen, '2027-01-05')).toBe('mid Jul');
    expect(windowWords('clear', chosen, '2027-01-05', { isChosen: true })).toBe('13 Jul');
  });
});

describe('how the plants are set out', () => {
  const bed: Shape = { type: 'rect', x: 0, y: 0, w: 300, h: 120 };
  const words = (crop: Crop, layout: Parameters<typeof fitPlants>[2], region = bed) =>
    fitWords(fitPlants(region, crop.spacing, layout), 'm');

  it('is counted in rows', () => {
    expect(words(leek, 'rows')).toBe('4 rows of 20, 15 cm apart with 30 cm between the rows');
    expect(words(tomato, 'rows', { ...bed, h: 80 })).toBe('One row of 6, 50 cm apart');
  });

  it('is counted in wigwams, or in pairs of rows', () => {
    const beans = libraryCrop('runner-bean');
    const held = (support: Support, region = bed) =>
      fitWords(fitPlants(region, spacingOf(beans, { support }), 'rows'), 'm');
    expect(held('wigwam')).toBe('2 wigwams with 9 round each, 90 cm across');
    expect(held('wigwam', { ...bed, w: 120 })).toBe('9 round a wigwam, 90 cm across');
    const squash = spacingOf(libraryCrop('winter-squash'), { support: 'wigwam' });
    const few = (plantCount: number) =>
      fitWords(fitPlants(bed, squash, 'rows', { plantCount }), 'm');
    // Squash needs more room to the edge of the bed than beans, so its wigwams are smaller.
    expect(few(2)).toBe('2 wigwams with one round each, 60 cm across');
    expect(few(1)).toBe('One round a wigwam, 60 cm across');
    const eleven = fitPlants(bed, spacingOf(beans, { support: 'wigwam' }), 'rows', {
      plantCount: 11,
    });
    expect(fitWords(eleven, 'm')).toBe('2 wigwams with up to 6 round each, 90 cm across');
    expect(held('double-row')).toBe('2 rows of 15, 20 cm apart with 55 cm between the rows');
    expect(held('double-row', { ...bed, w: 400, h: 320 })).toBe(
      '4 rows of 20 in pairs, 20 cm apart with 55 cm between two rows and 150 cm between the pairs',
    );
  });

  it('is the same each way in a block', () => {
    expect(words(lettuce, 'block')).toMatch(/^\d+ rows of (up to )?\d+, 30 cm apart each way$/);
  });

  it('does not count what is scattered', () => {
    expect(words(phacelia, 'broadcast')).toBe('Scattered over the ground and raked in');
  });

  it('says when there is one', () => {
    expect(words(rhubarb, 'single')).toBe('One, in the middle');
  });

  it('uses inches for a plot in feet', () => {
    const fit = fitPlants(bed, leek.spacing, 'rows');
    expect(fitWords(fit, 'ft')).toBe('4 rows of 20, 6 in apart with 1 ft between the rows');
  });
});

describe('crops on the same ground', () => {
  const today = '2027-01-05';
  const all = threeSisters(today);
  const [corn, beans, squash] = all;
  const place = { bed: aBed, neighbours: [], frost, today };
  const optionFor = (cropId: string, among = all as typeof all | [typeof corn]) => {
    const options = guestOptions(among, [], place, { cropOf: builtInCatalogue.crop });
    const option = options.find(({ crop }) => crop.id === cropId);
    if (!option) throw new Error(`no ${cropId}`);
    return option;
  };
  const fitIn = (id: string, others = all.slice()) => {
    const grown = others.find(({ row }) => row.id === id);
    return grown ? fitWords(fitOf(grown, aBed, others), 'm', corn.crop) : '';
  };

  it('are set out round the plants of the main crop', () => {
    expect(fitIn('climbing-french-bean')).toBe('One at the foot of each plant that they climb');
    expect(fitIn('winter-squash')).toBe('In the gaps between the sweetcorn, about 100 cm apart');
    const fewer = onMixGround(today, 'climbing-french-bean', { ...beans.row, plantCount: 6 });
    expect(fitIn('climbing-french-bean', [corn, fewer])).toBe(
      'One at the foot of 6 of the 18 plants that they climb',
    );
    const lone = onMixGround(today, 'winter-squash', { ...squash.row, plantCount: 1 });
    expect(fitIn('winter-squash', [corn, lone])).toBe('One, between the sweetcorn');
    const lettuces = onMixGround(today, 'lettuce-hearting', { hostId: 'sweetcorn' });
    expect(fitIn('lettuce-hearting', [corn, lettuces])).toMatch(
      /^2 rows of \d+ between the sweetcorn, 25 cm apart$/,
    );
  });

  it('are offered with their number, the first thing to do and what they gain', () => {
    expect(guestWords(optionFor('winter-squash', [corn]).proposal, today)).toMatch(
      /^\d plants\. Sow indoors from .+\. Their leaves cover the soil below the sweetcorn, which keeps it moist and the weeds down\.$/,
    );
    // With squash there already, there is no room for pumpkins.
    expect(guestWords(optionFor('pumpkin').proposal, today)).toBe(
      'There is no room left for them.',
    );
  });

  it('say what one does for the other when that does not follow from how they grow', () => {
    const tomatoes = onMixGround(today, 'tomato', { plan: { plantOut: day('2027-06-05') } });
    const marigolds = guestOptions([tomatoes], [], place, { cropOf: builtInCatalogue.crop });
    const words = marigolds.map(({ proposal }) => guestWords(proposal, today)).join('\n');
    // A few of them do, however much room there is.
    expect(words).toMatch(
      /^[234] plants\..* Their smell may help to keep whitefly and aphids away\.$/m,
    );
  });

  it('are planned, moved and changed under all of their names', () => {
    const proposal = propose(
      { crop: corn.crop, variety: undefined },
      usualWish({ crop: corn.crop, variety: undefined }, place),
      place,
    );
    const [here, there] = [
      { id: 'bed', name: 'Bed 5' },
      { id: 'other', name: 'Bed 2' },
    ];
    const guests = [beans.crop, squash.crop];
    const names = 'Sweetcorn, climbing French beans and winter squashes';
    expect(doneWords(proposal, here, undefined, guests)).toBe(`${names} planned in Bed 5`);
    expect(doneWords(proposal, there, { bed: here }, guests)).toBe(`${names} moved to Bed 2`);
    expect(doneWords(proposal, here, { bed: here }, guests)).toBe(`${names}: plan changed`);
    expect(doneWords(proposal, here)).toBe('21 sweetcorn plants planned in Bed 5');
    const joining = optionFor('lettuce-hearting').proposal;
    expect(doneWords(joining, here)).toMatch(
      /^\d+ hearting lettuce plants among the sweetcorn in Bed 5$/,
    );
    expect(guestsDoneWords(guests, [corn], here)).toBe(
      'Climbing French beans and winter squashes planned among the sweetcorn in Bed 5',
    );
  });

  it('are taken in by a crop that is new to their bed', () => {
    const { crop } = corn;
    const there = growing(today, { catalogue: builtInCatalogue });
    const alone = [beans, squash].map(({ row, crop }) =>
      onMixGround(today, crop.id, { ...row, hostId: undefined }),
    );
    const place = placeIn(aBed, alone, there);
    const offer = proposalFor({ crop, variety: undefined }, { around: alone }, place);
    const bed = { id: 'bed', name: 'Bed 5' };
    const others = 'climbing French beans and winter squashes';
    expect(sharersWords(offer.wish)).toBe(`with the ${others}`);
    expect(offerWords(offer, today)).toMatch(
      /^21 plants\. Sow .+\. The climbing French beans and winter squashes grow among them\.$/,
    );
    // What speaks against it is why nobody has ticked it for the user.
    const doubts = [doubtWords(squash, 'Too soon for the sweetcorn'), 'Room for 9 of the 21.'];
    expect(offerWords(offer, today, doubts)).toMatch(
      /among them\. Winter squashes: too soon for the sweetcorn\. Room for 9 of the 21\.$/,
    );
    expect(sharedWords(offer)).toBe('They grow among the sweetcorn from then on.');
    const plants = '21 sweetcorn plants';
    expect(doneWords(offer, bed)).toBe(`${plants} planned in Bed 5, with the ${others}`);
    expect(doneWords(offer, bed, { bed: { id: 'other' } })).toBe(
      `${plants} moved to Bed 5, with the ${others}`,
    );
    expect(notThereWords(offer.wish)).toBe(
      `They would not be there together with the ${others} for long enough, so they have ground of their own.`,
    );
  });

  it('say with whom they share their ground, and what that does for them', () => {
    const { proposal } = optionFor('winter-squash', [corn]);
    expect(sharersWords(proposal.wish)).toBe('among the sweetcorn');
    expect(sharersWords({})).toBeUndefined();
    expect(offerWords(proposal, today)).toBe(guestWords(proposal, today));
    expect(sharedWords(proposal)).toMatch(/^Their leaves cover the soil/);
    // Only the main crop is named, whatever else grows there.
    expect(notThereWords({ among: [corn, beans] })).toMatch(/together with the sweetcorn for/);
  });

  it('go along with a plan, or get ground of their own', () => {
    const fit = fitOf(squash, aBed, all);
    const [along, asBefore] = [
      { grown: squash, fit },
      { before: squash, cutFrom: undefined },
    ];
    expect(alongWords({ ...along, ...asBefore }, today)).toBe('2 plants. Sow indoors 18 May.');
    const clover = aGrown(today, phacelia, { layout: 'broadcast' });
    const scattered = fitPlants(mixGround, phacelia.spacing, 'broadcast');
    const sown = { ...asBefore, grown: clover, before: clover, fit: scattered };
    expect(alongWords(sown, today)).not.toMatch(/\d plant/);
    expect(groundOfItsOwnWords(corn)).toBe(
      'They were to grow among the sweetcorn. Here they have ground of their own.',
    );
  });

  it('are told with what they lose when a main crop takes them in', () => {
    const fit = fitOf(squash, aBed, all);
    const early = onMixGround(today, 'winter-squash', {
      ...squash.row,
      plan: { ...squash.row.plan, sowIndoors: day('2027-05-04'), plantOut: day('2027-06-01') },
    });
    const later = { grown: squash, fit, before: early };
    expect(alongWords({ ...later, cutFrom: 5 }, today)).toBe(
      '2 of the 5 plants. Sow indoors 18 May. It was planned for 4 May.',
    );
    expect(putOff(later)?.was.due).toEqual(day('2027-05-04'));
    expect(putOff({ grown: squash, before: squash })).toBeUndefined();
    expect(placesWords(21, 30)).toBe('Room for 21 of the 30');
  });

  it('are named once each, and counted when there are many', () => {
    const crops = all.map(({ crop }) => crop);
    expect(cropLabels([...crops, corn.crop])).toBe(
      'Sweetcorn, climbing French beans and winter squashes',
    );
    const many = [...crops, libraryCrop('leek'), libraryCrop('beetroot')];
    expect(cropsWords(many)).toBe('sweetcorn, climbing French beans, winter squashes and 2 more');
    // One more is as short as its name.
    expect(cropsWords(many.slice(0, 4))).toBe(
      'sweetcorn, climbing French beans, winter squashes and leeks',
    );
  });
});

describe('lists', () => {
  it('read as a sentence would', () => {
    expect(listOf(['leeks'])).toBe('leeks');
    expect(listOf(['leeks', 'peas', 'kale'])).toBe('leeks, peas and kale');
    expect(nounsOf([{ noun: 'leeks' }, { noun: 'kale' }, { noun: 'leeks' }])).toBe(
      'the leeks and the kale',
    );
    expect(cropLabel(firstEarlyPotato)).toBe('First early potatoes');
  });
});
