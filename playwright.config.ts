import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Cloud sandboxes ship a Chromium of a different revision; laptops use Playwright's own.
const sandboxChromium = '/opt/pw-browsers/chromium';
const executablePath = existsSync(sandboxChromium) ? sandboxChromium : undefined;
/** The server that `npm run preview` starts reads it as well. */
const port = Number(process.env.PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}/allotment-planner/`,
    locale: 'en-GB',
    timezoneId: 'Europe/London',
    // Nothing slides under a press that a test makes, and no picture catches a colour half-way. The
    // tests of the sheet's and the map's own movements ask for motion in their files.
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'iPhone',
      use: {
        ...devices['iPhone 15'],
        deviceScaleFactor: 1, // The real one is in e2e/pictures.ts, for the tests that need it.
        // WebKit on Linux keeps the shaders that it has compiled. Once a cloud sandbox has moved to
        // another processor, they can crash its pages.
        launchOptions: {
          env: {
            ...process.env,
            MESA_SHADER_CACHE_DISABLE: 'true',
            // Painting without the detour through a made-up graphics chip takes a quarter less time.
            WEBKIT_SKIA_ENABLE_CPU_RENDERING: '1',
          },
        },
      },
      // Frame times are for the Pixel project. WebKit on Linux draws without a graphics chip (moving
      // even an empty sheet of the map's size takes it 30 ms a frame) and cannot be slowed down by a
      // known amount. What the map itself costs per frame is checked on both, in map.spec.ts.
      testIgnore: 'map-frames.spec.ts',
      // One page of it keeps more than one core busy for the same reason, and beside the Pixel tests
      // more than two are so slow that the longer tests of the map run out of time. Where a machine
      // has nothing but these to do, it takes as many as it has cores (scripts/validate-part.mjs).
      workers: Number(process.env.IPHONE_WORKERS ?? 2),
      timeout: 60_000,
    },
    {
      name: 'Pixel',
      use: {
        ...devices['Pixel 7'],
        launchOptions: {
          executablePath,
          // Chromium 159 paints what lies outside the screen as work that can wait. When that is
          // needed after all while it is being painted, and the computer is busy, the news that it is
          // ready can get lost. The page is then never drawn again, which happened to about 1 in 600
          // openings of a panel. Without such work it is painted once it is needed.
          args: ['--disable-best-effort-tasks'],
        },
      },
    },
  ],
  webServer: {
    command: process.env.E2E_IS_BUILT
      ? 'npm run preview'
      : 'npm run build && npm run build:preview && npm run preview',
    url: `http://localhost:${port}/allotment-planner/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
