import { type Page, test } from '@playwright/test';

// Temporary: finds out what the build machine's WebKit can do at all. Removed before review.
const run = (page: Page, what: 'idle' | 'empty layer' | 'pan' | 'pan, no layer hint') =>
  page.evaluate(async (what) => {
    const nextFrame = () => new Promise<number>((done) => requestAnimationFrame(done));
    const surface = document.querySelector<HTMLElement>('.map-surface');
    const paper = document.querySelector<HTMLElement>('.map-paper');
    let box: HTMLElement | null = null;
    if (what === 'empty layer' && surface && paper) {
      box = document.createElement('div');
      const { width, height } = paper.getBoundingClientRect();
      box.style.cssText = `position:absolute;left:-200px;top:-200px;width:${width}px;height:${height}px;will-change:transform;background:#887`;
      paper.style.display = 'none';
      surface.append(box);
    }
    if (what === 'pan, no layer hint' && paper) paper.style.willChange = 'auto';
    const send = (type: string, x: number, y: number) =>
      surface?.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 101,
          pointerType: 'touch',
          button: type === 'pointermove' ? -1 : 0,
          clientX: x,
          clientY: y,
        }),
      );
    for (let i = 0; i < 5; i++) await nextFrame();
    const gaps: number[] = [];
    const scripts: number[] = [];
    let last = await nextFrame();
    if (what.startsWith('pan')) send('pointerdown', 200, 300);
    for (let i = 1; i <= 60; i++) {
      const d = 80 * Math.sin(i / 5);
      const before = performance.now();
      if (box) box.style.transform = `translate3d(${d}px, ${d}px, 0)`;
      if (what.startsWith('pan')) send('pointermove', 200 + d, 300 + d);
      scripts.push(performance.now() - before);
      const now = await nextFrame();
      gaps.push(now - last);
      last = now;
    }
    if (what.startsWith('pan')) send('pointerup', 200, 300);
    if (box) box.remove();
    if (paper) paper.style.display = '';
    if (paper) paper.style.willChange = '';
    const sorted = [...gaps].sort((a, b) => a - b);
    return {
      median: Math.round(sorted[30] ?? 0),
      p95: Math.round(sorted[57] ?? 0),
      worst: Math.round(sorted[59] ?? 0),
      script: Math.round(scripts.reduce((a, b) => a + b, 0) / 6) / 10,
      paper: paper && `${paper.clientWidth}x${paper.clientHeight} at ${devicePixelRatio}`,
    };
  }, what);

test('diagnostic', async ({ page }, info) => {
  test.setTimeout(120_000);
  const log = (what: string, r: unknown) =>
    console.log(`DIAG ${info.project.name} ${what}: ${JSON.stringify(r)}`);
  await page.goto('about:blank');
  log('blank page, idle', await run(page, 'idle'));
  await page.goto('./#/plan');
  await page.waitForTimeout(500);
  log('plan tab, idle', await run(page, 'idle'));
  for (const path of ['plot', 'dev/stress']) {
    await page.goto(`./#/${path}`);
    await page.locator('.map-target').first().waitFor({ state: 'attached' });
    await page.waitForTimeout(500);
    for (const what of ['idle', 'empty layer', 'pan', 'pan, no layer hint'] as const) {
      log(`${path}, ${what}`, await run(page, what));
    }
  }
});
