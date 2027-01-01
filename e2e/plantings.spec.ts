import { expect, type Page, test } from '@playwright/test';
import { heading, mapAtRest, misfits, putAway, sheet, sheetAtRest } from './helpers';

/** The app takes the date from the clock, so a test can visit any season. */
const goToDate = (page: Page, date: string) => page.clock.setFixedTime(`${date}T10:00:00`);

async function openBed(page: Page, name: string) {
  await page.goto('./#/plot');
  await page.getByRole('button', { name: new RegExp(`^${name}\\b`) }).press('Enter');
  // With a key, because the sheet grows by a line when it knows whose roots reach the bed. A tap in
  // that moment ends beside the button.
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
}

/** Opens the form for a crop in a bed. */
async function choose(page: Page, bed: string, crop: string) {
  await openBed(page, bed);
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await sheet(page)
    .getByRole('button', { name: new RegExp(`^${crop}`) })
    .click();
}
/** The button that saves the form. What is growing already is added, and the rest is planned. */
const save = (page: Page) => sheet(page).getByRole('button', { name: /^(Plan|Add) \d/ });

const growing = (page: Page) =>
  sheet(page).getByRole('list', { name: 'Growing now and next' }).getByRole('button');
const step = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Steps' }).getByRole('button', { name });

interface Point {
  x: number;
  y: number;
}

