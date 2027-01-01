import { expect, type Locator, type Page, test } from '@playwright/test';
import type { Planting } from '../src/domain/types';
import {
  heading,
  mapAtRest,
  misfits,
  openSection,
  sheet,
  sheetAtRest,
  showLayer,
  tab,
} from './helpers';
import { sharpPictures, shoot } from './pictures';
import { plotFrom, plotWith, shed } from './things';

test.use(sharpPictures);

test.use({ serviceWorkers: 'block' }); // for the made-up weather

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
const on = (day: string) => ({ from: day, to: day });

/** One summer that was logged up to 15 June 2026, which is today, and the plan for what follows. */
async function openPlot(page: Page) {
  await plotFrom(page, (tables) => {
    const grow = (bed: string, cropId: string, methodId: string, more: Partial<Planting>) =>
      tables.plantings?.push({
        ...meta,
        id: `${bed} ${cropId}`,
        plotId: tables.plots?.[0]?.id,
        bedId: tables.beds?.find(({ name }) => name === bed)?.id,
        cropId,
        methodId,
        layout: 'rows',
        seasonYear: 2026,
        plan: {},
        actual: {},
        seed: 1,
        ...more,
      });
    grow('Bed 5', 'broad-bean', 'direct-sow', {
      plan: {
        firstHarvest: on('2026-06-20'),
        lastHarvest: on('2026-07-20'),
        clear: on('2026-07-24'),
      },
      actual: { sowDirect: '2026-03-15' },
    });
    grow('Bed 5', 'garlic', 'autumn-sets', {
      seasonYear: 2027,
      plan: {
        plantOut: on('2026-10-15'),
        firstHarvest: on('2027-06-25'),
        lastHarvest: on('2027-07-05'),
        clear: on('2027-07-05'),
      },
    });
    grow('Bed 4', 'potato-maincrop', 'tubers', {
      plan: {
        firstHarvest: on('2026-08-20'),
        lastHarvest: on('2026-09-12'),
        clear: on('2026-09-12'),
      },
      actual: { plantOut: '2026-04-15' },
    });
  });
  await mapAtRest(page);
}

