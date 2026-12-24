// TEMPORARY, never to be merged: measures in WebKit why a drag that begins as the sheet stops is lost.
import { mkdir, writeFile } from 'node:fs/promises';
import { type Page, test } from '@playwright/test';
import { beds, openList, sheet } from './helpers';

type Row = (string | number | boolean)[];
declare global {
  interface Window {
    rows: Row[];
    upAt: number;
  }
}

/** `probe` also asks the page where things are, which may itself bring the page up to date. */
const watch = (page: Page, probe: boolean) =>
  page.evaluate((probe) => {
    const pop = document.querySelector('[role=dialog]') as HTMLElement;
    window.rows = [];
    const now = () => Math.round(performance.now() * 10) / 10;
    const name = (e: EventTarget | null) => {
      const el = e instanceof Element ? e : (e as Node | null)?.parentElement;
      if (!el) return String(e);
      if (el.closest('[data-header]')) return `header/${el.nodeName}`;
      if (el.closest('[data-drawer-content]')) return `content/${el.nodeName}`;
      return `${el.closest('[role=dialog]') ? 'popup' : 'behind'}/${el.nodeName}`;
    };
    const topNow = () => Math.round(pop.getBoundingClientRect().top * 10) / 10;
    for (const type of [
      'pointerdown',
      'pointermove',
      'pointerup',
      'pointercancel',
      'mousedown',
      'mousemove',
      'mouseup',
      'click',
      'lostpointercapture',
      'selectstart',
      'dragstart',
      'transitionrun',
      'transitionend',
      'transitioncancel',
      'focusout',
    ])
      for (const capture of [true, false])
        window.addEventListener(
          type,
          (event) => {
            const e = event as PointerEvent;
            if (!capture && type !== 'pointerdown' && type !== 'pointermove') return;
            if (type === 'pointerup' && capture) window.upAt = performance.now();
            const row: Row = [now(), type + (capture ? '' : ':after'), name(e.target)];
            if (e.clientY !== undefined) row.push(e.buttons, Math.round(e.clientY));
            if (probe && e.clientY !== undefined) {
              row.push(`at:${name(document.elementFromPoint(e.clientX, e.clientY))}`);
              row.push(`top:${topNow()}`);
            }
            row.push(pop.hasAttribute('data-swiping') ? 'swiping' : '-');
            row.push(
              `anims:${pop
                .getAnimations()
                .map((a) => `${a.playState}@${Math.round(Number(a.currentTime))}`)
                .join('+')}`,
            );
            window.rows.push(row);
          },
          capture,
        );
    const frame = () => {
      window.rows.push([now(), 'frame']);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }, probe);

const top = (page: Page) =>
  page.evaluate(() => document.querySelector('[role=dialog]')?.getBoundingClientRect().top ?? 0);

async function flick(page: Page, by: number) {
  const y = (await top(page)) + 30;
  await page.mouse.move(120, y);
  await page.mouse.down();
  for (let i = 1; i <= 4; i++) await page.mouse.move(120, y + (by * i) / 4);
  await page.mouse.up();
}

for (const part of [0, 1, 2, 3]) {
  test(`flick lab ${part}`, async ({ page }, info) => {
    if (info.project.name !== 'iPhone') return;
    test.setTimeout(240_000);
    await openList(page);
    await beds(page).first().click();
    await page.waitForTimeout(700);
    const peek = await top(page);
    await watch(page, part > 1);
    const out: object[] = [];
    for (let n = 0; n < 30; n++) {
      const gap = 210 + ((n * 7 + part * 3) % 26) * 3.5;
      const down = n % 2 === 1;
      await flick(page, -100); // peek to half
      if (down) {
        await page.waitForTimeout(500);
        await flick(page, -100); // half to full
      }
      // The press comes `gap` after the release, give or take the time the browser takes.
      await page.evaluate(
        (ms) => new Promise((done) => setTimeout(done, window.upAt + ms - performance.now())),
        gap - 25,
      );
      const from = await page.evaluate(() => window.rows.length);
      const upAt = await page.evaluate(() => window.upAt);
      await flick(page, down ? 100 : -100);
      await page.waitForTimeout(500);
      const end = await top(page);
      const rows = (await page.evaluate((i) => window.rows.slice(i), from)).map((r) => [
        Math.round((Number(r[0]) - upAt) * 10) / 10,
        ...r.slice(1),
      ]);
      const want = down ? await page.evaluate(() => Math.round(innerHeight * 0.5)) : 24;
      const lost = Math.abs(end - want) > 3;
      const press = rows.find((r) => r[1] === 'pointerdown');
      out.push({
        part,
        n,
        down,
        gap,
        pressAt: press?.[0],
        end,
        lost,
        press,
        rows: lost || n < 6 ? rows.slice(0, 90) : undefined,
      });
      // Back to the lowest height.
      while (Math.abs((await top(page)) - peek) > 3) {
        const less = page.getByRole('button', { name: 'Make smaller' });
        if (await less.isVisible()) await less.click();
        else await page.getByRole('button', { name: 'Show more' }).click();
        await page.waitForTimeout(500);
      }
      if (!(await sheet(page).isVisible())) break;
    }
    await mkdir('screenshots', { recursive: true });
    await writeFile(`screenshots/flick-${info.project.name}-${part}.json`, JSON.stringify(out));
  });
}
