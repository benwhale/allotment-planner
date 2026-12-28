import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  type TestInfo,
  test,
} from '@playwright/test';
import { handle } from '../server/service';
import { memoryBucket, memoryDatabase } from '../server/sqlite';
import { misfits, tab } from './helpers';
import { shoot } from './pictures';

const SERVICE = 'https://allotment-planner-sync.pages.dev';
const APP = 'http://localhost';

/** The real service, with its database in memory, for devices that can lose their signal. */
function aService() {
  const env = { DB: memoryDatabase(), PHOTOS: memoryBucket(), ORIGINS: '' };
  const connect = async (context: BrowserContext) => {
    const line = { isUp: true, takesPhotos: true };
    await context.route(`${SERVICE}/**`, async (route) => {
      const request = route.request();
      if (!line.isUp) return route.abort();
      if (!line.takesPhotos && request.url().includes('/photos')) return route.abort();
      const cors = { ...env, ORIGINS: new URL(request.headers().origin ?? APP).origin };
      const body = request.postDataBuffer();
      const response = await handle(
        new Request(request.url(), {
          method: request.method(),
          headers: request.headers(),
          ...(body ? { body: new Uint8Array(body) } : {}),
        }),
        cors,
      );
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
    return line;
  };
  return { connect };
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function openSync(page: Page): Promise<void> {
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { name: 'Your other devices' })).toBeVisible();
}
async function syncNow(page: Page): Promise<void> {
  await openSync(page);
  await button(page, 'Sync now').click();
  await expect(button(page, 'Sync now')).toBeEnabled();
}
async function writeNote(page: Page, text: string, photo?: string): Promise<void> {
  await page.goto('./#/journal');
  await button(page, 'Log something you’ve done').click();
  await button(page, 'Note').click();
  await page.getByLabel('What do you want to remember?').fill(text);
  if (photo) {
    const chooser = page.waitForEvent('filechooser');
    await button(page, 'Add a photo').click();
    await (await chooser).setFiles(photo);
    await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible();
  }
  await button(page, 'Save note').click();
  await expect(page.getByRole('heading', { name: 'Journal', exact: true })).toBeVisible();
  await expect(page.getByText(text).first()).toBeVisible();
}

// What a service worker passes on does not come by the stand-in for the service in WebKit.
test.use({ serviceWorkers: 'block' });

async function aSecondDevice(context: BrowserContext, browser: Browser, info: TestInfo) {
  const service = aService();
  const other = await browser.newContext({
    ...info.project.use,
    serviceWorkers: 'block',
    baseURL: info.project.use.baseURL ?? '',
  });
  const [phoneLine, pcLine] = [await service.connect(context), await service.connect(other)];
  const pc = await other.newPage();
  return { pc, phoneLine, pcLine, other };
}

test('two devices stay in step, also after both changed things without signal', async ({
  page: phone,
  context,
  browser,
}, info) => {
  const { pc, phoneLine, pcLine, other } = await aSecondDevice(context, browser, info);

  await openSync(phone);
  await phone.getByRole('heading', { name: 'Your other devices' }).scrollIntoViewIfNeeded();
  await shoot(phone, 'sync-start', info.project.name);
  await button(phone, 'Start with this device').click();
  await button(phone, 'Show the pairing code').click();
  const code = (await phone.getByText(/^(\w{5}-){4}\w{5}$/).textContent()) ?? '';
  await expect(phone.getByText(/^Last in step/)).toBeVisible();
  expect((await misfits(phone)).small).toEqual([]);
  await shoot(phone, 'sync-paired', info.project.name);

  await openSync(pc);
  await button(pc, 'Join with a pairing code').click();
  await pc.getByLabel('Pairing code').fill('nonsense');
  await button(pc, 'Replace and join').click();
  await expect(pc.getByText(/not a pairing code/)).toBeVisible();
  await shoot(pc, 'sync-join', info.project.name);
  await pc.getByLabel('Pairing code').fill(code.toLowerCase().replaceAll('-', ' '));
  await button(pc, 'Replace and join').click();
  await expect(pc.getByText(/^Last in step/)).toBeVisible();

  phoneLine.isUp = false;
  pcLine.isUp = false;
  await writeNote(phone, 'Written on the phone');
  await writeNote(pc, 'Written on the computer');
  await syncNow(phone);
  await expect(phone.getByText(/can’t be reached/)).toBeVisible();

  phoneLine.isUp = true;
  pcLine.isUp = true;
  for (const page of [phone, pc, phone]) {
    await syncNow(page);
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
  for (const page of [phone, pc]) {
    await tab(page, 'Journal').click();
    await expect(page.getByText('Written on the phone').first()).toBeVisible();
    await expect(page.getByText('Written on the computer').first()).toBeVisible();
  }

  await openSync(phone);
  await button(phone, 'Turn off on all devices').click();
  await button(phone, 'Turn off sync').click();
  await expect(button(phone, 'Start with this device')).toBeVisible();
  await syncNow(pc);
  await expect(pc.getByText(/does not know this code/)).toBeVisible();
  await other.close();
});

test('a photo comes after its note, and shows by itself when it is there', async ({
  page: phone,
  context,
  browser,
}, info) => {
  const { pc, phoneLine, other } = await aSecondDevice(context, browser, info);
  await openSync(phone);
  await button(phone, 'Start with this device').click();
  await button(phone, 'Show the pairing code').click();
  const code = (await phone.getByText(/^(\w{5}-){4}\w{5}$/).textContent()) ?? '';
  await expect(phone.getByText(/^Last in step/)).toBeVisible();
  await openSync(pc);
  await button(pc, 'Join with a pairing code').click();
  await pc.getByLabel('Pairing code').fill(code);
  await button(pc, 'Replace and join').click();
  await expect(pc.getByText(/^Last in step/)).toBeVisible();

  phoneLine.takesPhotos = false;
  await writeNote(phone, 'With a picture', 'public/icons/apple-touch-icon.png');
  await syncNow(phone);
  await expect(phone.getByText(/^Photos did not get through/)).toBeVisible();
  await phone.getByRole('heading', { name: 'Your other devices' }).scrollIntoViewIfNeeded();
  await shoot(phone, 'sync-photos', info.project.name);

  await syncNow(pc);
  await tab(pc, 'Journal').click();
  await pc.getByRole('button', { name: /^Open photo 1/ }).click();
  const photo = pc.getByRole('dialog');
  await expect(photo.getByText(/still on its way/)).toBeVisible();

  phoneLine.takesPhotos = true;
  await syncNow(phone);
  await expect(phone.getByText(/^Photos did not get through/)).toBeHidden();
  await pc.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(photo.getByRole('img')).toBeVisible();
  await other.close();
});
