import { expect, type Locator, type Page, test } from '@playwright/test';
import { mapAtRest, sheet, sheetAtRest, showExamples, showLayer, showList, tab } from './helpers';
import { sharp } from './pictures';

test.use(sharp);

// How the map moves is part of what this file tests.
test.use({ reducedMotion: 'no-preference' });

const bed = (page: Page, name: string) =>
  page
    .getByRole('group', { name: /^Map of/ })
    .getByRole('button', { name: new RegExp(`^${name}\\b`) });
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

const northPoint = (page: Page) => page.getByRole('button', { name: /^Turn the map/ });
async function openAt(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.reload();
}

test('the starter plot is drawn to scale, whichever way round it lies', async ({ page }) => {
  await openAt(page, { width: 402, height: 874 }); // high enough for it to open on its side
  // Both beds have the same scale: the sizes in the list are the sizes on the map.
  const metres = async (name: string) => {
    const row = page.getByRole('list', { name: 'Beds' }).getByRole('button', { name });
    const [, w, h] = /([\d.]+)(?: m)? (?:by|×) ([\d.]+) m/.exec(await row.innerText()) ?? [];
    return { w: Number(w), h: Number(h) };
  };
  const measure = async () => {
    const five = await settled(bed(page, 'Bed 5'));
    return { five, fruit: await boxOf(bed(page, 'Fruit bed')) };
  };
  const onItsSide = await measure();
  await northPoint(page).click();
  await northPoint(page).click();
  await northPoint(page).click();
  await expect(northPoint(page)).toHaveAccessibleName(/North is up/);
  const level = await measure();
  await showList(page);
  const [fiveM, fruitM] = [await metres('Bed 5'), await metres('Fruit bed')];

  const pxPerMetre = level.five.width / fiveM.w;
  expect(level.five.height / fiveM.h).toBeCloseTo(pxPerMetre, 0);
  expect(level.fruit.width / fruitM.w).toBeCloseTo(pxPerMetre, 0);
  expect(level.fruit.height / fruitM.h).toBeCloseTo(pxPerMetre, 0);
  // On its side the same metres have more room.
  const larger = onItsSide.five.height / fiveM.w;
  expect(onItsSide.five.width / fiveM.h).toBeCloseTo(larger, 0);
  expect(onItsSide.fruit.height / fruitM.w).toBeCloseTo(larger, 0);
  expect(larger).toBeGreaterThan(pxPerMetre * 1.15);
});

for (const [size, north, turns] of [
  [{ width: 360, height: 640 }, /North is up/, 1],
  [{ width: 393, height: 659 }, /North is up/, 1],
  [{ width: 402, height: 874 }, /North is to the right/, 3],
] as const) {
  test(`the ground has its printed marks when the plot opens on a ${size.width} px phone`, async ({
    page,
  }) => {
    await openAt(page, size);
    const marks = page.locator('.map-root path[fill^="url(#art-"]');
    // Grass, woodchip, a hedge and the soil of every bed: as it opens, and the other way round.
    await expect(northPoint(page)).toHaveAccessibleName(north);
    await expect.poll(() => marks.count()).toBeGreaterThan(10);
    const opened = await marks.count();
    for (let i = 0; i < turns; i++) await northPoint(page).click();
    await expect(northPoint(page)).not.toHaveAccessibleName(north);
    await expect.poll(() => marks.count()).toBe(opened);
  });
}

test('the ground is flat once its textures are switched off in Settings', async ({ page }) => {
  const marks = page.locator('.map-root path[fill^="url(#art-"]');
  await expect(marks.first()).toBeAttached();
  await page.goto('./#/settings');
  await page.getByRole('switch', { name: 'Textures' }).click();
  await tab(page, 'Plot').click();
  await expect(bed(page, 'Bed 5')).toBeVisible();
  await expect(marks).toHaveCount(0);
});

