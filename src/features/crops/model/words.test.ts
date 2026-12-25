import { describe, expect, it } from 'vitest';
import { builtInCatalogue, builtInCrops } from '@/data/crops';
import { referenceFrost } from '@/domain/schedule';
import type { Crop } from '@/domain/types';
import {
  careWhen,
  coverFact,
  firstCropWords,
  howWords,
  jobsOf,
  milestoneFact,
  pickingWords,
  placeFact,
  resistWords,
  roomFact,
  rotationWords,
  seasonWords,
  seedLifeWords,
  soilFact,
  spell,
  successionWords,
  varietyWords,
  waterFact,
} from './words';

const frost = referenceFrost(2027);
const today = '2026-12-24';
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
const how = (id: string, methodId: string) => {
  const method = crop(id).methods.find((m) => m.id === methodId);
  return method && howWords(method);
};

describe('what a crop needs', () => {
  it('says how much room, in the units of the plot', () => {
    expect(roomFact(crop('leek'), 'm')).toEqual({
      title: '15 cm apart, with 30 cm between rows',
      detail: 'In a block, 20 cm each way. Grows about 60 cm tall.',
    });
    expect(roomFact(crop('courgette'), 'm').title).toBe('90 cm apart each way');
    expect(roomFact(crop('spring-onion'), 'm').title).toMatch(/^2.5 cm apart/);
    expect(roomFact(crop('apple'), 'm')).toEqual({
      title: '3.6 m apart, with 4 m between rows',
      detail: 'Grows about 3.5 m tall and needs support.',
    });
    expect(roomFact(crop('runner-bean'), 'm').detail).toBe(
      'Grows about 2.4 m tall and needs support: a double row of canes, a wigwam, an arch or netting.',
    );
    expect(roomFact(crop('winter-squash'), 'm').detail).toMatch(
      /tall\. Needs no support, but can have an arch, netting or a wigwam\.$/,
    );
    expect(roomFact(crop('leek'), 'ft').title).toBe('6 in apart, with 1 ft between rows');
    expect(roomFact(crop('phacelia'), 'm').title).toBe('Scattered, or in rows 15 cm apart');
  });

  it('says how thirsty it is, and when that matters', () => {
    expect(waterFact(crop('tomato'))).toEqual({
      title: 'Needs plenty of water',
      detail: 'Key times: flowering, and while the fruit swells.',
    });
    expect(waterFact(crop('phacelia'))).toEqual({ title: 'Needs little water', detail: '' });
  });

  it('says what it wants of the soil and of the place', () => {
    expect(soilFact(crop('cauliflower'))).toEqual({
      title: 'Likes manured ground',
      detail:
        'It is a hungry crop. Best at a pH of 6.5 to 7.5, so lime acid soil the winter before.',
    });
    expect(soilFact(crop('carrot')).title).toBe('Not in freshly manured ground');
    expect(placeFact(crop('courgette'))).toEqual({ title: 'Full sun', detail: 'Frost kills it.' });
  });

  it('says what follows what', () => {
    expect(rotationWords(crop('leek'), builtInCatalogue.crop)).toEqual([
      'Ideally wait 3 years before growing the onion family in the same ground again.',
      'It does well after first early potatoes, broad beans or peas.',
      'Follow with peas and beans, or the potato family.',
    ]);
    expect(rotationWords(crop('apple'), builtInCatalogue.crop)).toEqual([]);
  });
});

describe('what to do', () => {
  it('says how to sow and plant', () => {
    expect(how('leek', 'indoor-sow')).toBe(
      'Sow 1.5 cm deep. Seedlings show in 10 to 18 days. Ready to plant out at about 9 weeks old, after about a week of hardening off.',
    );
    expect(how('courgette', 'direct-sow')).toMatch(
      /^Sow 2.5 cm deep. Wait until the soil is at least 13 °C./,
    );
    expect(how('garlic', 'autumn-sets')).toMatch(/^Plant 2.5 cm deep. Shoots show in /);
    expect(how('apple', 'bare-root')).toBe('');
    expect(successionWords(crop('mizuna'))).toBe(
      'For a steady supply, sow a little every 3 weeks, up to 6 times.',
    );
    expect(successionWords(crop('leek'))).toBe('');
  });

  it('says how it is picked, by how it crops', () => {
    expect(pickingWords(crop('courgette'))).toBe(
      'Pick them every 3 days for about 3 months, or until mildew or frost comes.',
    );
    expect(pickingWords(crop('leek'))).toBe(
      'They stand in the ground for about 3 months, or until they run to seed, so lift what you need.',
    );
    expect(pickingWords(crop('sweetcorn'))).toBe(
      'Once ready, pick it within about 2 days, before frost comes.',
    );
    expect(pickingWords(crop('garlic'))).toBe(
      'Once ready, lift it within about 2 weeks, and store what is sound.',
    );
    expect(pickingWords(crop('basil'))).toBe(
      'Cut some every 10 days for about 11 weeks, or until frost comes. It grows back.',
    );
    expect(pickingWords(crop('phacelia'))).toBe(
      'Then cut it down within about 3 weeks, before frost comes.',
    );
  });

  it('says when a job comes round', () => {
    const when = (id: string) => crop(id).care.map((care) => careWhen(care, crop(id)));
    expect(when('runner-bean')).toEqual([
      'About a week before planting out',
      'About 6 weeks before picking starts',
      'As picking starts',
    ]);
    expect(when('dahlia').at(-1)).toBe('About a week after cutting ends');
    // Nobody picks this one.
    expect(when('phacelia')).toEqual(['Once it is ready']);
    expect(when('carrot')).toEqual(['About 5 weeks after sowing']);
  });

  it('says what to cover it with, and why', () => {
    expect(crop('leek').protection.map(coverFact)).toEqual([
      { title: 'Fine mesh', detail: 'From planting. Keeps out allium leaf miner and leek moth.' },
    ]);
  });

  it('rounds a length of time as people do', () => {
    expect([2, 7, 10, 14, 63, 90, 365].map(spell)).toEqual([
      'about 2 days',
      'about a week',
      'about 10 days',
      'about 2 weeks',
      'about 9 weeks',
      'about 3 months',
      'about 12 months',
    ]);
  });
});

