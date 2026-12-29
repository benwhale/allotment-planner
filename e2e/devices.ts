/** A second device beside the one of the test, and a sync service of their own between them. */
import type { Browser, BrowserContext, TestInfo } from '@playwright/test';
import { handle } from '../server/service';
import { memoryBucket, memoryDatabase } from '../server/sqlite';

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

/** For a file that has `test.use({ serviceWorkers: 'block' })`. */
export async function aSecondDevice(context: BrowserContext, browser: Browser, info: TestInfo) {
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
