import { expect, type Page, test } from '@playwright/test';
import { mapAtRest } from './helpers';

test.use({ reducedMotion: 'no-preference' });

/**
 * docs/04, M1: 95% of frames under 32 ms on the busiest map, with the processor slowed four times.
 * Runs on the Pixel project only (see playwright.config.ts).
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

/** Moves one or two fingers along a path, one step a frame, and times the frames. */
function drive(page: Page, gesture: 'pan' | 'pinch'): Promise<Frames> {
  return page.evaluate(
    async ({ gesture, budget }) => {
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
      const sorted = [...gaps].sort((a, b) => a - b);
      const round = (ms = 0) => Math.round(ms * 10) / 10;
      return {
        share: sorted.filter((g) => g < budget).length / sorted.length,
        p95: round(sorted[Math.floor(sorted.length * 0.95)]),
        worst: round(sorted.at(-1)),
        count: sorted.length,
      };
    },
    { gesture, budget: BUDGET_MS },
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
    const devtools = await page.context().newCDPSession(page);
    await devtools.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    let best: Frames | undefined;
    for (let i = 0; i < ATTEMPTS && (best?.share ?? 0) < SHARE; i++) {
      const frames = await drive(page, gesture);
      if (frames.share > (best?.share ?? -1)) best = frames;
      info.annotations.push({ type: `${gesture} frames`, description: JSON.stringify(frames) });
      console.log(`${info.project.name} ${gesture}: ${JSON.stringify(frames)}`);
    }
    expect(best?.share).toBeGreaterThanOrEqual(SHARE);
  });
}