describe('what to look for', () => {
  const signs = (id: string) =>
    (crop(id).milestones ?? []).map((milestone) => milestoneFact(milestone, crop(id)));

  it('says how near the first crop is', () => {
    expect(signs('broad-bean')).toContainEqual({
      title: 'Beans swelling in the pods',
      detail: 'Picking starts 5 to 12 days later.',
    });
    expect(signs('pea')[0]?.detail).toMatch(/^Picking starts 2 to 3 weeks later\. Water well now/);
    expect(signs('carrot')[0]?.detail).toBe('Lifting starts 2 to 3 months later.');
  });

  it('says what a sign means when it is not about the first crop', () => {
    expect(signs('onion')).toContainEqual({
      title: 'A flower stalk forming',
      detail: 'Snap it off and use that onion first, because it will not store.',
    });
  });

  it('says how long to wait for what stays for years', () => {
    expect(firstCropWords(crop('asparagus'))).toBe(
      'The first crop comes about 2 years after planting.',
    );
    expect(firstCropWords(crop('blueberry'))).toBe(
      'The first crop comes about 1 year after planting.',
    );
    expect(firstCropWords(crop('leek'))).toBe('');
  });
});

describe('the jobs of a crop', () => {
  it('has the covers, the care and what comes round every year', () => {
    const titles = jobsOf(crop('apple')).map(({ title }) => title);
    expect(titles).toContain('Mulch round the tree');
    expect(jobsOf(crop('leek')).map(({ title }) => title)[0]).toBe('Fine mesh');
    const mulch = jobsOf(crop('apple')).find(({ title }) => title === 'Mulch round the tree');
    expect(mulch?.detail).toMatch(/^Mid Feb to mid Apr\. /);
  });
});

describe('a variety', () => {
  const variety = (cropId: string, id: string) => {
    const found = builtInCatalogue.variety(cropId, id);
    if (!found) throw new Error(id);
    return found;
  };
  const nameOf = (id: string) => ({ clubroot: 'Clubroot', blight: 'Potato blight' })[id];

  it('says what sets it apart', () => {
    const said = (cropId: string, id: string) =>
      varietyWords(variety(cropId, id), crop(cropId), frost, today);
    expect(said('apple', 'greensleeves')).toBe(
      'Eating, mid-season. Pick early Sep to early Oct. RHS award.',
    );
    expect(said('broad-bean', 'aquadulce-claudia')).toBe(
      'Longpod. Best sown in November. RHS award.',
    );
    expect(varietyWords({ id: 'own', name: 'Grandad’s' }, crop('leek'), frost, today)).toBe('');
  });

  it('says what it resists', () => {
    const own = { id: 'own', name: 'Own' };
    expect(resistWords({ ...own, resistances: ['clubroot', 'blight'] }, nameOf)).toBe(
      'Resists clubroot and potato blight.',
    );
    // What the library does not know is left out.
    expect(resistWords({ ...own, resistances: ['moon-moth'] }, nameOf)).toBe('');
    expect(resistWords(own, nameOf)).toBe('');
  });
});

describe('small words', () => {
  it('gives dates that come round every year, over the new year too', () => {
    expect(seasonWords(['08-15', '09-25'])).toBe('mid Aug to late Sep');
    expect(seasonWords(['11-01', '03-15'])).toBe('early Nov to mid Mar');
  });

  it('says how long seed keeps', () => {
    expect(seedLifeWords([2, 3])).toBe('Its seed keeps for about 2 to 3 years.');
    expect(seedLifeWords([1, 1])).toBe('Its seed keeps for about 1 year.');
  });
});

describe('every crop', () => {
  const said = (crop: Crop) => [
    ...[roomFact(crop, 'm'), waterFact(crop), soilFact(crop), placeFact(crop)].flatMap((f) => [
      `${f.title}.`,
      f.detail,
    ]),
    ...crop.methods.map(howWords),
    ...crop.care.map((care) => `${careWhen(care, crop)}.`),
    ...crop.protection.map((cover) => coverFact(cover).detail),
    ...rotationWords(crop, builtInCatalogue.crop),
    ...(crop.milestones ?? []).map((milestone) => milestoneFact(milestone, crop).detail),
    ...jobsOf(crop).map(({ detail }) => detail),
    ...crop.varieties.map((variety) => varietyWords(variety, crop, frost, today)),
    ...(crop.seedLifeYears ? [seedLifeWords(crop.seedLifeYears)] : []),
    firstCropWords(crop),
    successionWords(crop),
    pickingWords(crop),
  ];

  it('is described in whole sentences', () => {
    for (const each of builtInCrops) {
      for (const text of said(each).filter(Boolean)) {
        expect(text, each.id).toMatch(/^[A-Z0-9].*[a-z0-9C]\.$/);
        expect(text, each.id).not.toMatch(/undefined|null|NaN| {2}|\.\.|·|—|\(\)/);
      }
    }
  });
});
