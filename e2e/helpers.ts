import { expect, type Page } from '@playwright/test';
import { archiveReply, forecastReply, type MadeUpDay } from '../src/test/weather';

export const tab = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true });
export const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name });
export const sheet = (page: Page) =>
  page.getByRole('dialog').filter({ has: page.getByLabel('Close') });
export const beds = (page: Page) => page.getByRole('list', { name: 'Beds' }).getByRole('button');

/**
 * Dismisses a message. Each stays for some seconds, and two of them reach so far up that they lie
 * over what a test presses next. It would wait for them, and run out of time when all is slow.
 *
 * A message rests on the sheet, which gets a line higher once it has heard of what was just planned.
 * That can move the cross away in the middle of a press, and then it takes another press.
 */
export async function putAway(page: Page, message: string | RegExp) {
  const toast = page.getByRole('dialog', { name: message });
  await expect(toast).toBeVisible();
  await expect(async () => {
    if (await toast.isVisible()) await toast.getByLabel('Dismiss').click({ timeout: 2000 });
    await expect(toast).toBeHidden({ timeout: 1000 });
  }).toPass();
}

/**
 * Waits until the sheet has stood still for five frames. A test with motion needs this in two places:
 * - before pressing something in a sheet that has just opened. The sheet waits a frame or two before
 *   it slides up, which Playwright takes for standing still, and the button is gone by the time the
 *   press ends.
 * - before pressing something on the page behind it. In the last frame of a movement WebKit takes the
 *   sheet to be where the movement began, so a press on what it has just uncovered goes to the sheet.
 */
export const sheetAtRest = (page: Page, paper = sheet(page)) =>
  paper.evaluate(async (el) => {
    let before = Number.NaN;
    let still = 0;
    while (still < 5) {
      await Promise.allSettled(el.getAnimations().map((movement) => movement.finished));
      await new Promise(requestAnimationFrame);
      const { top } = el.getBoundingClientRect();
      still = top === before ? still + 1 : 0;
      before = top;
    }
  });

/**
 * Waits until the map stands still, at a zoom if one is given, and its names and plants have been
 * drawn for that zoom, however long that takes: React does it bit by bit once the map has come to
 * rest. Tells the zoom.
 */
export async function mapAtRest(page: Page, zoom?: number): Promise<number> {
  // Names are measured and placed again when the font of the app has come.
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  });
  const found = await page.waitForFunction((wanted) => {
    const paper = document.querySelector<HTMLElement>('.map-paper');
    const isTurning = paper?.parentElement?.getAnimations().length !== 0;
    const read = (selector: string, value: RegExp) =>
      Number(paper?.querySelector(selector)?.getAttribute('transform')?.match(value)?.[1]);
    const zoom = read('svg > g', /matrix\(([\d.]+)/);
    const drawnFor = paper?.querySelector<SVGElement>('[data-labels-zoom]')?.dataset.labelsZoom;
    const isDrawn = Math.abs(Number(drawnFor) / zoom - 1) < 0.01;
    const isThere = wanted === undefined || Math.abs(zoom / wanted - 1) < 0.01;
    return paper?.style.transform === 'none' && !isTurning && isDrawn && isThere && zoom;
  }, zoom);
  return Number(await found.jsonValue());
}

/** Opens a bed from the list, and waits for its sheet to come up. */
export async function openBed(page: Page, n = 0): Promise<void> {
  await beds(page).nth(n).click();
  await sheetAtRest(page);
}

/** Opens the sheet all the way, with this section and no other. */
export async function openSection(page: Page, title: string): Promise<void> {
  await expect(sheet(page)).toHaveCount(1); // the one before it is on its way out for a moment
  await expect(sheet(page)).toBeVisible();
  const more = page.getByRole('button', { name: 'Show more' });
  while (await more.isVisible()) {
    await more.click();
    await sheetAtRest(page);
  }
  const section = sheet(page).getByRole('heading', { level: 3, name: title }).getByRole('button');
  await expect(section).toBeVisible(); // also after the choices of an action
  const others = sheet(page)
    .getByRole('button', { expanded: true })
    .and(sheet(page).locator('h3 button'))
    .filter({ hasNotText: title });
  while ((await others.count()) > 0) await others.first().click();
  if ((await section.getAttribute('aria-expanded')) === 'false') await section.click();
}

/** Opens the choices about how the plot is looked at: a sheet, or a panel on a wide screen. */
export async function openView(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'View options' }).click();
  await expect(page.getByRole('heading', { name: 'View', exact: true })).toBeVisible();
  const paper = page.getByRole('dialog', { name: 'View', exact: true });
  if (await paper.isVisible()) await sheetAtRest(page, paper);
}

/** Puts a layer on the map, or 'Natural', which is none. The choices stay open. */
export async function showLayer(page: Page, name: string): Promise<void> {
  const layer = page.getByRole('radio', { name, exact: true });
  if (!(await layer.isVisible())) await openView(page);
  await layer.check();
}

