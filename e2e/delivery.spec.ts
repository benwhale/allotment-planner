import { expect, type Page, test } from '@playwright/test';
import { showExamples } from './helpers';

const workerCount = (page: Page) =>
  page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);

test('opens under a sub-path with every asset resolving', async ({ page }) => {
  const failed: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(r.url());
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // `fonts.check` is true for a family that nobody declared, so look at the faces that loaded.
  const loaded = await page.evaluate(() =>
    [...document.fonts]
      .filter((face) => face.status === 'loaded')
      .map((face) => face.family.replaceAll('"', '')),
  );
  expect(loaded).toContain('Fira Sans');
  expect(loaded).toContain('Besley Variable');
  expect(failed).toEqual([]);
});

test('keeps the design concept page reachable, and it loads nothing from elsewhere', async ({
  page,
}) => {
  const requested: string[] = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.goto('./design/concept.html');
  await expect(page).toHaveTitle(/design concept/);
  await page.evaluate(() => document.fonts.ready);
  const { origin } = new URL(page.url());
  expect(requested.filter((url) => !url.startsWith(origin) && !url.startsWith('data:'))).toEqual(
    [],
  );
});

test('manifest and icons load', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const url = new URL(href ?? '', page.url());
  const manifest = await (await request.get(url.href)).json();
  for (const icon of manifest.icons) {
    expect((await request.get(new URL(icon.src, url).href)).ok()).toBe(true);
  }
});

// WebKit's rules are in LocalFrameView::fixedContainerEdges. Only an iPhone shows what comes of them.
test('gives iOS a colour to put under the status bar, in place of its blur', async ({ page }) => {
  await page.goto('./#/settings');
  for (const theme of ['Light', 'Dark', 'Bright sun']) {
    await page.getByRole('radio', { name: theme }).click();
    const edge = await page.locator('[data-status-bar]').evaluate((el) => {
      const { top, width, height } = el.getBoundingClientRect();
      const { position, backgroundColor } = getComputedStyle(el);
      const page = getComputedStyle(document.documentElement).backgroundColor;
      // WebKit asks what is there without regard to `pointer-events`.
      el.style.pointerEvents = 'auto';
      const isOnTop = document.elementFromPoint(window.innerWidth / 2, 4) === el;
      el.style.pointerEvents = '';
      return {
        isFixed: position === 'fixed' && top === 0,
        isWide: width === window.innerWidth,
        isHigh: height > 10,
        isColouredLikeThePage: backgroundColor === page,
        isOnTop,
      };
    });
    expect(Object.entries(edge).filter(([, isRight]) => !isRight)).toEqual([]);
  }
});

test('production build registers a worker that works offline and leaves previews alone', async ({
  page,
  context,
  browserName,
}) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload(); // the first load is never controlled when updates wait for a prompt
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  await page.goto('./pr-preview/pr-0/');
  await expect(page.locator('html')).toHaveAttribute('data-build', 'preview');

  await page.goto('./design/concept.html');
  await expect(page).toHaveTitle(/design concept/);

  // Playwright's WebKit cannot load pages from a worker while offline.
  if (browserName === 'chromium') {
    await context.setOffline(true);
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-build', 'production');
  }
});

test('a preview cannot change the real app', async ({ page }) => {
  await page.goto('./pr-preview/pr-0/#/dev/gallery');
  await showExamples(page);
  await page.goto('./pr-preview/pr-0/#/today');
  await expect(page.getByText('Example card')).toBeVisible();
  await page.goto('./#/today');
  await expect(page.locator('html')).toHaveAttribute('data-build', 'production');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(page.getByText('Example card')).toHaveCount(0);
});

test('preview build registers no service worker', async ({ page }) => {
  await page.goto('./pr-preview/pr-0/');
  await expect(page.locator('html')).toHaveAttribute('data-build', 'preview');
  await page.waitForLoadState('networkidle');
  expect(await workerCount(page)).toBe(0);
  expect((await page.request.get('./pr-preview/pr-0/sw.js')).status()).toBe(404);
});
