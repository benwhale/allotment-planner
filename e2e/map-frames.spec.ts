import { expect, type Page, type TestInfo, test } from '@playwright/test';
import type { Planting } from '../src/domain/types';
import { mapAtRest, showLayer } from './helpers';
import { plotFrom } from './things';

test.use({ reducedMotion: 'no-preference', serviceWorkers: 'block' });

/**
 * docs/04, M1 and U2: 95% of frames under 32 ms, with the processor slowed four times: on the
 * busiest map, and while somebody pulls through the year. Runs on the Pixel project only (see
 * playwright.config.ts).
 */
const BUDGET_MS = 32;
const SHARE = 0.95;
/** Other tests share the machine and can only slow a run down, so the best of a few counts. */
const ATTEMPTS = 3;

interface Frames {
  share: number;
  p95: number;
  worst: number;
  count: number;
}

/** Of the times between one frame and the next. */
function framesOf(gaps: number[]): Frames {
  const sorted = [...gaps].sort((a, b) => a - b);
  const round = (ms = 0) => Math.round(ms * 10) / 10;
  return {
    share: sorted.filter((g) => g < BUDGET_MS).length / sorted.length,
    p95: round(sorted[Math.floor(sorted.length * 0.95)]),
    worst: round(sorted.at(-1)),
    count: sorted.length,
  };
}

/** Slows the processor down, and keeps the best of a few runs. */
async function expectSmooth(
  page: Page,
  info: TestInfo,
  name: string,
  run: () => Promise<number[]>,
) {
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let best: Frames | undefined;
  for (let i = 0; i < ATTEMPTS && (best?.share ?? 0) < SHARE; i++) {
    const frames = framesOf(await run());
    if (frames.share > (best?.share ?? -1)) best = frames;
    info.annotations.push({ type: `${name} frames`, description: JSON.stringify(frames) });
    console.log(`${info.project.name} ${name}: ${JSON.stringify(frames)}`);
  }
  expect(best?.share).toBeGreaterThanOrEqual(SHARE);
}

/** Moves one or two fingers along a path, one step a frame, and times the frames. */
function drive(page: Page, gesture: 'pan' | 'pinch'): Promise<number[]> {
  return page.evaluate(
    async ({ gesture }) => {
      const surface = document.querySelector<HTMLElement>('.map-surface');
      if (!surface) throw new Error('There is no map');
      const { width, height } = surface.getBoundingClientRect();
      const send = (type: string, id: number, x: number, y: number) =>
        surface.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: id,
            pointerType: 'touch',
            isPrimary: id === 101,
            button: type === 'pointermove' ? -1 : 0,
            clientX: x,
            clientY: y,
          }),
        );
      const nextFrame = () => new Promise<number>((done) => requestAnimationFrame(done));

      const gaps: number[] = [];
      const centre = { x: width / 2, y: height / 2 };
      // Eight strokes of 30 frames, there and back, corner to corner. A quick thumb.
      for (const way of [1, 1, 1, 1, -1, -1, -1, -1]) {
        const from = { x: centre.x + way * width * 0.4, y: centre.y + way * height * 0.3 };
        let last = await nextFrame();
        send('pointerdown', 101, gesture === 'pan' ? from.x : centre.x - 40, centre.y);
        if (gesture === 'pinch') send('pointerdown', 102, centre.x + 40, centre.y);
        for (let i = 1; i <= 30; i++) {
          const t = i / 30;
          if (gesture === 'pan') {
            send(
              'pointermove',
              101,
              from.x - way * width * 0.8 * t,
              centre.y - way * height * 0.3 * t,
            );
          } else {
            const spread = way > 0 ? 40 + 60 * t : 40 - 25 * t;
            send('pointermove', 101, centre.x - spread, centre.y);
            send('pointermove', 102, centre.x + spread, centre.y);
          }
          const now = await nextFrame();
          gaps.push(now - last);
          last = now;
        }
        send('pointerup', 101, centre.x, centre.y);
        if (gesture === 'pinch') send('pointerup', 102, centre.x, centre.y);
        // The glide after the finger lifts, and the sharp repaint that follows it.
        for (let i = 0; i < 12; i++) {
          const now = await nextFrame();
          gaps.push(now - last);
          last = now;
        }
      }
      return gaps;
    },
    { gesture },
  );
}

