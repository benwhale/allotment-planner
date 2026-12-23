import { expect, type Locator, type Page, test } from '@playwright/test';

const bed = (page: Page, name: string) =>
  page
    .getByRole('group', { name: /^Map of/ })
    .getByRole('button', { name: new RegExp(`^${name}\\b`) });
const sheet = (page: Page) => page.getByRole('dialog').filter({ has: page.getByLabel('Close') });
const boxOf = async (item: Locator) => {
  const box = await item.boundingBox();
  if (!box) throw new Error('Not on the page');
  return { ...box, midX: box.x + box.width / 2, midY: box.y + box.height / 2 };
};
/** Waits until the map has stopped moving. */
const settled = async (item: Locator) => {
  let before = '';
  await expect
    .poll(async () => {
      const now = JSON.stringify(await item.boundingBox());
      const isStill = now === before;
      before = now;
      return isStill;
    })
    .toBe(true);
  return boxOf(item);
};

test.beforeEach(async ({ page }) => {
  await page.goto('./#/plot');
  await expect(bed(page, 'Bed 5')).toBeVisible();
});

test('the starter plot is drawn to scale', async ({ page }) => {
  const [five, fruit] = [await settled(bed(page, 'Bed 5')), await boxOf(bed(page, 'Fruit bed'))];
  // Both beds have the same scale: the sizes in the list are the sizes on the map.
  const metres = async (name: string) => {
    const row = page.getByRole('list', { name: 'Beds' }).getByRole('button', { name });
    const [, w, h] = /([\d.]+)(?: m)? (?:by|×) ([\d.]+) m/.exec(await row.innerText()) ?? [];
    return { w: Number(w), h: Number(h) };
  };
  await page.getByRole('button', { name: 'Show as a list' }).click();
  const [fiveM, fruitM] = [await metres('Bed 5'), await metres('Fruit bed')];
  const pxPerMetre = five.width / fiveM.w;
  expect(five.height / fiveM.h).toBeCloseTo(pxPerMetre, 0);
  expect(fruit.width / fruitM.w).toBeCloseTo(pxPerMetre, 0);
  expect(fruit.height / fruitM.h).toBeCloseTo(pxPerMetre, 0);
});

test('a tap selects a bed, and the sheet never covers it', async ({ page }) => {
  const at = await settled(bed(page, 'Bed 8'));
  await page.touchscreen.tap(at.midX, at.midY);
  await expect(sheet(page).getByRole('heading', { name: 'Bed 8' })).toBeVisible();
  await expect(page).toHaveURL(/#\/plot\/bed\//);
  await expect(bed(page, 'Bed 8')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Show more' }).click();
  await page.waitForTimeout(500);
  const selected = await settled(bed(page, 'Bed 8'));
  expect(selected.y + selected.height).toBeLessThanOrEqual((await boxOf(sheet(page))).y);

  // Straight to another bed, then Back closes the sheet rather than going to the first.
  const next = await settled(bed(page, 'Bed 4'));
  await page.touchscreen.tap(next.midX, next.midY);
  await expect(sheet(page).getByRole('heading', { name: 'Bed 4' })).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(bed(page, 'Bed 4')).toHaveAttribute('aria-pressed', 'false');
});

test('a link to a bed opens with it selected', async ({ page }) => {
  await bed(page, 'Bed 5').press('Enter');
  await expect(sheet(page)).toBeVisible();
  await page.reload();
  await expect(sheet(page).getByRole('heading', { name: 'Bed 5' })).toBeVisible();
  await expect(bed(page, 'Bed 5')).toHaveAttribute('aria-pressed', 'true');
});

test('buttons zoom and fit, and a drag moves the view but never a bed', async ({ page }) => {
  const whole = await settled(bed(page, 'Bed 5'));
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const near = await settled(bed(page, 'Bed 5'));
  expect(near.width / whole.width).toBeCloseTo(2.25, 1);

  await page.mouse.move(near.midX, near.midY);
  await page.mouse.down();
  await page.mouse.move(near.midX - 12, near.midY); // far enough to count as a drag
  await page.mouse.move(near.midX - 52, near.midY - 30, { steps: 4 });
  await page.waitForTimeout(200); // rests, so the map does not glide on
  await page.mouse.up();
  const moved = await settled(bed(page, 'Bed 5'));
  expect(moved.midX).toBeCloseTo(near.midX - 40, 0);
  expect(moved.midY).toBeCloseTo(near.midY - 30, 0);
  await expect(sheet(page)).toBeHidden();

  await page.getByRole('button', { name: 'Show the whole plot' }).click();
  const back = await settled(bed(page, 'Bed 5'));
  expect(back.midX).toBeCloseTo(whole.midX, 0);
  expect(back.width).toBeCloseTo(whole.width, 0);
});

test('moving the busiest map redraws nothing until it comes to rest', async ({ page }) => {
  await page.goto('./#/dev/stress');
  await expect(page.locator('.map-target')).toHaveCount(66);
  await page.waitForTimeout(500);
  const found = await page.evaluate(async () => {
    const surface = document.querySelector<HTMLElement>('.map-surface');
    const drawing = surface?.querySelector('svg');
    if (!surface || !drawing) throw new Error('There is no map');
    let redraws = 0;
    const observer = new MutationObserver((changes) => {
      redraws += changes.length;
    });
    observer.observe(drawing, { subtree: true, childList: true, attributes: true });
    const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
    let script = 0;
    const send = (type: string, id: number, x: number, y: number) => {
      const before = performance.now();
      surface.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: id,
          pointerType: 'touch',
          button: type === 'pointermove' ? -1 : 0,
          clientX: x,
          clientY: y,
        }),
      );
      script += performance.now() - before;
    };
    const moves = 40;
    send('pointerdown', 101, 200, 300);
    for (let i = 1; i <= moves; i++) {
      // One finger for the first half, then a second one joins for a pinch.
      if (i === moves / 2) send('pointerdown', 102, 260, 360);
      send('pointermove', 101, 200 - i * 2, 300 - i * 2);
      await nextFrame();
    }
    const whileMoving = redraws;
    send('pointerup', 102, 260, 360);
    send('pointerup', 101, 120, 220);
    await nextFrame();
    await nextFrame();
    observer.disconnect();
    return { whileMoving, afterwards: redraws, scriptMs: script / moves };
  });
  expect(found.whileMoving).toBe(0);
  expect(found.afterwards).toBeGreaterThan(0); // sharp again at the new scale
  expect(found.scriptMs).toBeLessThan(4); // of the 16 in a frame
});