test('the map lies the way round that fills the screen, or as it was left', async ({ page }) => {
  await openAt(page, { width: 390, height: 844 });
  await expect(northPoint(page)).toHaveAccessibleName(/North is to the right/);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(northPoint(page)).toHaveAccessibleName(/North is up/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(northPoint(page)).toHaveAccessibleName(/North is to the right/);
  await northPoint(page).click();
  await expect(northPoint(page)).toHaveAccessibleName(/North is down/);
  await page.reload();
  await expect(northPoint(page)).toHaveAccessibleName(/North is down/);
});

test('the map lies as it did at the last visit, whatever room there is', async ({ page }) => {
  // The bars of a phone's browser fold away on one page and are back on the next.
  const [low, high] = [
    { width: 375, height: 629 },
    { width: 375, height: 727 },
  ];
  for (const [first, next, north] of [
    [low, high, /North is up/],
    [high, low, /North is to the right/],
  ] as const) {
    await page.setViewportSize(first);
    await page.reload();
    await expect(northPoint(page)).toHaveAccessibleName(north);
    for (const size of [next, first]) {
      await page.getByRole('link', { name: 'Today' }).click();
      await expect(northPoint(page)).toBeHidden();
      await page.setViewportSize(size);
      await page.getByRole('link', { name: 'Plot' }).click();
      await settled(bed(page, 'Bed 5'));
      await expect(northPoint(page)).toHaveAccessibleName(north);
    }
  }
});

test('at rest, nothing on the plot is hidden behind the controls', async ({ page }) => {
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await settled(bed(page, 'Bed 5'));
    const things = await page.locator('.map-target').all();
    const boxes = await Promise.all(things.map(boxOf));
    const controls = [
      northPoint(page),
      page.getByRole('img', { name: /^Scale bar/ }),
      ...['Zoom in', 'Zoom out', 'Show the whole plot'].map((name) =>
        page.getByRole('button', { name }),
      ),
    ];
    for (const control of controls) {
      const c = await boxOf(control);
      const hidden = boxes.filter(
        (b) =>
          b.x < c.x + c.width &&
          c.x < b.x + b.width &&
          b.y < c.y + c.height &&
          c.y < b.y + b.height,
      );
      expect(hidden).toEqual([]);
    }
  }
});

test('the controls stay on the map when the sheet leaves little of it', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 375 }); // too narrow for a sheet beside the map
  await page.goto('./#/dev/gallery');
  await showExamples(page);
  await page.goto('./#/plot');
  await showLayer(page, 'Example'); // brings its key, which takes some of the height
  await bed(page, 'Bed 5').press('Enter');
  // For a moment there are the choices alone, and then both.
  await expect(page.getByRole('dialog', { name: 'Bed 5', exact: true })).toBeVisible();
  await expect(sheet(page)).toHaveCount(1);
  await sheetAtRest(page);
  const map = await boxOf(page.getByRole('group', { name: /^Map of/ }));
  const { y: sheetTop } = await boxOf(sheet(page));
  const controls = page
    .getByRole('img', { name: /^Scale bar/ })
    .or(
      page.getByRole('button', { name: /^(Turn the map|View options|Zoom|Show the whole plot)/ }),
    );
  await expect(controls).toHaveCount(6);
  for (const control of await controls.all()) {
    const c = await settled(control);
    expect(c.y).toBeGreaterThanOrEqual(map.y);
    expect(c.y + c.height).toBeLessThanOrEqual(sheetTop);
  }
});

test('the buttons of the map fit on it with larger letters too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const map = page.getByRole('group', { name: /^Map of/ });
  const buttons = page.getByRole('button', {
    name: /^(Turn the map|View options|Zoom|Show the whole plot)/,
  });
  for (const percent of [100, 125, 150]) {
    await page.goto('./#/today');
    // As a browser does whose letters have been set larger, which all sizes in the app go by.
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = `${size}%`;
    }, percent);
    await tab(page, 'Plot').click();
    await expect(buttons).toHaveCount(5);
    const { x, y, width, height } = await settled(map);
    const boxes = await Promise.all((await buttons.all()).map(settled));
    for (const [i, b] of boxes.entries()) {
      expect(b.x).toBeGreaterThanOrEqual(x);
      expect(b.x + b.width).toBeLessThanOrEqual(x + width);
      expect(b.y + b.height).toBeLessThanOrEqual(y + height);
      for (const other of boxes.slice(i + 1)) {
        const isBeside = b.x + b.width <= other.x || other.x + other.width <= b.x;
        const isAbove = b.y + b.height <= other.y || other.y + other.height <= b.y;
        expect(isBeside || isAbove).toBe(true);
      }
    }
    // In one row, clear of every bed.
    expect(new Set(boxes.map((b) => Math.round(b.y + b.height))).size).toBe(1);
    const beds = await page.locator('.map-target[data-target=bed]').all();
    const feet = (await Promise.all(beds.map(boxOf))).map((b) => b.y + b.height);
    expect(Math.max(...feet)).toBeLessThanOrEqual(Math.min(...boxes.map((b) => b.y)));
  }
});

