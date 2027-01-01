import { expect, type Page, test } from '@playwright/test';
import { heading, misfits } from './helpers';
import { shoot } from './pictures';
import { plotFrom } from './things';

const press = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true }).click();
/** A crop to tap, in one of the groups. */
const chip = (page: Page, crop: string) => page.getByRole('button', { name: crop, exact: true });
/** A crop on the list, with what is asked of it. */
const row = (page: Page, crop: string) => page.getByRole('group', { name: crop, exact: true });
const need = (page: Page) => page.getByText(/Your list needs|Nothing on your list yet/);

async function choose(page: Page, ...crops: string[]) {
  await page.clock.setFixedTime('2026-12-25T10:00:00');
  await page.goto('./#/plan/list');
  await press(page, /^(Choose|Add) crops$/);
  await expect(heading(page, 'What to grow')).toBeVisible();
  for (const crop of crops) {
    await chip(page, crop).click();
    await expect(chip(page, crop)).toHaveAttribute('aria-pressed', 'true');
    await expect(row(page, crop)).toBeVisible();
  }
}

test('a list is filled without typing, and becomes a draft', async ({ page }) => {
  await choose(page);
  await expect(need(page)).toHaveText('Nothing on your list yet.');
  await expect(chip(page, 'Draft my plan')).toBeDisabled();
  for (const crop of ['Leek', 'Carrot', 'Beetroot']) await chip(page, crop).click();
  await expect(need(page)).toContainText('3 crops so far. Your list needs about');

  const leek = row(page, 'Leek');
  await expect(leek).toContainText('40 plants. Half of UK growers get about 0.8 to 4 kg');
  await leek.getByRole('button', { name: /^More/ }).click();
  await expect(leek).toContainText(
    '45 plants. Half of UK growers get about 0.9 to 5 kg from that much ground. The usual for 2 people is 40.',
  );
  await leek.getByRole('button', { name: 'Must have' }).click();
  await expect(leek.getByRole('button', { name: 'Must have' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await row(page, 'Beetroot').getByRole('button', { name: 'Keep it coming' }).click();
  await expect(row(page, 'Beetroot')).toContainText('at a time');
  await page.reload();
  await expect(row(page, 'Leek')).toContainText('45 plants');

  await press(page, 'Draft my plan');
  await expect(heading(page, 'Draft my plan')).toBeVisible();
  await expect(page.getByText('All your 3 crops have a place.')).toBeVisible();
});

test('the household is set once, and the numbers follow it', async ({ page }) => {
  await choose(page, 'Leek', 'Courgette');
  await row(page, 'Leek').getByRole('button', { name: /^More/ }).click();
  await expect(row(page, 'Leek')).toContainText('45 plants');
  await expect(row(page, 'Courgette')).toContainText('3 plants.');
  await press(page, 'Change how many people you grow for');
  const people = page.getByRole('textbox', { name: 'People you grow for' });
  await expect(people).toHaveValue('2');
  await people.fill('4');
  await people.blur();
  await page.goBack();
  await expect(page.getByText('Plant numbers are for 4 people.')).toBeVisible();
  await expect(row(page, 'Courgette')).toContainText('6 plants.');
  // Their own number stays.
  await expect(row(page, 'Leek')).toContainText('45 plants');
  await expect(row(page, 'Leek')).toContainText('The usual for 4 people is 80.');
});

test('a crop is taken off again, and that can be undone', async ({ page }) => {
  await choose(page, 'Leek');
  await chip(page, 'Leek').click();
  await expect(row(page, 'Leek')).toHaveCount(0);
  await press(page, 'Undo');
  await expect(row(page, 'Leek')).toBeVisible();
  await press(page, 'Take off the list: Leek');
  // The message about it leaves the foot of the page free.
  const message = page.getByRole('dialog', { name: 'The leeks off your list' });
  const [over, foot] = [await message.boundingBox(), await need(page).boundingBox()];
  expect((over?.y ?? 0) + (over?.height ?? 0)).toBeLessThanOrEqual(foot?.y ?? 0);
  await expect(chip(page, 'Leek')).toHaveAttribute('aria-pressed', 'false');
});

test('what is added later finds a place beside the others', async ({ page }) => {
  await choose(page, 'Leek');
  await press(page, 'Draft my plan');
  await expect(page.getByRole('button', { name: /Leek, only in the draft/ })).toBeVisible();
  await press(page, 'More ways to change it');
  await press(page, 'Change what you grow');
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill('celeriac');
  await chip(page, 'Celeriac').click();
  await expect(row(page, 'Celeriac')).toBeVisible();
  await press(page, 'Open my draft');
  await expect(page.getByRole('button', { name: /Celeriac, only in the draft/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Leek, only in the draft/ })).toBeVisible();
});

test('choosing fits a phone', async ({ page }) => {
  await choose(page, 'Purple sprouting broccoli', 'Beetroot');
  const { width, small } = await misfits(page);
  expect(small).toEqual([]);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
});

test('choosing next year’s crops shows how they did, and why', async ({ page }, { project }) => {
  const now = new Date('2027-12-12T10:00:00');
  await plotFrom(
    page,
    ({ plantings, harvests, beds }) => {
      const row = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
      const grown = { ...row, plotId: beds?.[0]?.plotId, bedId: beds?.[0]?.id, layout: 'rows' };
      const season = { seasonYear: 2027, plan: {}, seed: 1, methodId: 'indoor-sow' };
      const actual = { plantOut: '2027-05-25', clear: '2027-07-14' };
      plantings?.push(
        {
          ...{ ...grown, ...season, id: 'tomatoes', cropId: 'tomato', actual, failed: true },
          failedWhy: { cause: 'disease', problemId: 'late-blight' },
        },
        { ...grown, ...season, id: 'courgettes', cropId: 'courgette', actual },
      );
      const quantity = { kind: 'rough', size: 'trug' };
      harvests?.push({
        ...{ ...row, id: 'picked', plantingId: 'courgettes', date: '2027-07-10', quantity },
      });
    },
    {},
    now,
  );
  await page.goto('./#/plan/choose?season=2028');
  await expect(heading(page, 'What to grow')).toBeVisible();
  const results = page.getByRole('list', { name: 'How it went last time' });
  const rows = results.getByRole('listitem');
  await expect(rows.first()).toContainText('Failed in 2027. Blight.');
  await expect(rows.first()).toContainText('resist blight.');
  await expect(rows.nth(1)).toContainText('Did well in 2027. Picked once: 1 trug.');
  await shoot(page, 'choose-results', project.name);

  await rows
    .first()
    .getByRole('button', { name: /^Grow again/ })
    .click();
  await expect(row(page, 'Tomato, outdoor')).toContainText('Failed in 2027. Blight.');
  const { width, small } = await misfits(page);
  expect(small).toEqual([]);
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);

  await row(page, 'Tomato, outdoor').scrollIntoViewIfNeeded();
  await shoot(page, 'choose-results-list', project.name);

  await press(page, 'Draft my plan');
  await page.getByRole('button', { name: /Tomato, outdoor, only in the draft/ }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Tomato, outdoor .* of the bed/ })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Tomato, outdoor' });
  await expect(sheet).toContainText('Failed in 2027. Blight.');
  await shoot(page, 'draft-results', project.name);

  await page.goto('./#/crops/tomato');
  await expect(page.getByText('Failed in 2027.')).toBeVisible();
  await shoot(page, 'crop-results', project.name);
});