for (const gesture of ['pan', 'pinch'] as const) {
  test(`a ${gesture} across the busiest map keeps to the frame budget`, async ({ page }, info) => {
    await page.goto('./#/dev/stress');
    await expect(page.getByRole('button', { name: /^Bed 1\b/ })).toBeAttached();
    // Close enough for the plants to be drawn as plants.
    await page.locator('.map-surface').focus();
    const whole = await mapAtRest(page);
    for (let i = 0; i < 4; i++) await page.keyboard.press('+');
    await mapAtRest(page, whole * 1.4 ** 4);
    await expectSmooth(page, info, gesture, () => drive(page, gesture));
  });
}

/** Two crops in each of nine beds, one after the other, at days that differ from bed to bed. */
const plantAll = (page: Page) =>
  plotFrom(
    page,
    ({ beds, plots, plantings }) => {
      const on = (month: number, day: number) => {
        const date = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        return { from: date, to: date };
      };
      const grow = (n: number, cropId: string, methodId: string, plan: Planting['plan']) =>
        plantings?.push({
          id: `bed ${n} ${cropId}`,
          plotId: plots?.[0]?.id,
          bedId: beds?.find(({ name }) => name === `Bed ${n}`)?.id,
          cropId,
          methodId,
          layout: 'rows',
          seasonYear: 2026,
          plan,
          actual: {},
          seed: n,
          createdAt: 0,
          updatedAt: 0,
          deletedAt: null,
          rev: 1,
        });
      for (let n = 1; n <= 9; n++) {
        grow(n, 'broad-bean', 'direct-sow', { sowDirect: on(3, 2 * n), clear: on(7, 3 * n) });
        grow(n, 'leek', 'plants', { plantOut: on(8, 3 * n), clear: on(12, 2 * n) });
      }
    },
    { hasRealFrames: true },
  );

/** Pulls the flag to December and back, in two seconds, and counts the pictures of the map. */
function pull(page: Page) {
  return page.evaluate(async () => {
    const paper = document.querySelector<HTMLElement>('[data-strip] .touch-none');
    const map = document.querySelector('.map-surface');
    if (!paper || !map) throw new Error('There is no strip under the map');
    paper.setPointerCapture = () => {}; // The browser knows nothing of a made-up finger.
    let pictures = 0;
    const observer = new MutationObserver(() => pictures++);
    observer.observe(map, { subtree: true, childList: true, attributes: true });

    const { left, width, top, height } = paper.getBoundingClientRect();
    const send = (type: string, share: number) =>
      paper.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 101,
          pointerType: 'touch',
          isPrimary: true,
          button: type === 'pointermove' ? -1 : 0,
          buttons: 1,
          clientX: left + 4 + (width - 8) * share,
          clientY: top + height / 2,
        }),
      );
    const nextFrame = () => new Promise<number>((done) => requestAnimationFrame(done));
    const gaps: number[] = [];
    let last = await nextFrame();
    send('pointerdown', 0);
    for (const way of [1, -1]) {
      for (let i = 1; i <= 60; i++) {
        send('pointermove', way > 0 ? i / 60 : 1 - i / 60);
        const now = await nextFrame();
        gaps.push(now - last);
        last = now;
      }
    }
    send('pointerup', 0);
    observer.disconnect();
    return { gaps, pictures };
  });
}

test('a pull through the year keeps to the frame budget', async ({ page }, info) => {
  await plantAll(page);
  await showLayer(page, 'Gaps');
  await page.goBack();
  await page.getByRole('button', { name: /Show another date$/ }).press('Enter');
  await expect(page.getByRole('button', { name: 'Back to today' })).toBeVisible();
  await mapAtRest(page);
  await expectSmooth(page, info, 'year', async () => {
    const { gaps, pictures } = await pull(page);
    console.log(`${pictures} pictures`);
    // Frames can come on time while the map stands still. Then the run counts as one without any, and
    // like every slow run it can be made again.
    return pictures > 20 ? gaps : [Number.MAX_SAFE_INTEGER];
  });
  // The map keeps up with the finger: it is on the day that the title bar has.
  await expect(page.getByRole('button', { name: /^Bed 1, empty/ })).toBeVisible();
});