test('tabbing brings each thing into view, and taps still land where they look', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // the map then moves in one frame
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await settled(bed(page, 'Bed 5'));
  await page.getByRole('group', { name: /^Map of/ }).focus();
  const map = await boxOf(page.getByRole('group', { name: /^Map of/ }));
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    const item = page.locator('.map-target:focus');
    if ((await item.count()) === 0) break;
    await expect(async () => {
      const at = await boxOf(item);
      expect(at.midX).toBeGreaterThan(map.x);
      expect(at.midX).toBeLessThan(map.x + map.width);
      expect(at.midY).toBeGreaterThan(map.y);
      expect(at.midY).toBeLessThan(map.y + map.height);
    }).toPass({ intervals: [20, 50, 100], timeout: 5000 });
  }
  const at = await settled(bed(page, 'Rhubarb bed'));
  await page.touchscreen.tap(at.midX, at.midY);
  await expect(sheet(page).getByRole('heading', { name: 'Rhubarb bed' })).toBeVisible();
});

test('closing the sheet with Escape gives the focus back to the bed', async ({ page }) => {
  await bed(page, 'Bed 5').press('Enter');
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await expect(bed(page, 'Bed 5')).toBeFocused();
});

test('press and hold opens the quick actions, which stay when the finger lifts', async ({
  page,
  browserName,
}) => {
  const { midX: x, midY: y } = await settled(bed(page, 'Bed 5'));
  if (browserName === 'chromium') {
    const devtools = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchEnd') =>
      devtools.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchStart' ? [{ x, y }] : [],
      });
    await touch('touchStart');
    await page.waitForTimeout(560);
    await touch('touchEnd');
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(560);
    await page.mouse.up();
  }
  await page.waitForTimeout(400);
  await expect(sheet(page)).toBeHidden();
  await page.getByRole('menuitem', { name: 'Open' }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Bed 5' })).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/plot$/);
});

test('the selection stays in view when the map changes size', async ({ page }) => {
  const map = page.getByRole('group', { name: /^Map of/ });
  const isWhole = async (name: string) => {
    const [at, area] = [await settled(bed(page, name)), await boxOf(map)];
    expect(at.x).toBeGreaterThanOrEqual(area.x);
    expect(at.x + at.width).toBeLessThanOrEqual(area.x + area.width);
    expect(at.y).toBeGreaterThanOrEqual(area.y);
    const top = (await sheet(page).isVisible()) ? (await boxOf(sheet(page))).y : Infinity;
    expect(at.y + at.height).toBeLessThanOrEqual(Math.min(area.y + area.height, top));
  };
  // A phone turned on its side.
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await bed(page, 'Bed 9').press('Enter');
  await expect(sheet(page)).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(500);
  await isWhole('Bed 9');

  // A wide screen, where the panel takes some of the map's width.
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Show the whole plot' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await settled(bed(page, 'Strawberry bed'));
  await bed(page, 'Strawberry bed').press('Enter');
  await expect(page.getByRole('complementary', { name: 'Strawberry bed' })).toBeVisible();
  await page.waitForTimeout(500);
  await isWhole('Strawberry bed');
});

test('a double tap brings a bed close', async ({ page }) => {
  const at = await settled(bed(page, 'Bed 5'));
  await page.mouse.dblclick(at.midX, at.midY);
  await expect
    .poll(async () => (await boxOf(bed(page, 'Bed 5'))).width)
    .toBeGreaterThan(at.width * 2);
});

test('a feature folder alone can say something about each bed on the map', async ({ page }) => {
  await page.goto('./#/dev/gallery');
  const reloaded = page.waitForEvent('load'); // the switch starts the app again
  await page.getByRole('switch', { name: 'Show the example feature' }).click();
  await reloaded;
  await page.goto('./#/plot');
  await expect(page.getByRole('button', { name: 'Bed 5, example words' })).toBeVisible();
});