const strip = (page: Page) => page.locator('[data-strip] .touch-none');
const slider = (page: Page) => page.getByRole('slider', { name: 'Date shown on the plot' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const bed = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** What the title bar says of the day. */
const sentence = (page: Page) => page.getByRole('main').getByRole('paragraph').first();
const boxOf = async (thing: Locator) => {
  const box = await thing.boundingBox();
  if (!box) throw new Error('It is not on the screen');
  return box;
};
/** On the strip, so many months after New Year. */
async function onStrip(page: Page, months: number) {
  const { x, y, width, height } = await boxOf(strip(page));
  return [x + (width * months) / 12, y + height * 0.7] as const;
}
const tapStrip = async (page: Page, months: number) =>
  page.touchscreen.tap(...(await onStrip(page, months)));
/** The first tap only opens the mode, and the next one is for a day. */
async function openStrip(page: Page) {
  await tapStrip(page, 5);
  await expect(heading(page, 'Today, 15 June')).toBeVisible();
}

test('the plot is on another day, and lies where it did', async ({ page }) => {
  await openPlot(page);
  const zoom = await mapAtRest(page);
  const places = async () => [
    await mapAtRest(page),
    await boxOf(bed(page, /^Bed 5\b/)),
    await boxOf(strip(page)),
  ];
  const before = await places();
  // A tap, or a drop of rain, starts it without a change of the day.
  await tapStrip(page, 9.5);
  await expect(heading(page, 'Today, 15 June')).toBeVisible();
  await expect(sentence(page)).toHaveText('Drag the flag, or tap a month.');
  await expect(tab(page, 'Today')).toHaveCount(0);
  expect(await places()).toEqual(before);

  await tapStrip(page, 9.6);
  await expect(heading(page, '19 October 2026')).toBeVisible();
  await expect(bed(page, 'Bed 5, Garlic')).toBeVisible();
  await expect(bed(page, 'Bed 4, empty')).toBeVisible();
  expect(await mapAtRest(page)).toBeCloseTo(zoom, 6);

  await button(page, 'Back to today').click();
  await expect(heading(page, 'My plot')).toBeVisible();
  await expect(bed(page, /^Bed 5, Broad beans/)).toBeVisible();
  await expect(tab(page, 'Today')).toBeVisible();
  expect(await places()).toEqual(before);
});

test('a bed that is moved lies where it was on the days before', async ({ page }, { project }) => {
  await plotFrom(page, ({ beds }) => {
    for (const bed of beds ?? []) bed.createdAt = 0;
  });
  await mapAtRest(page);
  const place = async (name: RegExp) => {
    await mapAtRest(page);
    return boxOf(bed(page, name));
  };
  const before = await place(/^Bed 5\b/);

  await button(page, 'Edit layout').click();
  await bed(page, /^Bed 5\b/).press('Enter');
  await expect(sheet(page).getByRole('heading', { name: 'Bed 5' })).toBeVisible();
  await sheetAtRest(page);
  await openSection(page, 'Size and place');
  const left = sheet(page).getByRole('textbox', { name: /^From the left/ });
  await left.fill(String(Number(await left.inputValue()) + 1));
  await left.press('Enter');
  await openSection(page, 'When it changed');
  await expect(sheet(page).getByText('Days before 15 June 2026 show this bed')).toBeVisible();
  await shoot(page, 'when-a-bed-changed', project.name);
  expect((await misfits(page)).small).toEqual([]);
  await page.goBack();
  await button(page, 'Done').click();
  await mapAtRest(page);
  await page.goto('./#/plot');
  await page.reload();
  const after = await place(/^Bed 5\b/);
  expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeGreaterThan(10);

  await openStrip(page);
  await tapStrip(page, 2.25);
  await expect(heading(page, '9 March 2026')).toBeVisible();
  expect(await place(/^Bed 5\b/)).toEqual(before);

  // What grew in it goes with the bed, and the question about an earlier year says so.
  const asks = page.getByText('Bed 5 has been moved or resized since 2025.');
  await page.goto('./#/plan/before');
  await bed(page, /^Bed 5\b/).click();
  await expect(asks).toBeVisible();

  // It was drawn in the wrong place, so it was never there.
  await page.goto('./#/plot');
  await page.reload();
  await button(page, 'Edit layout').click();
  await bed(page, /^Bed 5\b/).press('Enter');
  await openSection(page, 'When it changed');
  await button(page, 'I only put the drawing right').click();
  await expect(page.getByText('Drawing of Bed 5 put right')).toBeVisible();
  await page.goto('./#/plot');
  await page.reload();
  await openStrip(page);
  await tapStrip(page, 2.25);
  await expect(heading(page, '9 March 2026')).toBeVisible();
  expect(await place(/^Bed 5\b/)).toEqual(after);
});

test('a pull at the strip goes through the year at once', async ({ page }) => {
  await openPlot(page);
  await page.mouse.move(...(await onStrip(page, 5.5)));
  await page.mouse.down();
  await page.mouse.move(...(await onStrip(page, 7.5)), { steps: 6 });
  await expect(heading(page, '17 August 2026')).toBeVisible();
  await expect(bed(page, 'Bed 5, empty, Garlic in October')).toBeVisible();
  await page.mouse.move(...(await onStrip(page, 2.25)), { steps: 6 });
  await page.mouse.up();
  await expect(heading(page, '9 March 2026')).toBeVisible();
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '9 March 2026, what was logged');
});

test('weeks and years have buttons, and go as far as there is something to see', async ({
  page,
}) => {
  await openPlot(page);
  await openStrip(page);
  await button(page, 'Week back').click();
  await expect(heading(page, '8 June 2026')).toBeVisible();
  await button(page, 'Year after').click();
  await expect(heading(page, '7 June 2027')).toBeVisible();
  await expect(bed(page, 'Bed 5, Garlic')).toBeVisible();
  await expect(button(page, 'Year after')).toBeDisabled();
  await button(page, 'Year before').click();
  await expect(heading(page, '8 June 2026')).toBeVisible();
  // The strawberries went in that year, and nothing was logged before.
  await button(page, 'Year before').click();
  await expect(heading(page, '9 June 2025')).toBeVisible();
  await expect(button(page, 'Year before')).toBeDisabled();
});

test('the sheet of a bed goes along with the day, and Back closes it first', async ({ page }) => {
  await openPlot(page);
  await openStrip(page);
  await tapStrip(page, 7.5);
  await bed(page, 'Bed 5, empty, Garlic in October').press('Enter');
  await expect(sheet(page).getByRole('heading', { name: 'Bed 5', exact: true })).toBeVisible();
  await expect(sheet(page)).toContainText('until garlic');
  // Nothing in it is about today, or writes down something that was done.
  await expect(sheet(page).getByRole('button', { name: 'Watered' })).toHaveCount(0);
  await sheetAtRest(page);
  // It rests on the strip, which stays in reach.
  await tapStrip(page, 9.6);
  await expect(sheet(page)).toContainText('Growing garlic');
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(heading(page, '19 October 2026')).toBeVisible();
  await page.goBack();
  await expect(heading(page, 'My plot')).toBeVisible();
});

test('the layer stays on, for the day that is shown', async ({ page }) => {
  await openPlot(page);
  await showLayer(page, 'Gaps');
  await page.goBack();
  await expect(bed(page, /^Bed 5, Broad beans/)).toBeVisible();
  await openStrip(page);
  await tapStrip(page, 7.5);
  await expect(
    bed(page, 'Bed 5, empty, Garlic in October, Free for 8 weeks, until garlic'),
  ).toBeVisible();
  await expect(button(page, 'Hide Gaps')).toBeVisible();
  await button(page, 'Back to today').click();
  await expect(button(page, 'Hide Gaps')).toBeVisible();
});

test('needs no finger', async ({ page }) => {
  await openPlot(page);
  await page.getByRole('button', { name: 'Today, 15 Jun. Show another date' }).press('Enter');
  await expect(slider(page)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(heading(page, '22 June 2026')).toBeVisible();
  await page.keyboard.press('End');
  await expect(heading(page, '28 December 2026')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(heading(page, '5 January 2026')).toBeVisible();
  await expect(sentence(page)).toHaveText('7 of 12 beds were empty.');
  await page.keyboard.press('Escape');
  await expect(heading(page, 'My plot')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Today, 15 Jun. Show another date' }),
  ).toBeFocused();
});

test('keeps the day, the mode and the sheet when the phone is turned', async ({ page }) => {
  const [upright, sideways] = [
    { width: 402, height: 874 },
    { width: 874, height: 402 },
  ];
  await page.setViewportSize(upright);
  await openPlot(page);
  await openStrip(page);
  await tapStrip(page, 9.6);
  await bed(page, 'Bed 5, Garlic').press('Enter');
  for (const size of [sideways, upright]) {
    await page.setViewportSize(size);
    await expect(sheet(page)).toContainText('Growing garlic');
    await expect(slider(page)).toHaveAttribute('aria-valuetext', '19 October 2026, the plan');
    await expect(button(page, 'Week on')).toBeVisible();
  }
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await page.setViewportSize(sideways);
  await expect(heading(page, '19 October 2026')).toBeVisible();
  await button(page, 'Back to today').click();
  await expect(heading(page, 'My plot')).toBeVisible();
});

test('fits a phone, however small, and one on its side', async ({ page }) => {
  await openPlot(page);
  for (const [width, height] of [
    [360, 640],
    [402, 874],
    [667, 375],
    [874, 402],
  ] as const) {
    await page.setViewportSize({ width, height });
    await mapAtRest(page);
    expect(await misfits(page), `${width} at rest`).toEqual({ width, small: [] });
    await opener(page).press('Enter');
    await expect(button(page, 'Week on')).toBeVisible();
    await button(page, 'Week on').click();
    expect(await misfits(page), `${width} in the mode`).toEqual({ width, small: [] });
    await bed(page, /^Bed 5\b/).press('Enter');
    await expect(sheet(page)).toBeVisible();
    await sheetAtRest(page);
    expect(await misfits(page), `${width} with a bed`).toEqual({ width, small: [] });
    await page.goBack();
    await page.goBack();
    await expect(heading(page, 'My plot')).toBeVisible();
  }
});
/** The strip at rest is a button. Beside a panel there is only room for a small one. */
const opener = (page: Page) => page.getByRole('button', { name: /Show another date$/ }).first();

test('pictures of another day', async ({ page }, info) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await openPlot(page);
  await shoot(page, 'date-rest', info.project.name);
  await openStrip(page);
  await tapStrip(page, 7.5);
  await shoot(page, 'date-august', info.project.name);
  await bed(page, 'Bed 5, empty, Garlic in October').press('Enter');
  await sheetAtRest(page);
  await shoot(page, 'date-bed', info.project.name);
  await page.setViewportSize({ width: 874, height: 402 });
  await shoot(page, 'date-bed-sideways', info.project.name);
  await page.goBack();
  await shoot(page, 'date-sideways', info.project.name);
});

test('changes nothing on the plot as it is', async ({ page }) => {
  await plotWith(page, [shed]);
  await mapAtRest(page);
  await showLayer(page, 'Water butts');
  await page.goBack();
  const tips = page.getByRole('button', { name: /^\d+ tips?$/ });
  await expect(tips).toBeVisible();
  await openStrip(page);
  await expect(tips).toHaveCount(0);
  await page.getByRole('button', { name: /^View/ }).click();
  await expect(button(page, 'Turn the plot left')).toBeVisible();
  await expect(button(page, 'Show as a list')).toHaveCount(0);
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await page.getByRole('button', { name: /^Shed/ }).press('Enter');
  await expect(sheet(page)).toContainText('Go back to today');
});

test('makes way for a form that is open beside the plot', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPlot(page);
  await expect(slider(page).or(opener(page)).first()).toBeVisible();
  await page.goto(`./#/plot/bed/${await bedId(page)}?do=plant`);
  await expect(page.getByRole('searchbox').or(page.getByRole('combobox')).first()).toBeVisible();
  await expect(page.locator('[data-strip]')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('[data-strip]')).toHaveCount(1);
});

async function bedId(page: Page): Promise<string> {
  // On a computer, Today stands beside the map and names the bed as well.
  await page
    .getByRole('group', { name: /^Map of/ })
    .getByRole('button', { name: /^Bed 5\b/ })
    .press('Enter');
  await expect(page).toHaveURL(/plot\/bed\//);
  return /bed\/([^?]+)/.exec(page.url())?.[1] ?? '';
}
