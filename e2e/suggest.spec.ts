import { expect, type Page, test } from '@playwright/test';
import type { GrowItem } from '../src/domain/types';
import { listForNextYear, misfits, openSection, putAway, sheet } from './helpers';

const APRIL = '2027-04-12T10:00:00';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const list = (page: Page, name: string) => page.getByRole('list', { name, exact: true });

/** The rows of the grow list as they are stored. */
const growList = (page: Page) =>
  page.evaluate(async () => {
    const settled = <T>(asked: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        asked.onsuccess = () => resolve(asked.result);
        asked.onerror = () => reject(asked.error);
      });
    const [found] = (await indexedDB.databases()).filter((d) => d.name?.startsWith('allotment'));
    const db = await settled(indexedDB.open(found?.name ?? ''));
    const rows = await settled<Partial<GrowItem>[]>(
      db.transaction('growItems').objectStore('growItems').getAll(),
    );
    db.close();
    return rows;
  });

test('a bed says what could go in it, and two taps plan that', async ({ page }) => {
  await page.clock.setFixedTime(APRIL);
  await page.goto('./#/plot');
  await page.getByRole('button', { name: /^Bed 5\b/ }).press('Enter');
  const paper = sheet(page);
  await paper.getByRole('button', { name: 'Show more' }).press('Enter');
  await paper.getByRole('button', { name: 'What could go here?' }).press('Enter');
  await expect(paper.getByText('Free now, and nothing is planned after that.')).toBeVisible();
  const ideas = list(page, 'What could go here').getByRole('button');
  await expect(ideas).toHaveCount(3);
  await paper.getByRole('button', { name: 'Show 5 more' }).press('Enter');
  await expect(list(page, 'More that could go here').getByRole('button')).toHaveCount(5);
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });

  const name = (await ideas.first().locator('.font-semibold').first().textContent()) ?? '';
  await ideas.first().press('Enter');
  await expect(paper.getByRole('heading', { name })).toBeVisible();
  await expect(paper.getByRole('radio', { name: 'As suggested' })).toBeChecked();
  await paper.getByRole('button', { name: /^Plan \d+/ }).press('Enter');
  await expect(page.getByText(/planned/).first()).toBeVisible();
});

test('planning a suggestion leaves the crop on the grow list as it was', async ({ page }) => {
  await page.clock.setFixedTime('2027-05-20T10:00:00');
  // There is seed for it, which the suggestion goes by.
  await page.goto('./#/seeds/new');
  const search = page.getByRole('searchbox', { name: 'What does it say on the packet?' });
  await search.fill('boltardy');
  await list(page, 'What it may be').getByRole('button').first().press('Enter');
  await button(page, 'Add to the box').press('Enter');
  await putAway(page, /added to the box/);

  await page.goto('./#/crops/beetroot');
  await button(page, 'Add to grow list').press('Enter');
  await putAway(page, 'Beetroot is on your grow list for 2027');
  await button(page, 'When and how much').press('Enter');
  const want = page.getByRole('dialog', { name: 'When and how much', exact: true });
  await want.getByRole('radio', { name: 'A month' }).check();
  await want.getByRole('radio', { name: 'July' }).check();
  await want.getByRole('button', { name: 'Save' }).press('Enter');
  await expect(want).toBeHidden();

  await page.goto('./#/plot');
  await page.getByRole('button', { name: /^Bed 5\b/ }).press('Enter');
  const paper = sheet(page);
  await paper.getByRole('button', { name: 'Show more' }).press('Enter');
  await paper.getByRole('button', { name: 'What could go here?' }).press('Enter');
  await list(page, 'What could go here')
    .getByRole('button')
    .filter({ hasText: /^Beetroot/ })
    .press('Enter');
  await expect(paper.getByRole('radio', { name: 'As suggested' })).toBeChecked();
  await expect(paper.getByText('Boltardy').first()).toBeAttached();
  await paper.getByRole('button', { name: /^Plan \d+/ }).press('Enter');

  await expect(page.getByText(/planned/).first()).toBeVisible();

  // What came with the suggestion is in the planting. The list has only what was put there.
  const [listed] = await growList(page);
  expect(listed).toMatchObject({ start: { from: '2027-07-01', to: '2027-07-31' } });
  expect(listed?.varietyId).toBeUndefined();
  expect(listed?.seedPacketId).toBeUndefined();
});

test('free ground is a page of My year, and Today names two at most', async ({ page }) => {
  await page.clock.install({ time: APRIL });
  await page.goto('./#/plan/gaps');
  const bed = page
    .getByRole('region')
    .or(page.locator('section'))
    .filter({
      has: page.getByRole('heading', { name: 'Bed 5', exact: true }),
    });
  await expect(bed.getByText(/^Free now/)).toBeVisible();
  await expect(list(page, 'For Bed 5').getByRole('button')).toHaveCount(2);
  // The Fruit bed is for its trees.
  await expect(page.getByRole('heading', { name: 'Fruit bed' })).toHaveCount(0);
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });

  await page.goto('./#/today/later');
  await page.clock.runFor(1000);
  await expect(list(page, 'You have ground free').getByRole('button')).toHaveCount(2);
  await button(page, 'Not now').last().press('Enter');
  await expect(page.getByText('Free ground put off for two weeks')).toBeVisible();
  await expect(list(page, 'You have ground free')).toHaveCount(0);
  await button(page, 'Undo').press('Enter');
  await page.clock.runFor(1000);
  await expect(list(page, 'You have ground free').getByRole('button')).toHaveCount(2);
});

/** The names of the crops in a list, in order. */
const cropsIn = async (page: Page, name: string) => {
  const rows = list(page, name).getByRole('button');
  await expect(rows.first()).toBeVisible();
  return rows.locator('.font-semibold:first-child').allTextContents();
};

test('a bed, Free ground and the planting form suggest the same', async ({ page }) => {
  await page.clock.setFixedTime('2027-07-14T10:00:00');
  await page.goto('./#/plan/gaps');
  const [first, second] = await cropsIn(page, 'For Bed 5');
  expect(first).toBeTruthy();
  await page.goto('./#/plot');
  await page.getByRole('button', { name: /^Bed 5\b/ }).press('Enter');
  const paper = sheet(page);
  await paper.getByRole('button', { name: 'Show more' }).press('Enter');
  await openSection(page, 'What could go here?');
  const own = await cropsIn(page, 'What could go here');
  expect(own.slice(0, 2)).toEqual([first, second]);
  await paper.getByRole('button', { name: 'Plant', exact: true }).press('Enter');
  expect(await cropsIn(page, 'Suggested for this bed')).toEqual(own);
  // It is one of those, so it is not in the rest of the list as well.
  await expect(paper.getByRole('button', { name: new RegExp(`^${first} `) })).toHaveCount(1);
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });
});

test('a bed says what a draft has for it, and leaves room for that', async ({ page }) => {
  await listForNextYear(page, 'Leek', 'Sweetcorn');
  await button(page, 'Draft my plan').press('Enter');
  const beds = page.getByRole('list', { name: /^Bed/ }).filter({ hasText: 'Leek' });
  const name = (await beds.first().getAttribute('aria-label')) ?? '';
  await page.goto('./#/plot');
  await page.getByRole('button', { name: new RegExp(`^${name}\\b`) }).press('Enter');
  const paper = sheet(page);
  await paper.getByRole('button', { name: 'Show more' }).press('Enter');
  await openSection(page, 'What could go here?');
  await expect(paper.getByText(/^Your draft has a place here for .*leeks/)).toBeVisible();
  await paper.getByRole('button', { name: 'See the draft' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Draft my plan' })).toBeVisible();
});