test('every name lies on its own bed and on no other, with the fonts of the app', async ({
  page,
}) => {
  await page.goto('./#/dev/gallery');
  await showExamples(page); // gives every bed its square
  await page.goto('./#/plot');
  await expect(bed(page, 'Bed 5')).toBeVisible();
  await page.getByRole('button', { name: 'View' }).click();
  await sheet(page).getByText('Names').click();
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toBeHidden();
  await page.evaluate(() => document.fonts.ready);
  const strays = () =>
    page.evaluate(() => {
      const boxes = (selector: string) =>
        [...document.querySelectorAll(selector)].map((el) => ({
          name: el.getAttribute('aria-label') ?? el.textContent,
          box: el.getBoundingClientRect(),
        }));
      const beds = boxes('.map-target[data-target="bed"]');
      const plates = boxes('.map-label[data-water]');
      const found = plates.flatMap(({ name, box }) => {
        const touched = beds.filter(
          ({ box: b }) =>
            Math.min(b.right, box.right) - Math.max(b.left, box.left) > 1 &&
            Math.min(b.bottom, box.bottom) - Math.max(b.top, box.top) > 1,
        );
        return touched.length === 1 ? [] : [`${name} on ${touched.map((t) => t.name).join('; ')}`];
      });
      return { plates: plates.length, beds: beds.length, found };
    });
  for (const _ of ['on its side', 'upside down', 'on its other side', 'level']) {
    for (const zoom of ['whole', 'closer', 'closer still']) {
      if (zoom !== 'whole') await page.getByRole('button', { name: 'Zoom in' }).click();
      await settled(bed(page, 'Bed 5'));
      const { plates, beds, found } = await strays();
      expect(plates).toBe(beds);
      expect(found).toEqual([]);
    }
    await northPoint(page).click();
  }
});