/** The Plot tab starts as a map. Its list stays open until the app is loaded again. */
export async function showList(page: Page): Promise<void> {
  const list = page.getByRole('button', { name: 'Show as a list' });
  if (!(await list.isVisible())) await openView(page);
  await list.click();
  // View goes by a step back in the history, a moment after the list has come. A page that is loaded
  // again before that starts with View open.
  await expect(page).not.toHaveURL(/sheet=view/);
}

export async function openList(page: Page): Promise<void> {
  await page.goto('./#/plot');
  await showList(page);
}

/** Switches the example feature on in the gallery. The app loads again, so wait for that. */
export async function showExamples(page: Page): Promise<void> {
  const example = page.getByRole('switch', { name: 'Show the example feature' });
  await Promise.all([page.waitForEvent('load'), example.click()]);
  await expect(example).toBeChecked();
}

/** What the page is too wide for, or too small to tap. Links inside a sentence are let off. */
export const misfits = (page: Page) =>
  page.evaluate(() => {
    const small = [...document.querySelectorAll('button, a[href], input, select')]
      .filter((el) => el.checkVisibility() && !el.closest('p'))
      .map((el) => ({ el, box: (el.closest('label') ?? el).getBoundingClientRect() }))
      .filter(({ box }) => box.width > 1 && (box.height < 47.5 || box.width < 44))
      .map(({ el, box }) => `${el.outerHTML.slice(0, 80)} ${box.width}×${box.height}`);
    // The cells of a choice strip that are too narrow for the word in them.
    const cramped = [...document.querySelectorAll('fieldset label:has(input[type=radio])')].filter(
      (cell) => {
        const word = [...cell.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
        if (!word || !cell.checkVisibility()) return false;
        const range = document.createRange();
        range.selectNode(word);
        const [outer, inner] = [cell.getBoundingClientRect(), range.getBoundingClientRect()];
        return Math.min(inner.left - outer.left, outer.right - inner.right) < 8;
      },
    );
    small.push(...cramped.map((cell) => `“${cell.textContent}” does not fit in its cell`));
    // What a sheet cuts off at the side does not make the page any wider.
    const cutOff = [...document.querySelectorAll('button, a[href], input, select')].filter((el) => {
      const { left, right, width } = el.getBoundingClientRect();
      const isOff = left < -0.5 || right > window.innerWidth + 0.5;
      const isInRow = el.closest('.overflow-x-auto') !== null;
      return isOff && !isInRow && width > 1 && el.checkVisibility();
    });
    small.push(...cutOff.map((el) => `${el.outerHTML.slice(0, 80)} is cut off at the side`));
    return { width: document.documentElement.scrollWidth, small };
  });

/**
 * Answers for the weather service, as on the day `today`. `dayOf` says what is special about a day: 0
 * is today, -1 yesterday. A file that uses this keeps the service worker away with
 * `test.use({ serviceWorkers: 'block' })`, because requests of a page that has one do not pass here.
 */
export async function serveWeather(
  page: Page,
  today: string,
  dayOf?: (day: number) => Partial<MadeUpDay>,
): Promise<void> {
  const month = Number(today.slice(5, 7));
  const summer = month > 3 && month < 11;
  await page.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({ json: forecastReply(route.request().url(), { today, summer }, dayOf) }),
  );
  await page.route('https://archive-api.open-meteo.com/**', (route) =>
    route.fulfill({ json: archiveReply(route.request().url()) }),
  );
}

/**
 * Puts the plot at a made-up place, which brings its weather, and waits until that is stored. The
 * frost dates tell: the app asks for them once it has put the forecast away. A page that goes any
 * sooner takes the forecast with it.
 */
export async function setLocation(page: Page): Promise<void> {
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Type coordinates' }).click();
  await page.getByRole('textbox', { name: 'Latitude, longitude' }).fill('52.5, -1.9');
  await page.getByRole('button', { name: 'Use these' }).click();
  await expect(page.getByText('Location saved')).toBeVisible();
  await expect(page.getByText('Each dot is one of the last 30 years')).toBeVisible();
  // The page still says "Updating…" for a moment, and a film that starts then has two pages on it.
  await expect(page.getByText('Updated just now')).toBeVisible();
}

/**
 * Searches the Crops view, and waits until it lists only what was found. The list follows the typing
 * a moment later with new rows, and a tap that began on an old one would go nowhere.
 */
export async function findCrop(page: Page, words: string): Promise<void> {
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill(words);
  await expect(page.getByRole('group', { name: 'Kind of crop' })).toBeHidden();
}

/** Puts a crop on the grow list from the Crops view, which is open. */
export async function putOnList(page: Page, crop: string): Promise<void> {
  await findCrop(page, crop);
  const plus = page.getByRole('button', { name: `${crop} on your grow list`, exact: true });
  await plus.click();
  await expect(plus).toHaveAttribute('aria-pressed', 'true');
}

/** At Christmas, with the whole of next year to plan: puts crops on the grow list and opens that. */
export async function listForNextYear(page: Page, ...crops: string[]): Promise<void> {
  await page.clock.setFixedTime('2026-12-25T10:00:00');
  await page.goto('./#/plan/crops');
  for (const crop of crops) await putOnList(page, crop);
  await page.goto('./#/plan/list');
  await page.reload(); // the messages are gone by that
}