test('a bed is planted in four taps, without a connection', async ({ page, context }) => {
  await goToDate(page, '2027-02-20');
  await openBed(page, 'Bed 5');
  await context.setOffline(true);
  await expect(sheet(page).getByText('Nothing has been planted here yet.')).toBeVisible();

  // By mouse, because these come faster than from any finger. A finger's second tap within 0.4 s, in
  // the same place on something new, is taken for a slip.
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await sheet(page).getByRole('button', { name: /^Leek/ }).click();
  await sheet(page).getByRole('button', { name: 'Musselburgh' }).click();
  // The bed is 3 m by 1.2 m. Leeks stand 15 cm apart in rows 30 cm apart: 4 rows of 20.
  await expect(sheet(page).getByText('4 rows of 20, 15 cm apart')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Plan 80 leeks' }).click();

  await expect(page.getByText('80 leeks planned in Bed 5')).toBeVisible();
  await expect(growing(page)).toHaveText([/^Leek ‘Musselburgh’Sow /]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(growing(page)).toHaveCount(0);
});

test('the map is close to a bed for as long as its sheet is open for planting', async ({
  page,
}) => {
  await goToDate(page, '2027-02-20');
  await page.goto('./#/plot');
  const whole = await mapAtRest(page);
  const isClose = () => expect.poll(() => mapAtRest(page)).toBeGreaterThan(whole * 1.2);
  const close = async () => {
    await sheetAtRest(page);
    await sheet(page).getByLabel('Close').tap();
    await expect(sheet(page)).toBeHidden();
    await mapAtRest(page, whole);
  };
  const plant = () => sheet(page).getByRole('button', { name: 'Plant', exact: true }).tap();
  await openBed(page, 'Bed 5');
  await plant();
  await isClose();
  // The sheet comes all the way up for the keyboard, and goes back down with the new plants.
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill('leek');
  await sheet(page).getByRole('button', { name: /^Leek/ }).tap();
  await save(page).tap();
  await expect(growing(page)).toHaveCount(1);
  await sheetAtRest(page);
  await isClose();
  await close();

  // Closed halfway, with the list of crops still on the sheet as it slides away.
  await openBed(page, 'Bed 5');
  await plant();
  await isClose();
  await close();
});

test('repeat sowings are changed one at a time or together', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await openBed(page, 'Bed 5');
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Find a crop or variety' }).fill('loose leaf');
  await sheet(page)
    .getByRole('button', { name: /^Lettuce, loose-leaf/ })
    .click();
  await sheet(page).getByLabel('How to start it').selectOption('Sow in the ground');
  await sheet(page).getByRole('radio', { name: 'A day' }).check();
  await sheet(page).getByLabel('Start on').fill('2027-05-01');
  await sheet(page).getByRole('switch', { name: 'Repeat sowings' }).check();
  await sheet(page).getByRole('textbox', { name: 'Days between them' }).fill('20');
  await sheet(page).getByRole('button', { name: 'Plan 4 sowings' }).click();
  const planned = ['1 to 7 May', '21 to 27 May', '10 to 16 Jun', '30 Jun to 6 Jul'];
  await expect(growing(page)).toHaveText(
    planned.map((when, i) => new RegExp(`Sowing ${i + 1} of 4. Sow outdoors ${when}.`)),
  );

  // The second one and those after it, a week later.
  await growing(page).nth(1).click();
  await step(page, 'Sow outdoors').click();
  await page.getByLabel('From').fill('2027-05-28');
  await page.getByText('This and later ones').click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(step(page, 'Sow outdoors')).toContainText('28 May to 3 Jun');
  const others = page.getByRole('list', { name: 'The other sowings' }).getByRole('button');
  await expect(others).toHaveText([/1 to 7 May/, /17 to 23 Jun/, /7 to 13 Jul/]);

  // The variety of them all.
  await page.getByRole('button', { name: 'Say which variety' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Salad Bowl' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  // A tap while the dialog is on its way out can miss the row.
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);
  await expect(page.getByText('Salad Bowl.', { exact: true })).toBeVisible();
  await others.last().click();
  await expect(heading(page, 'Lettuce, loose-leaf ‘Salad Bowl’')).toBeVisible();
  await expect(page.getByText('Sowing 4 of 4.')).toBeVisible();

  // Only the last one goes.
  await page.getByRole('button', { name: 'Drop only this sowing' }).click();
  await expect(growing(page)).toHaveText([/Sowing 1 of 3/, /Sowing 2 of 3/, /Sowing 3 of 3/]);
});

test('a plan is changed, moved to another bed, and dropped', async ({ page }) => {
  await goToDate(page, '2027-02-20');
  await choose(page, 'Bed 5', 'Leek');
  await sheet(page).getByRole('radio', { name: 'A month' }).check();
  await sheet(page).getByRole('radio', { name: 'April' }).check();
  await save(page).click();
  await expect(growing(page)).toHaveText([/^LeekSow in a seedbed 1 to 30 Apr\./]);

  // The form opens with the plan as it is.
  await growing(page).click();
  await page.getByRole('button', { name: 'Change the plan' }).click();
  await expect(sheet(page).getByRole('radio', { name: 'As it is' })).toBeChecked();
  await expect(
    sheet(page).getByText('80 leeks. Sow in a seedbed from 1 to 30 Apr, and lift'),
  ).toBeVisible();
  await sheet(page).getByRole('radio', { name: 'A day' }).check();
  await sheet(page).getByLabel('Start on').fill('2027-04-10');
  await sheet(page).getByRole('button', { name: 'Save the plan' }).click();
  await expect(page.getByText('80 leeks: plan changed')).toBeVisible();
  await expect(growing(page)).toHaveText([/^LeekSow in a seedbed 10 to 16 Apr\./]);

  // It goes to another bed with its dates, and leaves nothing behind.
  await growing(page).click();
  await page.getByRole('button', { name: 'Move to another bed' }).click();
  const where = page.getByRole('dialog', { name: 'Where will the leeks move to?' });
  await expect(where.getByRole('button', { name: /^Bed 5/ })).toHaveCount(0);
  await where.getByRole('button', { name: /^Bed 7/ }).click();
  await sheet(page).getByRole('button', { name: 'Move 80 leeks here' }).click();
  await expect(page.getByText('80 leeks moved to Bed 7')).toBeVisible();
  await expect(sheet(page).getByRole('heading', { name: 'Bed 7' })).toBeVisible();
  await expect(growing(page)).toHaveText([/^LeekSow in a seedbed 10 to 16 Apr\./]);

  await growing(page).click();
  // With a key, because the notice about the move can still lie over the foot of the page.
  await page.getByRole('button', { name: 'Drop it' }).press('Enter');
  await expect(page.getByText('Leeks dropped')).toBeVisible();
  await expect(growing(page)).toHaveCount(0);
  await openBed(page, 'Bed 5');
  await expect(growing(page)).toHaveCount(0);
});

test('a space is marked out for a crop, on the map and in figures', async ({ page }) => {
  await goToDate(page, '2027-02-20');
  await choose(page, 'Bed 5', 'Leek');
  await sheet(page).getByText('My own', { exact: true }).click();
  const along = page.getByRole('textbox', { name: 'Along the bed (cm)' });
  await expect(along).toHaveValue('300');
  await along.fill('200');
  await along.press('Enter');
  await expect(sheet(page).getByText(/^They take 2 × 1\.2 m\./)).toBeVisible();

  // The sheet is made as small as it gets, for the most room on the map.
  await page.getByRole('button', { name: 'Make smaller' }).press('Enter');
  await sheetAtRest(page);
  await mapAtRest(page);
  // The bed runs up the screen or across it, whichever way the map makes the most of the room.
  const boxes = await Promise.all(
    ['se', 'ne', 'sw'].map((name) => page.locator(`[data-corner="${name}"]`).boundingBox()),
  );
  const [from, ...others] = boxes.map((box) => {
    if (!box) throw new Error('no corner');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }) as [Point, Point, Point];
  const farFrom = ({ x, y }: Point) => Math.hypot(x - from.x, y - from.y);
  const [end] = others.sort((a, b) => farFrom(b) - farFrom(a)) as [Point, Point];
  const towards = (px: number): [number, number] => [
    from.x + ((end.x - from.x) * px) / farFrom(end),
    from.y + ((end.y - from.y) * px) / farFrom(end),
  ];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(...towards(15), { steps: 3 });
  await page.mouse.move(...towards(80), { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await expect.poll(async () => Number(await along.inputValue())).toBeLessThan(180);
  await along.fill('150');
  await along.press('Enter');
  // A number that was set stays when the space is moved.
  const plants = page.getByRole('textbox', { name: 'Plants', exact: true });
  await plants.fill('12');
  await plants.press('Enter');
  await page.getByRole('button', { name: 'More: From the end' }).click();
  await expect(plants).toHaveValue('12');
  await plants.fill('40');
  await plants.press('Enter');
  await save(page).press('Enter');
  await putAway(page, '40 leeks planned in Bed 5');
  await expect(page.locator('[data-corner]')).toHaveCount(0);

  // The plan keeps that space when something else about it is changed.
  await growing(page).click();
  await page.getByRole('button', { name: 'Change the plan' }).click();
  await expect(sheet(page).getByText(/^They take 1\.5 × 1\.2 m\./)).toBeVisible();
});

test('what is growing gets another space, and is split in two', async ({ page }) => {
  await goToDate(page, '2027-06-20');
  await openBed(page, 'Bed 8');
  await growing(page).click();
  await page.getByRole('button', { name: 'Change the space' }).click();
  const along = page.getByRole('textbox', { name: 'Along the bed (cm)' });
  await along.fill('240');
  await along.press('Enter');
  await expect(sheet(page).getByText('64 leeks.')).toBeVisible();
  await page.getByRole('switch', { name: 'Split it in two' }).click();
  await expect(sheet(page).getByText('Second half: 32 leeks.')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Split it in two' }).press('Enter');

  await expect(growing(page)).toHaveCount(2);
  const notice = page.getByRole('dialog', { name: /split in two/ });
  await notice.getByRole('button', { name: 'Undo' }).click();
  await expect(growing(page)).toHaveCount(1);
});

test('the bed of what is growing is put right, and it can fail on a day', async ({ page }) => {
  await goToDate(page, '2027-06-20');
  await openBed(page, 'Bed 8');
  await growing(page).click();
  await page.getByRole('button', { name: 'It is in another bed' }).click();
  const where = page.getByRole('dialog', { name: 'Which bed are the leeks in?' });
  await expect(where.getByText('Use this to fix a mistake')).toBeVisible();
  await expect(where.getByRole('button', { name: /^Bed 8/ })).toHaveCount(0);
  await where.getByRole('button', { name: /^Bed 5/ }).click();
  await expect(sheet(page).getByText('80 leeks.')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'This is the right bed' }).press('Enter');
  await putAway(page, '80 leeks now in Bed 5');
  await expect(sheet(page).getByRole('heading', { name: 'Bed 5' })).toBeVisible();

  await growing(page).click();
  await page.getByRole('button', { name: 'It failed' }).press('Enter');
  const failing = page.getByRole('dialog', { name: 'Leeks failed' });
  await failing.getByRole('button', { name: 'Dried out' }).press('Enter');
  await failing.getByRole('button', { name: 'On a day I know' }).press('Enter');
  await failing.getByLabel('Which day').fill('2027-06-15');
  await failing.getByRole('button', { name: 'Save' }).press('Enter');
  await expect(page.getByText(/^It failed Tue 15 Jun\. Dried out\.$/)).toBeVisible();
  // Its ground is free now, and this says what for.
  await expect(page.getByRole('heading', { name: 'What could go in its place' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'It is growing after all' })).toBeVisible();
});

test('a crop starts in pots before it has a bed', async ({ page }) => {
  await goToDate(page, '2027-03-10');
  await page.goto('/#/crops/tomato?do=plant');
  await page.getByRole('button', { name: 'Plan it without a bed' }).press('Enter');
  await expect(page.getByText(/not in a bed yet\./)).toBeVisible();
  await page.getByRole('checkbox', { name: /^Sow indoors.*done today/ }).click();
  // Once that is saved, the button is in another place on the page.
  await expect(page.getByRole('button', { name: 'It failed' })).toBeVisible();
  await page.getByRole('button', { name: 'Choose a bed' }).press('Enter');
  const where = page.getByRole('dialog', { name: 'Where will the outdoor tomatoes go?' });
  await where.getByRole('button', { name: /^Bed 5/ }).click();
  await sheet(page).getByRole('button', { name: 'Put it here' }).press('Enter');
  await expect(growing(page)).toHaveCount(1);

  // Still in pots, it can go elsewhere, with a word when there is less room for it.
  await growing(page).press('Enter');
  await page.getByRole('button', { name: 'Move to another bed' }).press('Enter');
  const other = page.getByRole('dialog', { name: 'Where will the outdoor tomatoes move to?' });
  await other.getByRole('button', { name: /^Bed 7/ }).click();
  const along = page.getByRole('textbox', { name: 'Along the bed (cm)' });
  await along.fill('60');
  await along.press('Enter');
  await expect(sheet(page).getByText(/Room for \d+ of the \d+\./)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Move here' }).press('Enter');
  await expect(sheet(page).getByRole('heading', { name: 'Bed 7' })).toBeVisible();
});

test('another support is picked for a plan, and for what has been sown', async ({ page }) => {
  await goToDate(page, '2027-05-25');
  await choose(page, 'Bed 5', 'Runner bean');
  const support = page.getByRole('combobox', { name: 'Held up by' });
  const takes = (what: string | RegExp) => expect(support).toHaveAccessibleDescription(what);
  await expect(support).toHaveValue('double-row');
  await takes('30 canes of 2.4 m, and 2 more to lie along the top.');
  await support.selectOption('Wigwam');
  await takes('18 canes of 2.4 m, tied together at the top, for 2 wigwams.');
  await sheet(page).getByText('Half', { exact: true }).click();
  await expect(sheet(page).getByText(/9 round a wigwam, 90 cm across\./)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Plan 9 runner bean plants' }).click();
  await growing(page).click();
  await expect(page.getByText('Wigwam. 9 canes of 2.4 m, tied together at the top.')).toBeVisible();

  // The form opens at that question, and the plan keeps its number of plants.
  await page.getByRole('button', { name: 'Change the support' }).click();
  await expect(support).toBeInViewport();
  await expect(support).toHaveValue('wigwam');
  await support.selectOption('Double row of canes (usual)');
  await takes(/^9 canes of 2\.4 m, and 1 more to lie along the top\.$/);
  await sheet(page).getByRole('button', { name: 'Save the plan' }).click();
  await putAway(page, '9 runner bean plants: plan changed');

  // What has been sown stays on the ground that it has, so there is less room round a wigwam.
  await growing(page).click();
  await page.getByRole('checkbox', { name: 'Sow outdoors: done today' }).click();
  await putAway(page, 'Runner beans sown outdoors today');
  await page.getByRole('button', { name: 'Change the support' }).click();
  await support.selectOption('Wigwam');
  await expect(page.getByText(/^Room for \d of the 9 plants on the ground/)).toBeVisible();
  await support.selectOption('Net or trellis');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/^Net or trellis\. About 1\.8 m long/)).toBeVisible();
  const notice = page.getByRole('dialog', { name: 'Runner bean: net or trellis' });
  await notice.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText(/^Double row of canes\. 9 canes/)).toBeVisible();
});

test('repeat sowings that nobody has started on move together', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await choose(page, 'Bed 5', 'Lettuce, loose-leaf');
  await sheet(page).getByRole('radio', { name: 'A day' }).check();
  await sheet(page).getByLabel('Start on').fill('2027-04-30');
  await sheet(page).getByRole('switch', { name: 'Repeat sowings' }).check();
  await save(page).click();
  await expect(growing(page)).toHaveCount(4);

  // The first one is sown, so it stays where it is.
  await goToDate(page, '2027-05-03');
  await page.reload();
  await openBed(page, 'Bed 5');
  await growing(page).first().click();
  await page.getByRole('checkbox', { name: 'Sow outdoors: done today' }).click();
  await page.getByRole('list', { name: 'The other sowings' }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Move the 3 sowings to come to another bed' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Bed 7/ })
    .click();
  await sheet(page).getByRole('button', { name: 'Move 3 sowings here' }).click();
  await expect(growing(page)).toHaveCount(3);

  // One is to be another variety. It stays that when they are all sown closer together.
  await growing(page).nth(1).click();
  await page.getByRole('button', { name: 'Say which variety' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Salad Bowl' }).click();
  await page.getByText('Only this one').click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(heading(page, 'Lettuce, loose-leaf ‘Salad Bowl’')).toBeVisible();
  await page.getByRole('button', { name: 'Change the plan' }).click();
  await sheet(page).getByRole('textbox', { name: 'Days between them' }).fill('10');
  await sheet(page).getByRole('button', { name: 'Save the plan' }).press('Enter');
  await expect(growing(page)).toHaveText([
    /^Lettuce, loose-leafSowing 2 of 4\. Sow outdoors 4 to 10 Jun\./,
    /^Lettuce, loose-leaf ‘Salad Bowl’Sowing 3 of 4\. Sow outdoors 14 to 20 Jun\./,
    /^Lettuce, loose-leafSowing 4 of 4\. Sow outdoors 24 to 30 Jun\./,
  ]);
  await openBed(page, 'Bed 5');
  await expect(growing(page)).toHaveText([/Sown outdoors Mon 3 May/]);
});

test('a late sowing moves the rest of the plan', async ({ page }) => {
  await goToDate(page, '2027-04-20');
  await choose(page, 'Bed 5', 'Beetroot');
  await save(page).click();
  await growing(page).first().click();
  const harvest = step(page, 'Start lifting');
  const planned = await harvest.innerText();

  // Five weeks later it is sown at last.
  await goToDate(page, '2027-05-25');
  await page.reload();
  await page.getByRole('checkbox', { name: 'Sow outdoors: done today' }).click();
  await expect(step(page, 'Sown outdoors')).toContainText('Tue 25 May');
  await expect(harvest).not.toHaveText(planned);
  await expect(page.getByText('Sown outdoors Tue 25 May.', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Ready to lift about/)).toBeVisible();
});

test('a crop that is in the ground already is dated from the day it was sown', async ({ page }) => {
  await goToDate(page, '2026-12-24');
  await choose(page, 'Bed 5', 'Broad bean');
  await sheet(page).getByRole('radio', { name: 'A day' }).check();
  await sheet(page).getByLabel('Start on').fill('2026-11-10');
  await expect(sheet(page).getByText('That day has gone by.')).toBeVisible();
  await expect(save(page)).toBeDisabled();

  await sheet(page).getByRole('radio', { name: 'Growing now' }).check();
  await sheet(page).getByLabel('Sown on').fill('2026-11-10');
  await expect(save(page)).toHaveText(/^Add /);
  await save(page).click();
  // Sown in autumn, so for early summer. Beans that are sown in spring are later.
  await expect(growing(page)).toHaveText([
    /Sown outdoors Tue 10 Nov. Ready to pick about \w+ (May|Jun) to /,
  ]);
});

test('a sowing can be dated about right, and exactly after all', async ({ page }) => {
  await goToDate(page, '2026-12-24');
  await choose(page, 'Bed 5', 'Broad bean');
  await sheet(page).getByRole('radio', { name: 'Growing now' }).check();
  await sheet(page).getByLabel('Sown on').fill('2026-11-10');
  await sheet(page).getByRole('button', { name: 'I only know roughly' }).click();
  await expect(sheet(page).getByRole('button', { name: 'Early Nov' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await sheet(page).getByRole('button', { name: 'Mid Nov' }).click();
  await sheet(page).getByRole('button', { name: 'I know the day' }).click();
  await expect(sheet(page).getByLabel('Sown on')).toHaveValue('2026-11-15');
  await sheet(page).getByRole('button', { name: 'I only know roughly' }).click();
  await save(page).click();
  await expect(growing(page)).toHaveText([/Sown outdoors about mid Nov\. /]);
});

test('a few plants are counted one by one', async ({ page }) => {
  await goToDate(page, '2027-05-10');
  await choose(page, 'Bed 5', 'Tomato, outdoor');
  await expect(save(page)).toHaveText('Plan 6 outdoor tomato plants');
  await sheet(page).getByRole('button', { name: 'Less: Plants' }).click();
  await expect(save(page)).toHaveText('Plan 5 outdoor tomato plants');
});

test('what is picked every year stays until it is cleared', async ({ page }) => {
  await goToDate(page, '2026-12-24');
  await openBed(page, 'Rhubarb bed');
  await expect(growing(page)).toHaveText([/Ready to pull about \d+ to \d+ Apr\./]);
  await expect(sheet(page).getByRole('checkbox')).toHaveCount(0);

  await growing(page).click();
  // It was there before the app. Whoever knows since when can still say so.
  await expect(page.getByRole('checkbox', { name: /^Planted/ })).toHaveCount(0);
  await step(page, 'Planted Not noted').click();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await page.getByLabel('Done on').fill('2019-03-10');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Rhubarb planted in Mar 2019')).toBeVisible();
  await expect(page.getByText(/^Planted Mar 2019\.$/)).toBeVisible();

  // A season that would only come after the clearing is not one to plan for.
  const from = page.getByRole('textbox', { name: 'From' });
  await step(page, 'Clear the ground Not planned').click();
  await page.getByRole('radio', { name: 'Change the plan' }).check();
  await from.fill('2027-10-01');
  await page.getByRole('button', { name: 'Save' }).click();
  await step(page, 'Start pulling').click();
  await from.fill('2027-09-01');
  await expect(page.getByText(/^The ground is cleared on Fri 1 Oct, before that/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await page.keyboard.press('Escape');

  // Once it is to go before it can be picked again, nobody asks about picking it.
  await step(page, 'Clear the ground').click();
  await from.fill('2027-01-04');
  await expect(page.getByText(/^Nothing to pull before the ground is cleared/)).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Planted Mar 2019. Clear the ground from Mon 4 Jan.')).toBeVisible();
  await expect(page.getByText('Start pulling')).toHaveCount(0);

  await page.getByRole('checkbox', { name: 'Clear the ground: done today' }).click();
  await expect(page.getByText('Cleared Thu 24 Dec.')).toBeVisible();
  await page.getByRole('button', { name: 'Show Rhubarb bed' }).click();
  await expect(sheet(page).getByText('Nothing is growing here')).toBeVisible();
});

test('trees grow in a bed as much as crops do', async ({ page }) => {
  await goToDate(page, '2027-02-20');
  await openBed(page, 'Fruit bed');
  await expect(sheet(page).getByText('Growing apples and plums.')).toBeVisible();
  const plum = (where: string) =>
    `Plum/gage tree ${where}Ready to pick about early Aug to early Sep.`;
  await expect(growing(page)).toHaveText([
    'Apple treeReady to pick about mid Aug to early Oct.',
    plum('to the west'),
    plum('to the east'),
  ]);
  await growing(page).first().click();
  await expect(sheet(page).getByRole('heading', { name: 'Apple tree' })).toBeVisible();
});

test('deleting a planting leads to its bed, also when nothing was open before', async ({
  page,
  context,
}) => {
  await goToDate(page, '2027-04-20');
  await choose(page, 'Bed 5', 'Beetroot');
  await sheet(page).getByRole('radio', { name: 'Growing now' }).check();
  await save(page).click();
  await growing(page).click();
  await expect(heading(page, 'Beetroot')).toBeVisible();

  const other = await context.newPage();
  await goToDate(other, '2027-04-20');
  await other.goto(page.url());
  await other.getByRole('button', { name: 'Delete it' }).click();
  await expect(sheet(other).getByRole('heading', { name: 'Bed 5' })).toBeVisible();
});

test('fits a phone, with every control big enough', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fits = { width: 390, small: [] };
  await openBed(page, 'Bed 8');
  expect(await misfits(page), 'the bed').toEqual(fits);
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  expect(await misfits(page), 'the crops').toEqual(fits);
  await sheet(page)
    .getByRole('button', { name: /^Lettuce, loose-leaf/ })
    .click();
  await sheet(page).getByRole('radio', { name: 'A month' }).check();
  await sheet(page).getByRole('switch', { name: 'Repeat sowings' }).check();
  expect(await misfits(page), 'the form').toEqual(fits);
  await sheet(page)
    .getByRole('button', { name: /^Plan \d sowings/ })
    .click();
  await growing(page).nth(1).click();
  await expect(page.getByRole('list', { name: 'Steps' })).toBeVisible();
  expect(await misfits(page), 'a planting').toEqual(fits);
  await page.getByRole('list', { name: 'Steps' }).getByRole('button').first().click();
  await expect(page.getByRole('dialog', { name: /^Sow/ })).toBeVisible();
  expect(await misfits(page), 'a date').toEqual(fits);
});

test('what was sown is logged from Today, dated today, and a plan is not logged twice', async ({
  page,
}) => {
  await goToDate(page, '2027-07-14');
  await page.goto('./#/today');
  const log = async () => {
    await page.getByRole('button', { name: 'Log something you’ve done' }).click();
    await page.getByRole('button', { name: 'Sowed or planted' }).click();
    await page.getByRole('button', { name: /^Bed 5\b/ }).click();
  };
  await log();
  await sheet(page)
    .getByRole('button', { name: /^Carrot/ })
    .click();
  await expect(sheet(page).getByLabel('Sown on')).toHaveValue('2027-07-14');
  await sheet(page)
    .getByRole('button', { name: /^Log \d+ carrots/ })
    .click();
  await expect(page.getByText(/carrots added to Bed 5/)).toBeVisible();

  // A plan for the same bed is the first thing on offer, and one tap ticks it.
  await openBed(page, 'Bed 5');
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await sheet(page)
    .getByRole('button', { name: /^Radish/ })
    .click();
  await save(page).click();
  // Saving goes a page back, and only then is there another to go to.
  await expect(growing(page)).toHaveCount(2);
  await page.goto('./#/today');
  await log();
  const planned = sheet(page).getByRole('list', { name: 'Planned for this bed' });
  await planned.getByRole('checkbox', { name: /^Done today: Radish/ }).tap();
  await expect(page.getByText(/^Radish.* today$/)).toBeVisible();
  await expect(growing(page)).toHaveCount(2);
});
