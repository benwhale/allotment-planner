import { expect, test } from '@playwright/test';
import { heading, serveWeather, setLocation, sheet, tab } from './helpers';

test.use({ serviceWorkers: 'block' });

/** Everything that can be seen, with its place, at one moment. */
interface Picture {
  ms: number;
  things: string[];
}
declare global {
  interface Window {
    /** Takes a picture of every frame that differs, until nothing has changed for a while. */
    film: (selector: string, act?: () => void) => Promise<Picture[]>;
    filmOfStart: Promise<Picture[]>;
  }
}

const STILL_MS = 700;

/** Is there before the app runs, so that it can film a start as well. */
function setUpCamera(stillMs: number) {
  const thingsIn = (selector: string): string[] => {
    // The way that a sheet makes as a whole does not count.
    const isSheet = document.querySelector(selector)?.matches('[role=dialog]');
    const top = isSheet ? document.querySelector(selector)?.getBoundingClientRect().y : 0;
    return [...document.querySelectorAll(`${selector} *`)].flatMap((el) => {
      const text = [...el.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE);
      const words = text.map((node) => node.textContent).join('');
      const isDrawn = words || el instanceof SVGGraphicsElement || el.matches('button, input, img');
      if (!isDrawn || !el.checkVisibility({ visibilityProperty: true })) return [];
      const { x, y, width, height } = el.getBoundingClientRect();
      if (width === 0 && height === 0) return []; // only there for others to use
      const box = [x, y - (top ?? 0), width, height].map(Math.round).join(' ');
      return `${el.tagName.toLowerCase()} “${words}” at ${box}`;
    });
  };
  window.film = (selector, act) =>
    new Promise((done) => {
      const start = performance.now();
      const pictures: Picture[] = [];
      let last = thingsIn(selector).join();
      let changedAt = start;
      const painted = new MessageChannel();
      painted.port1.onmessage = () => {
        const things = thingsIn(selector);
        const now = performance.now();
        if (things.join() !== last) {
          pictures.push({ ms: Math.round(now - start), things });
          last = things.join();
          changedAt = now;
        }
        if (pictures.length > 0 && now - changedAt > stillMs) done(pictures);
        else nextFrame();
      };
      // A message that a frame sends arrives when that frame has been painted.
      const nextFrame = () => requestAnimationFrame(() => painted.port2.postMessage(0));
      act?.();
      nextFrame();
    });
}

/**
 * What changed after the first picture that shows anything. The first few tell enough. A slow start
 * says that the plot is being opened, and nothing else, until all of the page is there.
 */
function changesIn(pictures: Picture[]): string[] {
  const isOpening = ({ things }: Picture) =>
    things.length > 0 && things.every((thing) => thing.includes('Opening your plot'));
  const [first, ...later] = pictures.filter((picture) => !isOpening(picture));
  if (!first) return ['nothing was shown'];
  const changes = later.flatMap(({ ms, things }) => [
    ...things.filter((t) => !first.things.includes(t)).map((t) => `came after ${ms} ms: ${t}`),
    ...first.things.filter((t) => !things.includes(t)).map((t) => `gone after ${ms} ms: ${t}`),
  ]);
  return changes.slice(0, 12);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(setUpCamera, STILL_MS);
  await serveWeather(page, new Date().toISOString().slice(0, 10));
  await setLocation(page);
});

test('every tab opens as the finished page, and nothing on it moves or comes late', async ({
  page,
}) => {
  // Each of them for the first time since the app started, and once again.
  for (const name of ['Journal', 'Plot', 'Today', 'Plan', 'Journal', 'Plot', 'Today', 'Plan']) {
    const pictures = await tab(page, name).evaluate((link) =>
      window.film('main', () => (link as HTMLElement).click()),
    );
    await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
    expect(changesIn(pictures), name).toEqual([]);
  }
});

test('so does the sheet of everything on the plot', async ({ page }) => {
  await tab(page, 'Plot').click();
  for (const name of [/^Fruit bed/, /^Bed 1/, /^Apple tree/, /^Tree stump/]) {
    const target = page.locator('.map-target').and(page.getByRole('button', { name })).first();
    const pictures = await target.evaluate((shape) =>
      window.film('[role=dialog]:has([aria-label=Close])', () =>
        shape.dispatchEvent(new MouseEvent('click', { bubbles: true })),
      ),
    );
    expect(changesIn(pictures), String(name)).toEqual([]);
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(sheet(page)).toBeHidden();
  }
});

test('so does the sketch, which takes a part of the plot for its crops', async ({ page }) => {
  const openWith = async (name: string) => {
    const button = page.getByRole('button', { name, exact: true });
    const pictures = await button.evaluate((el) =>
      window.film('main', () => (el as HTMLElement).click()),
    );
    await expect(heading(page, /^Sketch/)).toBeVisible();
    return changesIn(pictures);
  };
  await page.goto('./#/plan/crops');
  const plus = page.getByRole('button', { name: 'Garlic on your grow list', exact: true });
  await plus.click();
  await expect(plus).toHaveAttribute('aria-pressed', 'true');
  await page.goto('./#/plan/list');
  expect(await openWith('Sketch on the plot')).toEqual([]);

  // With a crop in hand from the start there are signs on the beds as well.
  await page.goto('./#/crops/garlic');
  await page.getByRole('button', { name: 'Choose a bed', exact: true }).click();
  expect(await openWith('Choose on the plot')).toEqual([]);
});

for (const [path, title] of [
  ['today', 'Today'],
  ['plot', /plot/i],
  ['plan', 'Plan'],
  ['journal', 'Journal'],
] as const) {
  test(`so does the app when it starts on ${path}`, async ({ page }) => {
    await page.addInitScript(() => {
      window.filmOfStart = window.film('#root');
    });
    await page.goto('about:blank');
    await page.goto(`./#/${path}`);
    await expect(heading(page, title)).toBeVisible();
    expect(changesIn(await page.evaluate(() => window.filmOfStart))).toEqual([]);
  });
}
