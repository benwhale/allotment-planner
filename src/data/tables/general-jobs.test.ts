import { describe, expect, it } from 'vitest';
import { MonthDaySchema } from '../../domain/types';
import { generalJobs, stepText } from './general-jobs';

const ALLOWED = [
  'https://www.rhs.org.uk/',
  'https://thenas.org.uk/',
  'https://charlesdowding.co.uk/',
  'https://www.redditchbc.gov.uk/',
  'https://www.norwich.gov.uk/',
];

describe('the general jobs', () => {
  it('have ids that can be saved for good, no two of them alike', () => {
    const ids = generalJobs.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
    // What a user has hidden goes by these. One can be added, but none may be renamed.
    expect([...ids].sort()).toEqual([
      'before-winter',
      'check-bed-boards',
      'check-nets',
      'check-stores',
      'clean-butt',
      'clean-greenhouse',
      'clean-tools',
      'cool-greenhouse',
      'cover-compost',
      'cut-grass',
      'cut-hedge',
      'drain-hose',
      'get-compost',
      'hoe-weeds',
      'holiday-watering',
      'look-for-slugs',
      'make-feed',
      'make-leaf-mould',
      'net-pond',
      'order-seed',
      'rake-beds',
      'ready-for-frost',
      'ready-to-water',
      'store-canes',
      'top-up-paths',
      'turn-compost',
      'warm-soil',
      'wash-pots',
    ]);
  });

  it.each(generalJobs.map((job) => [job.id, job] as const))('%s is in order', (_, job) => {
    expect(job.season.map((day) => MonthDaySchema.safeParse(day).success)).toEqual([true, true]);

    // Short enough to be read at a glance, and in whole sentences.
    expect(job.title.length, job.title).toBeLessThanOrEqual(46);
    expect(job.title).toMatch(/^[A-Z][^.]*$/);
    expect(job.why.length, job.why).toBeLessThanOrEqual(95);
    const how = job.how.map(stepText);
    expect(how.length).toBeLessThanOrEqual(4);
    // Whatever a plot lacks, there is something left to say.
    expect(job.how.filter((step) => typeof step === 'string').length).toBeGreaterThanOrEqual(2);
    for (const step of how) expect(step.length, step).toBeLessThanOrEqual(105);
    for (const text of [job.why, ...how]) expect(text).toMatch(/^[A-Z].*\.$/);
    for (const text of [job.title, job.why, ...how]) expect(text).not.toMatch(/[–—;!]| {2}/);

    // Only what the plot has can take the place of what stands in braces.
    if (job.title.includes('{')) expect(job.needs).toBeDefined();

    const pages = job.sources.map(({ page }) => page);
    expect(pages.length).toBeGreaterThan(0);
    expect(new Set(pages).size).toBe(pages.length);
    for (const page of pages)
      expect(
        ALLOWED.some((host) => page.startsWith(host)),
        page,
      ).toBe(true);
  });

  it('leave no month without anything to do, even on a plot with nothing but beds', () => {
    const forAll = generalJobs.filter(({ needs }) => !needs || needs === 'annual-bed');
    for (let month = 1; month <= 12; month++) {
      const day = `${String(month).padStart(2, '0')}-10`;
      const open = forAll.filter(({ season: [from, to] }) =>
        from <= to ? day >= from && day <= to : day >= from || day <= to,
      );
      expect(open.length, day).toBeGreaterThan(0);
    }
  });
});
