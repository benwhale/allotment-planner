import { expect, type Locator, type Page, type TestInfo, test } from '@playwright/test';
import type { FrostSeen } from '../src/domain/types';
import type { MadeUpDay } from '../src/test/weather';
import {
  heading,
  misfits,
  openSection,
  serveWeather,
  setLocation,
  sheet,
  sheetAtRest,
} from './helpers';
import { sharpPictures, shoot, snap } from './pictures';
import { plotFrom } from './things';

test.use(sharpPictures);

// Requests of a page that has a service worker would not pass the test.
test.use({ serviceWorkers: 'block' });

const JUNE = '2026-06-18';
const MAY = '2026-05-12';
const JULY = '2026-07-14';

const at = (day: string, hour: number) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:30Z`);

/** The hour of the visit, and what is special about the weather of a day. */
interface Visit {
  hour?: number;
  dayOf?: (day: number) => Partial<MadeUpDay>;
}

/** Starts the app on a day of the year, as from the home screen. It has not rained for months. */
async function visitToday(page: Page, day: string, { hour = 9, dayOf }: Visit = {}) {
  await page.goto('about:blank');
  await page.unrouteAll();
  await page.clock.setFixedTime(at(day, hour));
  await serveWeather(page, day, dayOf);
  await page.goto('./#/today');
}

/** The first visit, to the plot that the app starts with. */
async function openToday(page: Page, day: string, visit?: Visit) {
  await page.clock.setFixedTime(at(day, 9));
  await serveWeather(page, day, visit?.dayOf);
  await setLocation(page);
  await visitToday(page, day, visit);
}

/**
 * Waits until the app has written down the frosts that it shows, by the mornings they end on. It does
 * so just after it has drawn them, and what changes tomorrow is told by what is written.
 */
async function frostRemembered(page: Page, mornings: string[]) {
  const written = () =>
    page.evaluate(async () => {
      const settled = <T>(asked: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          asked.onsuccess = () => resolve(asked.result);
          asked.onerror = () => reject(asked.error);
        });
      const [found] = (await indexedDB.databases()).filter((d) => d.name?.startsWith('allotment'));
      const db = await settled(indexedDB.open(found?.name ?? ''));
      const row = await settled<{ value: FrostSeen | null } | undefined>(
        db.transaction('settings').objectStore('settings').get('frostSeen'),
      );
      db.close();
      return row?.value?.nights.map(({ date }) => date);
    });
  await expect.poll(written).toEqual(mornings);
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const title = (page: Page, name: string) =>
  page.getByRole('heading', { level: 2, name, exact: true });
const box = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true });
/** The box of a job. Its place comes after its title. */
const jobBox = (page: Page, job: string) =>
  page.getByRole('checkbox', { name: new RegExp(`^Done: ${job}(,|$)`) });
const said = (page: Page, words: string) => page.getByText(words, { exact: true });
/** Says how many cans there are to carry. Until then the round is only what matters most. */
const carry = async (page: Page, cans: string) => {
  const strip = page.getByRole('group', { name: /^How many (more )?cans can you carry\?$/ });
  const more = button(page, 'Carry more or fewer cans');
  await expect(strip.or(more)).toBeVisible();
  if (await more.isVisible()) await more.tap();
  await strip.getByText(cans, { exact: true }).tap();
};
const jobs = (page: Page) => page.getByRole('list', { name: /^Jobs: / }).getByRole('listitem');
const crops = (page: Page) =>
  page.getByRole('list', { name: 'Ready to harvest' }).getByRole('button');

/** A dialog with this button in it, and not one of the messages. */
const sheetOf = (page: Page, action: string) =>
  page.getByRole('dialog').filter({ has: page.getByRole('button', { name: action, exact: true }) });

/** Pulls a row aside with a finger, by so many pixels. */
async function swipe(page: Page, browserName: string, row: Locator, by: number) {
  // Clear of the tabs, and of what has just been said above them.
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const area = await row.boundingBox();
  if (!area) throw new Error('Not on the page');
  const [x, y] = [area.x + area.width / 2, area.y + area.height / 2];
  const steps = Array.from({ length: 8 }, (_, n) => x + (by * (n + 1)) / 8);
  if (browserName === 'chromium') {
    const devtools = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchX?: number) =>
      devtools.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: touchX === undefined ? [] : [{ x: touchX, y }],
      });
    await touch('touchStart', x);
    for (const step of steps) await touch('touchMove', step);
    await touch('touchEnd');
    return;
  }
  // Nobody can give WebKit a touch that moves, so the page gets the events that one would cause.
  await page.evaluate(
    ({ x, y, steps }) => {
      const on = document.elementFromPoint(x, y);
      const send = (type: string, clientX: number) =>
        on?.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            isPrimary: true,
            pointerType: 'touch',
            pointerId: 7,
            clientX,
            clientY: y,
          }),
        );
      send('pointerdown', x);
      for (const step of steps) send('pointermove', step);
      send('pointerup', steps.at(-1) ?? x);
    },
    { x, y, steps },
  );
}

test('every thirsty bed is watered in two taps after opening the app, and that can be undone', async ({
  page,
}) => {
  await openToday(page, JUNE);
  await page.goto('./#/welcome/start');
  await button(page, /^The plan that is here/).click();
  await expect(heading(page, 'My plot')).toBeVisible();
  // The address that the home screen has. After the welcome it leads here in summer.
  await page.goto('about:blank');
  await page.goto('./');
  await carry(page, 'All');
  await button(page, 'Water all 5').tap();
  await expect(said(page, 'Watered 5 beds')).toBeVisible();
  await expect(box(page, 'Watered: Rhubarb bed')).toBeChecked();
  await button(page, 'Undo').tap();
  await expect(box(page, 'Watered: Rhubarb bed')).not.toBeChecked();

  await button(page, 'Water all 5').tap();
  await expect(title(page, 'Needs water')).toBeHidden();
  await page.reload();
  await expect(title(page, 'Jobs')).toBeVisible();
  await expect(title(page, 'Needs water')).toBeHidden();
});

test('beds are ticked one by one, and a second tap takes a slip back', async ({ page }) => {
  await openToday(page, JUNE);
  await carry(page, 'All');
  await box(page, 'Watered: Bed 8').tap();
  await box(page, 'Watered: Bed 6').tap();
  await box(page, 'Watered: Bed 8').tap();
  await expect(box(page, 'Watered: Bed 8')).not.toBeChecked();
  // What is ticked goes after a moment.
  await expect(box(page, 'Watered: Bed 6')).toBeHidden();
  await expect(box(page, 'Watered: Bed 8')).toBeVisible();
  await expect(button(page, 'Water all 4')).toBeVisible();
});

test('with only so many cans, they go to what needs them most', async ({ page }) => {
  await openToday(page, JUNE);
  const beds = page.getByRole('list', { name: 'Beds to water' }).getByRole('button');
  await expect(
    page.getByText(/^\d+ cans in all, about \d+ litres\. The \d+ that matter most come first\.$/),
  ).toBeVisible();
  await expect(beds).toHaveText([/^Strawberry bed.*Strawberries, in flower or in fruit\./]);

  await carry(page, '30');
  await expect(beds).toHaveText([/^Strawberry bed/, /^Bed 1/]);
  await expect(said(page, 'Next in line: Bed 6, Bed 8 and Rhubarb bed.')).toBeVisible();
  await carry(page, '10');
  await expect(beds).toHaveText([/^Strawberry bed\s*10 cans.*A good soak would take 20 cans\.$/]);

  await button(page, 'Water it').tap();
  await expect(said(page, 'Watered Strawberry bed')).toBeVisible();
  await expect(page.getByText(/^That was your 10 cans\. Next in line: /)).toBeVisible();
  // The app may be closed on the way to the tap.
  await page.reload();
  await expect(page.getByText(/^That was your 10 cans\. Next in line: /)).toBeVisible();
  await carry(page, '10');
  await expect(beds).toHaveText([/^Bed 1\s*10 cans/]);
});

test('how much the beds got can be put right', async ({ page }) => {
  await openToday(page, JUNE);
  await carry(page, 'All');
  await button(page, 'Water all 5').tap();
  await button(page, 'Change amount').tap();
  const dialog = page.getByRole('dialog', { name: 'How much did each bed get?' });
  const total = dialog.getByRole('status');
  const soaked = await total.innerText();
  await dialog.getByText('Light', { exact: true }).tap();
  await expect(total).not.toHaveText(soaked);
  await dialog.getByRole('button', { name: 'Close' }).tap();
  await expect(dialog).toBeHidden();
  await expect(said(page, 'Watered 5 beds')).toBeVisible();
  await button(page, 'Undo').tap();
  await expect(button(page, 'Water all 5')).toBeVisible();
});

test('a job is ticked off, and Undo brings it back', async ({ page }) => {
  await openToday(page, JUNE);
  const job = jobBox(page, 'Clear the purple sprouting broccoli');
  await job.tap();
  await expect(said(page, 'Done: clear the purple sprouting broccoli')).toBeVisible();
  await expect(job).toBeHidden();
  await button(page, 'Undo').tap();
  await expect(job).not.toBeChecked();
});

test('a job can be done on another day, put off or turned down', async ({ page }) => {
  await openToday(page, JUNE);
  const open = (name: string) => button(page, new RegExp(`^${name}`)).tap();
  const dialog = page.getByRole('dialog');

  // What is put off makes room for the next, and is behind this from then on.
  await button(page, /^Show \d+ more jobs?$/).tap();
  await open('Cut out flower stalks');
  await expect(dialog.getByRole('heading', { name: 'Cut out flower stalks' })).toBeVisible();
  await dialog.getByRole('button', { name: 'On Saturday' }).tap();
  await expect(said(page, 'Put off until Sat 20 Jun: cut out flower stalks')).toBeVisible();
  await expect(jobs(page).filter({ hasText: 'Cut out flower stalks' })).toContainText(
    'From Sat 20 Jun',
  );

  await open('Prune, summer only');
  await dialog.getByRole('button', { name: 'Not needed' }).tap();
  await expect(said(page, 'Not needed: prune, summer only')).toBeVisible();
  await expect(jobs(page).filter({ hasText: 'Prune, summer only' })).toHaveCount(0);

  await open('Clear the purple sprouting broccoli');
  await dialog.getByRole('button', { name: 'It was on another day' }).tap();
  await dialog.getByLabel('Done on').fill('2026-06-14');
  await dialog.getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(said(page, 'Done: clear the purple sprouting broccoli')).toBeVisible();
});

test('a handful of jobs shows at first, by bed, each with when, and with why a tap away', async ({
  page,
}) => {
  // Someone who set the app up at Christmas, and comes back to it in July.
  await openToday(page, '2026-12-24');
  await visitToday(page, '2027-07-15');
  for (const mine of ['Mend the gate', 'Oil the shears']) {
    await button(page, 'Add a job').tap();
    await page.getByLabel('What is to be done').fill(mine);
    await button(page, 'Save').tap();
    await expect(page.getByLabel('What is to be done')).toHaveCount(0);
  }
  await expect(button(page, /^Show \d+ more jobs$/)).toBeVisible();
  const first = await jobs(page).allInnerTexts();
  expect(first.length).toBeLessThanOrEqual(6);
  // A title, and then what for and when.
  for (const row of first) expect(row).toMatch(/^.+\n+.+\.$/);
  await jobs(page).first().getByRole('button').tap();
  await expect(sheetOf(page, 'Done')).toContainText(/\. .+\./);
  await sheetOf(page, 'Done').getByRole('button', { name: 'Close' }).tap();

  await button(page, /^Show \d+ more jobs$/).tap();
  expect(await jobs(page).count()).toBeGreaterThan(6);
  await button(page, 'Show fewer').tap();
  await expect(jobs(page)).toHaveCount(first.length);
});

test('a job is pulled aside: to the right when it is done, to the left for later', async ({
  page,
  browserName,
}) => {
  await openToday(page, JUNE);
  const done = jobs(page).filter({ hasText: 'Thin the seedlings' });
  await swipe(page, browserName, done, 160);
  await expect(said(page, 'Done: thin the seedlings')).toBeVisible();
  await expect(done).toHaveCount(0);
  const later = jobs(page).filter({ hasText: 'Cut out flower stalks' });
  await swipe(page, browserName, later, -160);
  await expect(said(page, 'Put off until tomorrow: cut out flower stalks')).toBeVisible();
  await expect(later).toContainText('From tomorrow');
  // Pulling a row is not a tap on it.
  await expect(
    page.getByRole('dialog', { name: 'Cut out flower stalks', exact: true }),
  ).toBeHidden();
});

test('a job for the month is ticked off or hidden for good, and comes back from Settings', async ({
  page,
}) => {
  await openToday(page, JUNE);
  await page.goto('./#/today/later');
  const inMonth = page.getByRole('list', { name: 'This month' }).getByRole('listitem');
  await expect(inMonth).toHaveCount(4);
  await jobBox(page, 'Cut the grass and its edges').tap();
  await expect(said(page, 'Done: cut the grass and its edges')).toBeVisible();
  await expect(inMonth).toHaveCount(3);
  await expect(said(page, '1 done')).toBeVisible();

  const weeds = inMonth.filter({ hasText: 'Hoe off the small weeds' });
  await weeds.getByRole('button').tap();
  const dialog = page.getByRole('dialog', { name: 'Hoe off the small weeds', exact: true });
  await expect(dialog.getByRole('list').first()).toContainText('Weed by hand');
  await dialog.getByRole('button', { name: 'Never' }).tap();
  await expect(said(page, 'Hidden for good: hoe off the small weeds')).toBeVisible();
  await expect(weeds).toHaveCount(0);

  await page.goto('./#/settings');
  await button(page, 'Show again: Hoe off the small weeds').tap();
  await expect(said(page, 'Shown again: hoe off the small weeds')).toBeVisible();
  await page.goto('./#/today/later');
  await expect(weeds).toBeVisible();
});

test('no-dig beds get a top-up in winter, and one that is not is covered', async ({ page }) => {
  await openToday(page, '2026-11-09');
  await button(page, /^Top up the mulch on 6 beds/).tap();
  const dialog = page.getByRole('dialog', { name: /^(Top up|Cover)/ });
  await expect(dialog).toContainText('A no-dig bed gets 2.5 to 5 cm of compost on top each year');
  await dialog.getByRole('button', { name: 'Bed 9' }).tap();
  await dialog.getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(said(page, 'Done: top up the mulch on 5 beds')).toBeVisible();
  await expect(jobBox(page, 'Top up the mulch on Bed 9')).toBeVisible();

  await page.goto('./#/plot');
  await button(page, /^Bed 9\b/).press('Enter');
  await openSection(page, 'Bed settings');
  await page.getByRole('switch', { name: 'No-dig' }).tap();
  await page.goto('./#/today');
  await jobBox(page, 'Cover Bed 9 for the winter').tap();
  await dialog.getByText('Straw', { exact: true }).tap();
  await dialog.getByRole('button', { name: 'Done', exact: true }).tap();
  await expect(said(page, 'Done: cover Bed 9 for the winter')).toBeVisible();
});

test('a harvest is logged in two taps', async ({ page }) => {
  await openToday(page, JUNE);
  await expect(crops(page)).toHaveText([/^Pull rhubarb/, /^Pick strawberries/]);
  await crops(page).last().tap();
  await button(page, 'Log harvest').tap();
  await expect(said(page, 'Harvest logged: strawberries')).toBeVisible();
  // There is nothing to pick again so soon.
  await expect(crops(page)).toHaveText([/^Pull rhubarb/]);
  await button(page, 'Undo').tap();
  await expect(crops(page)).toHaveCount(2);
});

test('a job of my own is added, changed and ticked off', async ({ page }) => {
  await openToday(page, JUNE);
  await button(page, 'Add a job').tap();
  await page.getByLabel('What is to be done').fill('Mend the gate');
  await button(page, 'Save').tap();
  // It can wait, so it comes after what cannot.
  await button(page, /^Show \d+ more jobs?$/).tap();
  await expect(jobs(page).filter({ hasText: 'Mend the gate' })).toContainText('Any time.');

  await button(page, /^Mend the gate/).tap();
  await button(page, 'Change it').tap();
  await page.getByLabel('By when').fill('2026-06-19');
  await button(page, 'Save').tap();
  await expect(jobs(page).filter({ hasText: 'Mend the gate' })).toContainText('By tomorrow.');

  await jobBox(page, 'Mend the gate').tap();
  await expect(jobBox(page, 'Mend the gate')).toBeHidden();
});

/** A clear, still night with the air just above freezing, so that the ground freezes. */
const coldNight = (day: number): Partial<MadeUpDay> =>
  day === 0 || day === 1 ? { minC: day === 1 ? 0.4 : 5, cloudPct: 5, windKmh: 4 } : {};

/** Writes down that a crop was planted out on a day. */
async function plantedOut(page: Page, bed: string, crop: string, day: string, how = 'Planted out') {
  await page.goto('./#/plot');
  await button(page, new RegExp(`^${bed}\\b`)).press('Enter');
  await button(page, 'Show more').press('Enter');
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await sheet(page)
    .getByRole('button', { name: new RegExp(`^${crop}`) })
    .click();
  await sheet(page).getByText('Growing now', { exact: true }).click();
  await sheet(page).getByText(how, { exact: true }).last().click();
  await sheet(page).getByLabel('Planted on').fill(day);
  await sheet(page)
    .getByRole('button', { name: /^Add \d/ })
    .click();
  // Its form closes once it is saved, and says so.
  const added = page.getByText(/ added to /);
  await expect(added).toBeVisible();
  // The message rides on the sheet, which goes down once the form has closed.
  await sheetAtRest(page);
  await page.getByLabel('Dismiss').tap();
  await expect(added).toBeHidden();
  await page.goto('./#/today');
}

test('a frost is announced when something tender is out there, and only then', async ({ page }) => {
  await openToday(page, MAY, { hour: 16, dayOf: coldNight });
  const warning = title(page, 'Ground frost tonight');
  await expect(title(page, 'Jobs')).toBeVisible();
  await expect(warning).toBeHidden();

  await plantedOut(page, 'Bed 3', 'Courgette', '2026-05-11');
  await expect(warning).toBeVisible();
  await expect(
    page.getByText(/Cover the courgettes in Bed 3 with fleece before dark\.$/),
  ).toBeVisible();
  await button(page, 'They’re covered').tap();
  await expect(warning).toBeHidden();
  await button(page, 'Undo').tap();
  await expect(warning).toBeVisible();
});

/** Two days that suit blight, the day after tomorrow and the one after. The rest is mild and dry. */
const blightDays = (day: number): Partial<MadeUpDay> => ({
  minC: 12,
  maxC: 20,
  humidityPct: day === 2 || day === 3 ? 94 : 70,
});

test('blight weather is announced where potatoes grow, until it is dealt with', async ({
  page,
}) => {
  await openToday(page, JULY, { dayOf: blightDays });
  const warning = button(page, /^Blight weather Thursday and Friday/);
  await expect(title(page, 'Weather').or(title(page, 'Jobs')).first()).toBeVisible();
  await expect(warning).toBeHidden();

  await plantedOut(page, 'Bed 3', 'Potato, maincrop', '2026-04-15', 'Planted');
  await expect(warning).toBeVisible();
  await button(page, /^Blight weather/).tap();
  await expect(
    page.getByText(/^The maincrop potatoes in Bed 3\. Look over the leaves/),
  ).toBeVisible();
  await button(page, 'I’ve looked').tap();
  await expect(warning).toBeHidden();
  await button(page, 'Undo').tap();
  await expect(warning).toBeVisible();

  await button(page, /^Blight weather/).tap();
  await button(page, 'Later').tap();
  await expect(said(page, 'Put off until Wed 15 Jul')).toBeVisible();
  await expect(warning).toBeHidden();
  await visitToday(page, '2026-07-15', { dayOf: (day) => blightDays(day + 1) });
  await button(page, /^Blight weather/).tap();
  await button(page, 'How to tell it').tap();
  await expect(heading(page, 'Blight')).toBeVisible();
});

test('without a location the jobs are there, and it says what is missing', async ({ page }) => {
  await page.clock.setFixedTime(at(JUNE, 9));
  await page.goto('./#/today');
  await expect(title(page, 'Where is your plot?')).toBeVisible();
  await expect(title(page, 'Jobs')).toBeVisible();
  await expect(title(page, 'Needs water')).toBeHidden();
  await button(page, 'Say where it is').tap();
  await expect(heading(page, 'Settings')).toBeVisible();
});

test('without a connection it works on, and says how old its forecast is', async ({ page }) => {
  await openToday(page, JUNE);
  await expect(title(page, 'Needs water')).toBeVisible();
  await page.unrouteAll();
  await page.route('https://*.open-meteo.com/**', (route) => route.abort());
  await page.clock.setFixedTime(at('2026-06-19', 11));
  await page.reload();
  await expect(page.getByText(/This forecast is from 1 day ago\.$/)).toBeVisible();
  await carry(page, 'All');
  await button(page, 'Water all 5').tap();
  await expect(said(page, 'Watered 5 beds')).toBeVisible();
});

test('the week ahead is a tap away', async ({ page }) => {
  await openToday(page, JUNE, { dayOf: (day) => (day === 2 ? { rainMm: 7, rainProb: 80 } : {}) });
  await button(page, /up to \d+ °C/).tap();
  const days = page.getByRole('list', { name: 'The week ahead' }).getByRole('listitem');
  await expect(days).toHaveCount(7);
  await expect(days.first()).toContainText('Tomorrow');
  await expect(days.nth(1)).toContainText(/Sat 20 Jun.*7 mm.*80% likely/s);
});

/** Everything that opens on top of the page, by what a tap on Today brings up. */
const dialogs = (page: Page): Record<string, () => Promise<void>> => ({
  week: () => button(page, /up to \d+ °C/).tap(),
  job: () => button(page, /^Cut out flower stalks/).tap(),
  harvest: () => crops(page).first().tap(),
  'new-job': () => button(page, 'Add a job').tap(),
});
const close = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Close' }).tap();

test('fits narrow phones, with every control big enough', async ({ page }) => {
  await openToday(page, JUNE);
  await carry(page, 'All');
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 780 });
    expect(await misfits(page)).toEqual({ width, small: [] });
    for (const [name, open] of Object.entries(dialogs(page))) {
      await open();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await misfits(page), name).toEqual({ width, small: [] });
      await close(page);
    }
  }
  await page.goto('./#/today');
  await button(page, /^No hurry.*small jobs for June\./).tap();
  await expect(heading(page, 'No hurry')).toBeVisible();
  await button(page, /^Hoe off the small weeds/).tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await misfits(page)).toEqual({ width: 390, small: [] });
  await close(page);
  await page.getByLabel('Back').tap();
  await expect(heading(page, 'Today')).toBeVisible();
});

test('after a while away, what is overdue is settled in one go', async ({ page }, info) => {
  const crop = (cropId: string, sowDirect: string, n: number, bedId: unknown, plotId: unknown) => ({
    ...{ id: `left-${n}`, plotId, bedId, cropId, methodId: 'direct-sow', layout: 'rows', plan: {} },
    ...{ seasonYear: 2026, seed: n, actual: { sowDirect }, rev: 1 },
    ...{ createdAt: 0, updatedAt: 0, deletedAt: null },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await plotFrom(
    page,
    ({ plots, beds, plantings }) => {
      const five = beds?.find(({ name }) => name === 'Bed 5');
      const left = ['chinese-cabbage', 'florence-fennel'].flatMap((id) => [
        [id, '2026-08-08'],
        [id, '2026-08-12'],
      ]) as [string, string][];
      left.push(['endive', '2026-08-15']);
      plantings?.splice(
        0,
        plantings.length,
        ...left.map(([id, day], n) => crop(id, day, n, five?.id, plots?.[0]?.id)),
      );
    },
    {},
    new Date(at('2027-01-10', 9)),
  );
  await page.goto('./#/today');
  await button(page, /^Catch up on all 5$/).click();
  const dialog = page.getByRole('dialog', { name: 'Catch up' });
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
  const endive = dialog.getByRole('listitem').filter({ hasText: /endive/ });
  await endive.getByRole('radio').first().check();
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
  await endive.getByRole('button', { name: 'Can’t remember' }).click();
  await endive.scrollIntoViewIfNeeded();
  for (const theme of ['light', 'dark', 'sun']) {
    await page.evaluate((t) => {
      document.documentElement.dataset.theme = t;
    }, theme);
    await snap(page, { path: `screenshots/today-catch-up-${theme}-${info.project.name}.png` });
  }
  expect(await misfits(page)).toEqual({ width: 390, small: [] });
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(button(page, /^Catch up on all 5$/)).toBeVisible();
});

test('a job to sow says which day of the week is best, and a crop how far off its harvest is', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await plotFrom(
    page,
    ({ plots, beds, plantings }) => {
      const five = beds?.find(({ name }) => name === 'Bed 5');
      const row = {
        ...{ plotId: plots?.[0]?.id, bedId: five?.id, layout: 'rows', seasonYear: 2026, seed: 1 },
        ...{ methodId: 'direct-sow', rev: 1, createdAt: 0, updatedAt: 0, deletedAt: null },
      };
      const plan = { sowDirect: { from: '2026-06-10', to: '2026-06-30' } };
      plantings?.splice(
        0,
        plantings.length,
        { ...row, id: 'planned', cropId: 'beetroot', plan, actual: {} },
        { ...row, id: 'sown', cropId: 'carrot', plan: {}, actual: { sowDirect: '2026-05-10' } },
      );
    },
    // It is a Monday, and rains on Thursday.
    { rain: { 3: 6 } },
  );
  await page.goto('./#/today');
  await page.getByRole('button', { name: /^Sow beetroot/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Sow beetroot' });
  await expect(dialog).toContainText(
    'Tomorrow or Wed 17 Jun looks best: dry, with rain to follow.',
  );
  // And how to go about it, with the rows as the map draws them.
  await expect(dialog.getByRole('definition').first()).toHaveText('2.5 cm');
  await expect(dialog).toContainText(/Rows\d.* cm from the (north|east|south|west)/);
  await expect(dialog).toContainText('Sow thinly, then thin to one every 10 cm');
  for (const theme of ['dark', 'sun', 'light']) {
    await page.evaluate((t) => {
      document.documentElement.dataset.theme = t;
    }, theme);
    await page.screenshot({
      path: `screenshots/today-best-day-${theme}-${info.project.name}.png`,
    });
  }
  expect(await misfits(page)).toEqual({ width: 390, small: [] });
  await page.goto('./#/planting/sown');
  await expect(
    page.getByText(/^Ready to (lift|pull) .* That is \d+ to \d+ weeks away\.$/),
  ).toBeVisible();
  await page.screenshot({
    path: `screenshots/planting-how-far-off-light-${info.project.name}.png`,
  });
});

test.describe('pictures', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const shoot = async (page: Page, info: TestInfo, name: string) => {
    await page.evaluate(() => document.fonts.ready);
    for (const theme of ['light', 'dark', 'sun']) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
      }, theme);
      await snap(page, {
        path: `screenshots/today-${name}-${theme}-${info.project.name}.png`,
      });
    }
  };
  /** The whole page at once, with the tabs under it. */
  const unroll = async (page: Page) => {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 390, height });
  };

  test('a dry day, and what opens on it', async ({ page }, info) => {
    await openToday(page, JUNE);
    await expect(title(page, 'Needs water')).toBeVisible();
    for (const [name, open] of Object.entries(dialogs(page))) {
      await open();
      await expect(page.getByRole('dialog')).toBeVisible();
      await shoot(page, info, name);
      await close(page);
    }
    await carry(page, '30');
    await unroll(page);
    await shoot(page, info, 'dry');
  });

  test('a frost on its way', async ({ page }, info) => {
    await openToday(page, MAY, { hour: 16, dayOf: coldNight });
    await plantedOut(page, 'Bed 3', 'Courgette', '2026-05-11');
    await expect(title(page, 'Ground frost tonight')).toBeVisible();
    await unroll(page);
    await shoot(page, info, 'frost');
  });

  test('a frost that may come, and one that has moved or gone', async ({ page }, info) => {
    const frostAfter = (days: number) => (day: number) => (day === days ? { minC: -1.6 } : {});
    await openToday(page, MAY, { hour: 16, dayOf: frostAfter(5) });
    await plantedOut(page, 'Bed 3', 'Courgette', '2026-05-11');
    await expect(title(page, 'Frost possible on the night of Sat 16 May')).toBeVisible();
    await shoot(page, info, 'frost-possible');
    await frostRemembered(page, ['2026-05-17']);

    await visitToday(page, '2026-05-13', { dayOf: frostAfter(5) });
    await expect(title(page, 'Frost possible on the night of Sun 17 May')).toBeVisible();
    await expect(page.getByText(/the night of Sat 16 May now looks milder/)).toBeVisible();
    await shoot(page, info, 'frost-moved');
    await frostRemembered(page, ['2026-05-18']);

    await visitToday(page, '2026-05-14');
    await expect(title(page, 'Frost less likely on the night of Sun 17 May')).toBeVisible();
    await shoot(page, info, 'frost-gone');
    await button(page, 'Got it').tap();
    await expect(page.getByText(/^Frost less likely/).first()).toHaveText(/: dealt with$/);
  });

  test('blight weather, wind and a pest', async ({ page }, info) => {
    const dayOf = (day: number) => ({ ...blightDays(day), ...(day === 1 && { windKmh: 29 }) });
    await openToday(page, JULY, { dayOf });
    await plantedOut(page, 'Bed 3', 'Potato, maincrop', '2026-04-15', 'Planted');
    await plantedOut(page, 'Bed 4', 'Kale', '2026-06-01');
    await expect(button(page, /^Blight weather Thursday and Friday/)).toBeVisible();
    await button(page, /more warnings?$/).tap();
    await unroll(page);
    await shoot(page, info, 'alerts');
  });
});

test('with nothing left that has no day, Today has no row for it, and its page says so', async ({
  page,
}) => {
  await page.clock.setFixedTime('2026-07-15T10:00:00');
  await page.goto('./#/settings');
  await page.getByRole('switch', { name: 'Show them under “No hurry”' }).click();
  await page.goto('./#/today/later');
  await expect(page.getByRole('heading', { name: 'No hurry' })).toBeVisible();
  const empty = page.getByText('Nothing here just now');
  await expect(empty).toBeHidden();
  const away = page.getByRole('button', { name: /^(Put this list away|Hide.*|Later|Not now)$/ });
  await expect(away.first()).toBeVisible();
  // The list of things to set up is put away from its end.
  await page
    .getByRole('button', { name: /^Show \d+ more$/ })
    .first()
    .click();
  while ((await away.count()) > 0) {
    const before = await away.count();
    await away.first().click();
    await expect.poll(() => away.count()).toBeLessThan(before);
  }
  await expect(empty).toBeVisible();
  await page.goto('./#/today');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^No hurry/ })).toBeHidden();
});

test('picks what fits in the time there is', async ({ page }, info) => {
  await openToday(page, JUNE);
  await button(page, 'Pick jobs for the time you have').tap();
  const strip = page.getByRole('group', { name: 'How long do you have?' });
  // The strip is where the button was, and an iPhone takes two taps at once in one place for a zoom.
  await expect(async () => {
    await strip.getByText('1 hour', { exact: true }).tap();
    await expect(strip.getByRole('radio', { name: '1 hour' })).toBeChecked({ timeout: 500 });
  }).toPass();
  const sum = page.getByText(/ takes? about .*(minutes|hours?)\./);
  await expect(sum).toBeVisible();
  await expect(button(page, /^Show \d+ more jobs?$/)).toHaveCount(0);
  await button(page, /^Show \d+ jobs? left for another day$/).tap();
  const left = page.getByRole('list', { name: 'Left for another day' });
  await expect(left.getByRole('listitem').first()).toBeVisible();
  expect(await misfits(page)).toEqual({ width: page.viewportSize()?.width, small: [] });
  await strip.scrollIntoViewIfNeeded();
  await shoot(page, 'today-an-hour', info.project.name);
  await snap(page, {
    path: `screenshots/today-an-hour-all-${info.project.name}.png`,
    fullPage: true,
  });
  const words = await sum.textContent();

  await visitToday(page, JUNE);
  await expect(page.getByText(words ?? '')).toBeVisible();
  // The next day starts without it.
  await visitToday(page, '2026-06-19');
  await expect(button(page, 'Pick jobs for the time you have')).toBeVisible();
});
