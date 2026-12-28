import { expect, type Page, test } from '@playwright/test';
import { beds, heading, openBed, sheet, sheetAtRest, showExamples, showList, tab } from './helpers';

// The sheet's movement is part of what this file tests.
test.use({ reducedMotion: 'no-preference' });

/** Today, then the plot, with the example feature on: one step back from the plot is Today. */
async function openPlot(page: Page) {
  await page.goto('./#/dev/gallery');
  await showExamples(page);
  await page.goto('./#/today');
  await tab(page, 'Plot').click();
  await showList(page);
  await expect(beds(page).first()).toBeVisible();
}

async function openAction(page: Page, bed: number, action: string) {
  await openBed(page, bed);
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await sheetAtRest(page);
  await page.getByRole('button', { name: action, exact: true }).click();
}

const field = (page: Page) => page.getByRole('textbox', { name: 'Example note' });

/** Saves a note while a second tab keeps the storage busy, so that the save has to wait. */
async function saveSlowly(page: Page) {
  await field(page).fill('Slugs about');
  const other = await page.context().newPage();
  await other.goto('./');
  await other.evaluate(async () => {
    const [found] = (await indexedDB.databases()).filter((d) => d.name?.startsWith('allotment'));
    const opening = indexedDB.open(found?.name ?? '');
    await new Promise((resolve) => {
      opening.onsuccess = resolve;
    });
    const notes = opening.result.transaction('notes', 'readwrite').objectStore('notes');
    await new Promise<void>((resolve) => {
      const keepBusy = () => {
        notes.count().onsuccess = keepBusy;
        resolve();
      };
      notes.count().onsuccess = keepBusy;
    });
  });
  await page.bringToFront();
  await page.getByRole('button', { name: 'Save note' }).click();
}

/** Closes that tab, so that the save can end, and waits for whatever it might set off. */
async function letSaveEnd(page: Page) {
  const added = page.getByText('Example note added');
  await expect(added).toBeHidden();
  for (const other of page.context().pages()) if (other !== page) await other.close();
  await expect(added).toBeVisible();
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
    await letSaveEnd(page);
    await expect(page).toHaveURL(/#\/plot$/);
    await expect(sheet(page)).toBeHidden();
  });

  test('gone back and on to another bed', async ({ page }) => {
    await page.goBack();
    await expect(field(page)).toBeHidden();
    await sheetAtRest(page);
    await beds(page).nth(1).click();
    await letSaveEnd(page);
    await expect(sheet(page).getByRole('heading', { name: 'Bed 1' })).toBeVisible();
  });

  test('left the action and opened it again', async ({ page }) => {
    await page.goBack();
    await expect(field(page)).toBeHidden();
    await sheetAtRest(page);
    await page.getByRole('button', { name: 'Example note', exact: true }).click();
    await letSaveEnd(page);
    await expect(field(page)).toHaveValue('');
  });
});

test('a form opens at its top, and afterwards the sheet is where it was', async ({ page }) => {
  await openPlot(page);
  await openBed(page);
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await sheetAtRest(page);
  const place = () =>
    sheet(page).evaluate((el) => Math.round(el.lastElementChild?.scrollTop ?? -1));
  // The app hears of it a frame later. No finger is quick enough to press a button before that.
  await sheet(page).evaluate(async ({ lastElementChild: content }) => {
    const isHeard = new Promise((done) =>
      content?.addEventListener('scroll', done, { once: true }),
    );
    content?.scrollTo(0, 120);
    await isHeard;
  });
  await expect.poll(place).toBe(120);
  const button = page.getByRole('button', { name: 'Example note', exact: true });
  await button.evaluate((el: HTMLElement) => el.click());
  await expect(field(page)).toBeVisible();
  expect(await place()).toBe(0);
  await page.goBack();
  await expect(field(page)).toBeHidden();
  await expect.poll(place).toBe(120);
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
  await sheetAtRest(page);
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await tapTwice('Example note');
  await expect(field(page)).toBeVisible();
  await tapTwice('Close');
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/plot$/);
  await page.goBack();
  await expect(heading(page, 'Today')).toBeVisible();
});

test('an address with an action that has no choices here becomes the sheet', async ({ page }) => {
  await openPlot(page);
  await beds(page).first().click();
  await expect(page).toHaveURL(/#\/plot\/bed\//);
  await page.goto(`${page.url()}?do=example-weed`);
  await expect(page).toHaveURL(/#\/plot\/bed\/[^?]+$/);
  await sheetAtRest(page);
  await page.getByRole('button', { name: 'Example note', exact: true }).click();
  await expect(field(page)).toBeVisible();
});

test('an action in the address of another page leaves the sheet as it is', async ({ page }) => {
  await openPlot(page);
  await openBed(page);
  const note = `${page.url()}?do=example-note`;
  for (const address of [note, './#/crops/leek?do=plant', note]) {
    await page.goto(address);
    await expect(sheet(page)).toBeVisible({ visible: address === note });
  }
  await sheetAtRest(page);
  await expect(field(page)).toBeInViewport();
});

test('quick actions that do not fit on a sideways phone scroll', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 280 });
  await page.goto('./#/dev/gallery');
  await showExamples(page);
  await page.goto('./#/plot');
  const box = await page.getByRole('button', { name: /^Bed 5\b/ }).boundingBox();
  if (!box) throw new Error('No bed');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.mouse.up();
  for (const item of await page.getByRole('menuitem').all()) {
    await item.scrollIntoViewIfNeeded();
    await expect(item).toBeInViewport({ ratio: 0.95 }); // it can stop at a part of a pixel
  }
  await page.getByRole('menuitem', { name: 'Example note' }).click();
  await expect(field(page)).toBeVisible();
});

test('an action chosen again while it is open starts afresh', async ({ page }) => {
  await page.goto('./#/dev/gallery');
  await showExamples(page);
  await page.goto('./#/plot');
  const bed = page.getByRole('button', { name: /^Bed 5\b/ });
  const choose = async () => {
    const box = await bed.boundingBox();
    if (!box) throw new Error('No bed');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.mouse.up();
    await page.getByRole('menuitem', { name: 'Example note' }).click();
  };
  await choose();
  await field(page).fill('Half a thought');
  await page.getByRole('button', { name: 'Make smaller' }).click(); // the map is in view again
  await sheetAtRest(page);
  await choose();
  await expect(field(page)).toHaveValue('');
});

test('a dialog over a sheet dims both, and closes alone', async ({ page }) => {
  await page.goto('./#/dev/gallery');
  await page.getByRole('button', { name: 'Sheet', exact: true }).click();
  await sheetAtRest(page);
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
