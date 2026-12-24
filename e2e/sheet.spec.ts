import { expect, type Page, test } from '@playwright/test';
import { beds, heading, sheet, showExamples, tab } from './helpers';

/** Today, then the plot, with the example feature on: one step back from the plot is Today. */
async function openPlot(page: Page) {
  await page.goto('./#/dev/gallery');
  await showExamples(page);
  await page.goto('./#/today');
  await tab(page, 'Plot').click();
  await page.getByRole('button', { name: 'Show as a list' }).click();
  await expect(beds(page).first()).toBeVisible();
}

async function openAction(page: Page, bed: number, action: string) {
  await beds(page).nth(bed).click();
  await page.getByRole('button', { name: 'Show more' }).click();
  await page.getByRole('button', { name: action, exact: true }).click();
}

const field = (page: Page) => page.getByRole('textbox', { name: 'Example note' });

/** Saves a note while the storage is busy, as it can be on a slow phone, so that it takes a while. */
async function saveSlowly(page: Page) {
  await field(page).fill('Slugs about');
  await page.evaluate(async () => {
    const [found] = (await indexedDB.databases()).filter((d) => d.name?.startsWith('allotment'));
    const opening = indexedDB.open(found?.name ?? '');
    await new Promise((resolve) => {
      opening.onsuccess = resolve;
    });
    const notes = opening.result.transaction('notes', 'readwrite').objectStore('notes');
    const until = performance.now() + 1000;
    const keepBusy = () => {
      if (performance.now() < until) notes.count().onsuccess = keepBusy;
      else opening.result.close();
    };
    keepBusy();
  });
  await page.getByRole('button', { name: 'Save note' }).click();
}

/** Waits for the slow save to end, and for whatever it might set off. */
async function saved(page: Page) {
  await expect(page.getByText('Example note added')).toBeVisible();
  await page.waitForTimeout(400);
}

test('the cross closes an open action and its sheet in one go', async ({ page }) => {
  await openPlot(page);
  await openAction(page, 0, 'Example note');
  await expect(field(page)).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/plot$/);
  await page.goBack();
  await expect(heading(page, 'Today')).toBeVisible();
});

test.describe('a slow save moves nothing once the user has', () => {
  test.beforeEach(async ({ page }) => {
    await openPlot(page);
    await openAction(page, 0, 'Example note');
    await saveSlowly(page);
  });

  test('closed the sheet', async ({ page }) => {
    await page.getByRole('button', { name: 'Close' }).click();
    await saved(page);
    await expect(page).toHaveURL(/#\/plot$/);
    await expect(sheet(page)).toBeHidden();
  });

  test('gone back and on to another bed', async ({ page }) => {
    await page.goBack();
    await beds(page).nth(1).click();
    await saved(page);
    await expect(sheet(page).getByRole('heading', { name: 'Bed 1' })).toBeVisible();
  });

  test('left the action and opened it again', async ({ page }) => {
    await page.goBack();
    await page.getByRole('button', { name: 'Example note', exact: true }).click();
    await saved(page);
    await expect(field(page)).toHaveValue('');
  });
});

test('deleting what the sheet is about closes it and leaves no trace', async ({ page }) => {
  await openPlot(page);
  const count = await beds(page).count();
  await openAction(page, 1, 'Example removal');
  await page.getByRole('button', { name: 'Remove this bed' }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/plot$/);
  await expect(beds(page)).toHaveCount(count - 1);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(beds(page)).toHaveCount(count);
  await expect(sheet(page)).toBeHidden();
  await page.goBack();
  await expect(heading(page, 'Today')).toBeVisible();
});

test('two taps before the screen can follow count as one', async ({ page }) => {
  await openPlot(page);
  const tapTwice = (name: string) =>
    page
      .getByRole('button', { name })
      .first()
      .evaluate((el: HTMLElement) => {
        el.click();
        el.click();
      });
  await tapTwice('Fruit bed');
  await page.getByRole('button', { name: 'Show more' }).click();
  await tapTwice('Example note');
  await expect(field(page)).toBeVisible();
  await tapTwice('Close');
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/plot$/);
  await page.goBack();
  await expect(heading(page, 'Today')).toBeVisible();
});

test('a dialog over a sheet dims both, and closes alone', async ({ page }) => {
  await page.goto('./#/dev/gallery');
  await page.getByRole('button', { name: 'Sheet', exact: true }).click();
  await page.getByRole('button', { name: 'Dialog on top' }).click();
  const dialog = page.getByRole('dialog', { name: 'A dialog over a sheet' });
  await expect(dialog).toBeVisible();
  const onTop = (y: number) =>
    page.evaluate((y) => {
      const style = getComputedStyle(document.elementFromPoint(20, y) ?? document.body);
      return { fills: style.position === 'fixed' && style.inset === '0px', opacity: style.opacity };
    }, y);
  const { height } = page.viewportSize() ?? { height: 0 };
  for (const y of [20, height / 2 + 30]) {
    await expect.poll(() => onTop(y)).toEqual({ fills: true, opacity: '1' });
  }
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Drag it, or press its handle.')).toBeInViewport();
});
