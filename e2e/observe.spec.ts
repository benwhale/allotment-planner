/** Watching crops grow: what was seen of them, when they will be ready, and what that changes. */
import { expect, type Page, test } from '@playwright/test';
import { misfits, openSection, sheet } from './helpers';
import { sharpPictures, shoot } from './pictures';
import { plotFrom } from './things';

test.use(sharpPictures);

// Requests of a page that has a service worker would not pass the test.
test.use({ serviceWorkers: 'block' });

type Row = Record<string, unknown>;
const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };

/** Opens a plot whose first bed has these plantings, and nothing else growing on it. */
const plotOf = (page: Page, plantings: Row[], more: Record<string, Row[]> = {}, now?: string) =>
  plotFrom(
    page,
    (tables) => {
      const [plot] = tables.plots ?? [];
      const bedId = tables.beds?.find(({ name }) => name === 'Bed 1')?.id;
      const row = { ...meta, plotId: plot?.id, bedId, seasonYear: 2026, layout: 'rows', seed: 1 };
      tables.plantings = plantings.map((planting) => ({ ...row, plan: {}, ...planting }));
      for (const [table, rows] of Object.entries(more)) {
        tables[table] = [...(tables[table] ?? []), ...rows.map((r) => ({ ...meta, ...r }))];
      }
    },
    {},
    now ? new Date(`${now}T09:00:00+01:00`) : undefined,
  );

/** Nothing is cut off, too narrow or too small to tap. */
const fits = async (page: Page) =>
  expect(await misfits(page)).toEqual({ width: page.viewportSize()?.width, small: [] });

const on = (day: string) => ({ from: day, to: day });
const beans: Row = {
  id: 'beans',
  cropId: 'broad-bean',
  methodId: 'direct-sow',
  plan: {
    sowDirect: on('2026-04-02'),
    firstHarvest: { from: '2026-07-01', to: '2026-07-23' },
    lastHarvest: { from: '2026-07-29', to: '2026-08-20' },
    clear: { from: '2026-07-29', to: '2026-08-27' },
  },
  actual: { sowDirect: '2026-04-02' },
};
const openBed1 = (page: Page) => page.getByRole('button', { name: /^Bed 1\b/ }).press('Enter');
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click();

test('a few taps on a bed say that the beans flower, and the forecast goes by that', async ({
  page,
}, info) => {
  await plotOf(page, [beans]);
  await openBed1(page);
  await press(page, 'Log');
  await press(page, 'How it’s doing');
  const forecast = sheet(page).getByText(/^Ready to pick/);
  const before = await forecast.textContent();
  await shoot(page, 'observe-bed', info.project.name);
  await fits(page);

  await page.context().setOffline(true);
  await page.getByRole('checkbox', { name: 'Seen today: first flowers' }).click();
  await expect(forecast).not.toHaveText(before as string);
  await page.context().setOffline(false);

  await page.goto('./#/planting/beans');
  await expect(page.getByText(/^First flowers?.*seen on Mon 15 Jun/)).toBeVisible();
  await page.getByText('Harvest forecast').scrollIntoViewIfNeeded();
  await shoot(page, 'observe-planting', info.project.name);
  await fits(page);
});

test('"Not yet" on a question of Today is kept', async ({ page }, info) => {
  await plotOf(page, [beans], {
    observations: [{ id: 'o', plantingId: 'beans', date: '2026-04-25', milestone: 'germinated' }],
  });
  await page.goto('./#/today');
  const question = page.getByRole('group', { name: /^Broad beans:/ });
  await question.scrollIntoViewIfNeeded();
  await shoot(page, 'observe-today', info.project.name);
  await fits(page);
  await question.getByRole('button', { name: 'Not yet' }).click();
  await expect(question).toHaveCount(0);
});

test('a late crop comes with ways to change the plan', async ({ page }, info) => {
  const garlic = {
    id: 'garlic',
    cropId: 'garlic',
    methodId: 'autumn-sets',
    seasonYear: 2025,
    plan: {
      plantOut: on('2025-10-20'),
      firstHarvest: { from: '2026-06-01', to: '2026-06-24' },
      lastHarvest: { from: '2026-06-24', to: '2026-07-15' },
      clear: { from: '2026-06-24', to: '2026-07-22' },
    },
    actual: { plantOut: '2025-10-20' },
  };
  const leeks = {
    id: 'leeks',
    cropId: 'leek',
    methodId: 'indoor-sow',
    plan: {
      sowIndoors: on('2026-05-01'),
      plantOut: { from: '2026-07-12', to: '2026-07-19' },
      firstHarvest: { from: '2026-10-18', to: '2026-12-05' },
      lastHarvest: { from: '2027-01-16', to: '2027-03-05' },
      clear: { from: '2027-01-16', to: '2027-03-12' },
    },
    actual: { sowIndoors: '2026-05-01' },
    pinned: [{ stage: 'plantOut', sooner: 0, start: '2026-05-01' }],
  };
  const green = { milestone: 'dying-back', notYet: true };
  const observations = [{ id: 'o', plantingId: 'garlic', date: '2026-07-04', ...green }];
  await plotOf(page, [garlic, leeks], { observations }, '2026-07-05');
  await page.goto('./#/today');
  const proposal = page.getByText(/^Pot on the leeks and plant them about/);
  await proposal.first().scrollIntoViewIfNeeded();
  await shoot(page, 'adjust-today', info.project.name);
  await fits(page);
  await press(page, 'Other ways');
  await shoot(page, 'adjust-others', info.project.name);
  await press(page, 'Back');
  await press(page, 'Do that');
  await expect(page.getByRole('button', { name: 'Other ways' })).toHaveCount(0);
  await press(page, 'Undo');
  await expect(page.getByRole('button', { name: 'Other ways' })).toBeVisible();
  await press(page, 'Leave the plan');
  await expect(page.getByRole('button', { name: 'Other ways' })).toHaveCount(0);
});

test('a tree has its blossom and picking of other years side by side', async ({ page }, info) => {
  await plotFrom(page, (tables) => {
    const tree = tables.trees?.find(({ cropId }) => cropId === 'apple');
    if (!tree) throw new Error('No apple tree');
    tree.name = 'Old apple';
    const row = { ...meta, treeId: tree.id };
    tables.observations = [
      { ...row, id: '1', date: '2025-05-02', milestone: 'full-flower' },
      { ...row, id: '2', date: '2026-05-09', milestone: 'full-flower' },
    ];
    const quantity = { kind: 'rough', size: 'trug' };
    tables.harvests = [
      { ...row, id: '1', date: '2025-09-20', quantity },
      { ...row, id: '2', date: '2025-10-14', quantity, final: true },
    ];
  });
  await page.getByRole('button', { name: /^Old apple/ }).press('Enter');
  await openSection(page, 'Blossom and fruit');
  await expect(sheet(page).getByRole('columnheader', { name: '2025' })).toBeVisible();
  await shoot(page, 'observe-tree', info.project.name);
  await fits(page);
});