test('a tap selects a bed, and the sheet never covers it', async ({ page }) => {
  const at = await settled(bed(page, 'Bed 8'));
  await page.touchscreen.tap(at.midX, at.midY);
  await expect(sheet(page).getByRole('heading', { name: 'Bed 8' })).toBeVisible();
  await expect(page).toHaveURL(/#\/plot\/bed\//);
  await expect(bed(page, 'Bed 8')).toHaveAttribute('aria-pressed', 'true');
  await sheetAtRest(page);
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await sheetAtRest(page);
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

test('on a wide screen a tap leaves the plot as large as it was, and the same way round', async ({
  page,
}) => {
  for (const [width, height] of [
    [1024, 768], // a tablet held sideways, where the panel leaves a map that is taller than wide
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    const before = await settled(bed(page, 'Bed 9'));
    await expect(northPoint(page)).toHaveAccessibleName(/North is up/);
    await page.mouse.click(before.midX, before.midY);
    const panel = page.getByRole('complementary', { name: 'Bed 9' });
    await expect(panel).toBeVisible();
    const open = await settled(bed(page, 'Bed 9'));
    await expect(northPoint(page)).toHaveAccessibleName(/North is up/);
    expect(open.width).toBeCloseTo(before.width, 1);
    expect(open.x + open.width).toBeLessThanOrEqual((await boxOf(panel)).x);
    await panel.getByRole('button', { name: 'Close' }).click();
    await expect(panel).toBeHidden();
    const after = await settled(bed(page, 'Bed 9'));
    expect(after.x).toBeCloseTo(before.x, 0);
    expect(after.width).toBeCloseTo(before.width, 1);
  }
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

/**
 * Moves fingers over the map, one step a frame, and tells what was drawn meanwhile. A step holds
 * where each finger is; one that was not in the step before is put down there.
 */
const drive = (page: Page, steps: { x: number; y: number }[][]) =>
  page.evaluate(async (steps) => {
    const surface = document.querySelector<HTMLElement>('.map-surface');
    const paper = surface?.querySelector<HTMLElement>('.map-paper');
    const camera = paper?.querySelector('svg > g');
    if (!surface || !paper || !camera) throw new Error('There is no map');
    const drawn = { paints: 0, others: 0 };
    const observer = new MutationObserver((changes) => {
      for (const { target } of changes) drawn[target === camera ? 'paints' : 'others'] += 1;
    });
    observer.observe(camera, { subtree: true, childList: true, attributes: true });
    const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
    let script = 0;
    let last: { x: number; y: number }[] = [];
    const send = (type: string, id: number, x: number, y: number) => {
      const before = performance.now();
      surface.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 101 + id,
          pointerType: 'touch',
          button: type === 'pointermove' ? -1 : 0,
          clientX: x,
          clientY: y,
        }),
      );
      script += performance.now() - before;
    };
    for (const step of steps) {
      step.forEach(({ x, y }, id) => {
        send(last[id] ? 'pointermove' : 'pointerdown', id, x, y);
      });
      last = step;
      await nextFrame();
    }
    const whileMoving = { ...drawn };
    last.forEach(({ x, y }, id) => {
      send('pointerup', id, x, y);
    });
    // Sharp once the picture is no longer moved or stretched.
    for (let i = 0; i < 200 && paper.style.transform !== 'none'; i++) await nextFrame();
    await nextFrame();
    observer.disconnect();
    const zoom = Number(camera.getAttribute('transform')?.match(/matrix\(([\d.]+)/)?.[1]);
    const text = paper.querySelector('.map-label')?.getAttribute('transform');
    return {
      whileMoving,
      atRest: {
        paints: drawn.paints - whileMoving.paints,
        isSharp: paper.style.transform === 'none',
      },
      textSize: zoom * Number(text?.match(/scale\(([\d.]+)\)/)?.[1]),
      scriptMs: script / steps.length,
    };
  }, steps);

const range = (length: number) => Array.from({ length }, (_, i) => i + 1);

test('moving the busiest map redraws nothing until it comes to rest', async ({ page }) => {
  await page.goto('./#/dev/stress');
  await expect(page.locator('.map-target')).toHaveCount(66);
  await mapAtRest(page);
  // One finger for the first half, then a second one joins for a pinch.
  const found = await drive(
    page,
    range(40).map((i) => {
      const thumb = { x: 200 - i * 2, y: 300 - i * 2 };
      return i < 20 ? [thumb] : [thumb, { x: 260, y: 360 }];
    }),
  );
  expect(found.whileMoving).toEqual({ paints: 0, others: 0 });
  expect(found.atRest).toEqual({ paints: 1, isSharp: true });
  expect(found.textSize).toBeCloseTo(1); // as large on screen as before the pinch
  expect(found.scriptMs).toBeLessThan(4); // of the 16 in a frame
});

test('a long pinch paints ahead of itself, so that it seldom has to', async ({ page }) => {
  await page.goto('./#/dev/stress');
  await expect(page.locator('.map-target')).toHaveCount(66);
  await page.locator('.map-surface').focus();
  const whole = await mapAtRest(page);
  for (let i = 0; i < 4; i++) await page.keyboard.press('+');
  await mapAtRest(page, whole * 1.4 ** 4);
  // Out to three eighths of the scale, which runs past the painted edges at once.
  const found = await drive(
    page,
    range(30).map((i) => {
      const spread = 80 - (50 * i) / 30;
      return [
        { x: 190 - spread, y: 300 },
        { x: 190 + spread, y: 300 },
      ];
    }),
  );
  expect(found.whileMoving.paints).toBeGreaterThan(0);
  expect(found.whileMoving.paints).toBeLessThanOrEqual(2);
  expect(found.whileMoving.others).toBe(0);
  expect(found.atRest).toEqual({ paints: 1, isSharp: true });
  expect(found.textSize).toBeCloseTo(1);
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
  await bed(page, 'Rhubarb bed').focus();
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
  const isWhole = (name: string) =>
    expect(async () => {
      const [at, area] = [await settled(bed(page, name)), await boxOf(map)];
      expect(at.x).toBeGreaterThanOrEqual(area.x);
      expect(at.x + at.width).toBeLessThanOrEqual(area.x + area.width);
      expect(at.y).toBeGreaterThanOrEqual(area.y);
      expect(at.y + at.height).toBeLessThanOrEqual(area.y + area.height);
    }).toPass({ timeout: 5000 });
  // A phone turned on its side.
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await bed(page, 'Bed 9').press('Enter');
  await expect(sheet(page)).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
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
  await isWhole('Strawberry bed');
});

// The first of two taps on the tree selects the bed beneath it. Bed 2 is so tall that the sheet
// leaves less room to bring it close than there was before.
for (const name of ['Apple tree', 'Bed 2']) {
  test(`double taps on ${name} go in and out, even when the app lags behind`, async ({ page }) => {
    const target = bed(page, name);
    const whole = await settled(target);
    /** All four events at once, so that nothing can be drawn between the taps. */
    const doubleTap = async () => {
      const { midX: x, midY: y } = await settled(target);
      await page.evaluate(
        ([x, y]) => {
          for (const type of ['pointerdown', 'pointerup', 'pointerdown', 'pointerup']) {
            const place = { bubbles: true, pointerId: 1, clientX: x, clientY: y };
            document
              .querySelector('.map-surface')
              ?.dispatchEvent(new PointerEvent(type, { ...place, pointerType: 'touch' }));
          }
        },
        [x, y],
      );
      await expect(sheet(page).getByRole('heading', { name })).toBeVisible();
      await expect(target).toHaveAttribute('aria-pressed', 'true');
      await sheetAtRest(page);
      return settled(target);
    };
    expect((await doubleTap()).width).toBeGreaterThan(whole.width * 2);
    expect((await doubleTap()).width).toBeCloseTo(whole.width, 0);
    expect((await doubleTap()).width).toBeGreaterThan(whole.width * 2);
    await page.goBack();
    await expect(sheet(page)).toBeHidden();
  });
}

test('a double tap brings a bed close', async ({ page }) => {
  const at = await settled(bed(page, 'Bed 5'));
  await page.mouse.dblclick(at.midX, at.midY);
  await expect
    .poll(async () => (await boxOf(bed(page, 'Bed 5'))).width)
    .toBeGreaterThan(at.width * 2);
});

test('the map shows how far the roots of a tree reach, and those in a bed when asked', async ({
  page,
}) => {
  const rings = () => page.locator('.map-surface path[stroke="var(--map-plate-water)"]').count();
  expect(await rings()).toBe(0);
  await bed(page, 'Apple tree').press('Enter');
  await expect(sheet(page).getByText(/^Drinks from /)).toBeVisible();
  expect(await rings()).toBe(1);
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await sheetAtRest(page);
  await expect(sheet(page).getByRole('heading', { level: 3, name: /roots/i })).toHaveCount(1);
  await sheet(page).getByRole('button', { name: 'Size and roots' }).click();
  await sheet(page)
    .getByRole('button', { name: /^Bed 1\b/ })
    .click();
  await expect(sheet(page).getByRole('heading', { name: 'Bed 1' })).toBeVisible();
  const show = sheet(page).getByRole('button', { name: /^Show roots of / });
  await expect(show).toBeVisible();
  expect(await rings()).toBe(0);
  await show.click();
  await expect.poll(rings).toBeGreaterThan(0);
  await sheet(page)
    .getByRole('button', { name: /^Hide roots of / })
    .click();
  await expect.poll(rings).toBe(0);
});

test('a feature folder alone can say something about each bed on the map', async ({ page }) => {
  await page.goto('./#/dev/gallery');
  await showExamples(page);
  await page.goto('./#/plot');
  await expect(
    page.getByRole('button', { name: 'Bed 5, empty, water today, example words' }),
  ).toBeVisible();

  // It can add a way of looking at the plot as well, which has a key while it is on.
  await expect(page.getByText('Green: every bed')).toBeHidden();
  await showLayer(page, 'Example');
  await expect(page.getByText('Green: every bed')).toBeVisible();
  await page.getByRole('button', { name: 'Hide Example' }).click();
  await expect(page.getByText('Green: every bed')).toBeHidden();
  await expect(sheet(page).getByRole('radio', { name: 'Natural' })).toBeChecked();
});
