import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Cloud sandboxes ship a Chromium of a different revision; CI and laptops use Playwright's own.
const sandboxChromium = '/opt/pw-browsers/chromium';
const executablePath = !process.env.CI && existsSync(sandboxChromium) ? sandboxChromium : undefined;
const port = 4173;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // One more try, for the hiccups of a shared machine. The run's summary lists what needed it as
  // flaky, and that is a fault to fix: see docs/04-build-plan.md section 2.2.
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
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
      use: { ...devices['iPhone 15'] },
      // Frame times are for the Pixel project. WebKit on Linux draws without a graphics chip (moving
      // even an empty sheet of the map's size takes it 30 ms a frame) and cannot be slowed down by a
      // known amount. What the map itself costs per frame is checked on both, in map.spec.ts.
      testIgnore: 'map-frames.spec.ts',
    },
    { name: 'Pixel', use: { ...devices['Pixel 7'], launchOptions: { executablePath } } },
  ],
  webServer: {
    command: 'npm run build && npm run build:preview && npm run preview',
    url: `http://localhost:${port}/allotment-planner/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
