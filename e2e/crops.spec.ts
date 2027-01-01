import { expect, type Page, test } from '@playwright/test';
import {
  findCrop,
  heading,
  misfits,
  openBed,
  openList,
  openSection,
  putAway,
  sheet,
} from './helpers';

/** The app takes the date from the clock, so a test can visit any season. */
const goToDate = (page: Page, date: string) => page.clock.setFixedTime(`${date}T10:00:00`);

const search = (page: Page) => page.getByRole('searchbox', { name: 'Find a crop or variety' });
/** The rows of a list, without the plus that some have at their end. */
const rows = (page: Page, list: string) =>
  page.getByRole('list', { name: list }).getByRole('button').filter({ hasText: /./ });
const found = (page: Page) => rows(page, 'Crops found');
const section = (page: Page, title: string | RegExp) =>
  page.getByRole('button', { name: title, expanded: false });
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click();
const months = (page: Page, field: string) => page.getByRole('group', { name: field });
const growing = (page: Page) =>
  sheet(page).getByRole('list', { name: 'Growing now and next' }).getByRole('button');
const notice = (page: Page, words: string) =>
  page.getByRole('region', { name: 'Notifications' }).getByText(words);
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });

test('a crop is found by any name it goes by, and by its varieties', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/plan/crops');
  await search(page).fill('zucchini');
  await expect(found(page)).toHaveText([/^Courgette/]);
  await search(page).fill('rutabaga');
  await expect(found(page)).toHaveText([/^Swede/]);

  // A variety opens on the page of its crop.
  await search(page).fill('oarsman');
  await expect(found(page)).toHaveText([/^Leek ‘Oarsman’/]);
  await found(page).click();
  const variety = page.getByRole('dialog', { name: 'Oarsman' });
  await expect(variety).toContainText('Resists leek rust.');
  await variety.getByRole('button', { name: 'Close' }).click();
  await expect(variety).toBeHidden();
  await expect(heading(page, 'Leek')).toBeVisible();

  await press(page, 'Back');
  await expect(search(page)).toHaveValue('oarsman');
  await expect(found(page)).toHaveText([/^Leek ‘Oarsman’/]);
});

test('Back returns to the same kind of crop and the same place in the list', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/plan/crops');
  await page.getByText('Vegetables', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Brassicas' })).toBeVisible();
  const parsnip = page.getByRole('button').filter({ hasText: /^Parsnip/ });
  await parsnip.evaluate((row) => row.scrollIntoView({ block: 'center' }));
  const place = () => page.evaluate(() => Math.round(window.scrollY));
  const before = await place();
  expect(before).toBeGreaterThan(500);

  await parsnip.click();
  await expect(heading(page, 'Parsnip')).toBeVisible();
  expect(await place()).toBe(0);
  await page.goBack();
  await expect(page.getByRole('radio', { name: 'Vegetables' })).toBeChecked();
  await expect.poll(async () => Math.abs((await place()) - before)).toBeLessThan(40);
});

test('the page of a crop has its year, its needs, its troubles and its sources', async ({
  page,
}) => {
  await goToDate(page, '2027-03-20');
  await page.goto('./#/crops/leek');
  await expect(page.getByText('Sow in a seedbed now, until early May. Lift')).toBeVisible();
  await expect(page.getByText('15 cm apart, with 30 cm between rows')).toBeVisible();
  await expect(page.getByText('Needs some water')).toBeVisible();
  await expect(page.getByText('It needs some feeding.')).toBeVisible();
  await expect(
    page.getByText('Ideally wait 3 years before growing the onion family'),
  ).toBeVisible();

  await section(page, 'Or: sow indoors, plant out').click();
  await expect(page.getByText('Sow indoors', { exact: true })).toBeVisible();
  await section(page, /^\d+ varieties$/).click();
  await expect(page.getByRole('list', { name: 'Varieties' })).toContainText('Musselburgh');
  await section(page, 'More about it').click();
  await expect(page.getByRole('link', { name: 'Royal Horticultural Society' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.rhs\.org\.uk\//,
  );

  // From a problem to another crop that gets it, and all the way back.
  await section(page, 'What can go wrong').click();
  await press(page, /^Allium leaf miner/);
  await expect(heading(page, 'Allium leaf miner')).toBeVisible();
  await expect(page.getByText('What to do')).toBeVisible();
  await section(page, 'What gets it').click();
  await press(page, /^Garlic/);
  await expect(heading(page, 'Garlic')).toBeVisible();
  await press(page, 'Back');
  await expect(heading(page, 'Allium leaf miner')).toBeVisible();
  await press(page, 'Back');
  await expect(heading(page, 'Leek')).toBeVisible();
});

test('a crop goes into a bed from its own page', async ({ page }) => {
  await goToDate(page, '2027-02-20');
  await page.goto('./#/crops/leek?variety=musselburgh');
  await dialog(page, 'Musselburgh').getByRole('button', { name: 'Choose a bed' }).click();
  const beds = dialog(page, 'Where will the leeks go?');
  await expect(beds.getByRole('button', { name: /^Bed 5/ })).toContainText('Nothing in it.');
  await beds.getByRole('button', { name: /^Bed 5/ }).click();

  // The form is filled in, down to the variety.
  await sheet(page).getByRole('button', { name: 'Plan 80 leeks' }).click();
  await expect(growing(page)).toHaveText([/^Leek ‘Musselburgh’Sow /]);
});

test('a crop goes on the grow list in one tap, and one Undo takes it off', async ({ page }) => {
  await goToDate(page, '2026-12-24');
  await page.goto('./#/crops/leek');
  await press(page, 'Add to grow list');
  await expect(notice(page, 'Leeks are on your grow list for 2027')).toBeVisible();
  const listed = page.getByRole('heading', { name: 'On your grow list for 2027', exact: true });
  await expect(listed).toBeVisible();
  await press(page, 'Undo');
  await expect(listed).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add to grow list' })).toBeVisible();

  // The plus beside a crop in the list of crops does the same, and takes it off again.
  await page.goto('./#/plan/crops');
  await findCrop(page, 'garlic');
  const plus = page.getByRole('button', { name: 'Garlic on your grow list', exact: true });
  await expect(plus).toHaveAttribute('aria-pressed', 'false');
  await plus.click();
  await expect(plus).toHaveAttribute('aria-pressed', 'true');
  await page.goto('./#/plan/list');
  await expect(rows(page, 'No bed yet')).toHaveText([/^GarlicPlant from early Feb\./]);
});

test('a crop is on the list twice, for an early and a late lot, and the draft has both', async ({
  page,
}) => {
  await goToDate(page, '2026-12-24');
  await page.goto('./#/crops/carrot');
  await expect(page.getByRole('button', { name: 'Add another lot' })).toBeHidden();
  await press(page, 'Add to grow list');
  await putAway(page, 'Carrots are on your grow list for 2027');

  // It begins well away from the first lot, and nothing is on the list until it is saved.
  await press(page, 'Add another lot');
  const another = dialog(page, 'Another lot of carrots');
  await expect(another.getByRole('radio', { name: 'A month' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(another).toBeHidden();
  const listed = page.getByRole('heading', { name: 'On your grow list for 2027', exact: true });
  await expect(listed).toHaveCount(1);

  const fits = { width: page.viewportSize()?.width, small: [] };
  await press(page, 'Add another lot');
  await another.getByRole('radio', { name: 'June' }).check();
  expect(await misfits(page), 'the form').toEqual(fits);
  await another.getByRole('button', { name: 'Save' }).click();
  await putAway(page, 'Another lot of carrots is on your grow list for 2027');
  await expect(listed).toHaveCount(2);
  expect(await misfits(page), 'the page').toEqual(fits);

  await page.goto('./#/plan/list');
  await expect(rows(page, 'No bed yet')).toHaveText([
    /^CarrotSow .*Mar/,
    /^CarrotSow outdoors in June\./,
  ]);
  await press(page, 'Draft my plan');
  await expect(page.getByText('All your 2 crops have a place.')).toBeVisible();

  // The plus in the list of crops takes both off, and says so.
  await page.goto('./#/plan/crops');
  await findCrop(page, 'Carrot');
  await page.getByRole('button', { name: 'Carrot on your grow list', exact: true }).click();
  await expect(notice(page, 'Both lots of carrots off your grow list')).toBeVisible();
});

test('a crop is planned for a month, goes into a bed, and comes out of it again', async ({
  page,
}) => {
  await goToDate(page, '2026-12-24');
  await page.goto('./#/crops/leek');
  await press(page, 'Add to grow list');
  await putAway(page, 'Leeks are on your grow list for 2027');
  await press(page, 'When and how much');
  const want = dialog(page, 'When and how much');
  await want.getByRole('radio', { name: 'A month' }).check();
  await want.getByRole('radio', { name: 'April' }).check();
  await want.getByRole('button', { name: 'Save' }).click();
  await expect(want).toBeHidden();
  await putAway(page, 'Leeks changed on your grow list');

  const wishes = rows(page, 'No bed yet');
  await page.goto('./#/plan/list');
  await expect(wishes).toHaveText([
    /^LeekSow in a seedbed in April\. 40 plants\. Half of UK growers/,
  ]);
  await wishes.click();

  // The beds that suit it best come first, and say why. Alliums stood in Bed 8 until now.
  await press(page, 'Choose a bed');
  const where = dialog(page, 'Where will the leeks go?');
  const good = where.getByRole('list', { name: 'Good places' }).getByRole('button');
  await expect(good.first()).toContainText(/^Bed \d+(Nothing in it|Free by then)/);
  await expect(good.filter({ hasText: /^Bed 8/ })).toHaveCount(0);
  await where.getByRole('button', { name: /^Bed 5/ }).click();

  // The form opens with the month.
  await expect(sheet(page).getByRole('radio', { name: 'A month' })).toBeChecked();
  await expect(sheet(page).getByRole('radio', { name: 'April' })).toBeChecked();
  await sheet(page).getByRole('button', { name: 'Plan 40 leeks' }).click();
  await expect(growing(page)).toHaveText([/^LeekSow in a seedbed 1 to 30 Apr\./]);

  // The list knows where it is, and has it back without a bed once it is taken out.
  await page.goto('./#/plan/list');
  await expect(wishes).toHaveCount(0);
  await rows(page, 'In a bed')
    .filter({ hasText: /^LeekBed 5\./ })
    .click();
  await press(page, 'Take it out of the bed');
  await expect(sheet(page).getByText('Nothing has been planted here yet.')).toBeAttached();
  await press(page, 'Show the list');
  await expect(wishes).toHaveText([/^LeekSow in a seedbed in April\./]);
});

test('what the list says about a crop counts, wherever it is planted from', async ({ page }) => {
  await goToDate(page, '2027-03-20');
  await page.goto('./#/crops/leek');
  await press(page, 'Add to grow list');
  await press(page, 'When and how much');
  const want = dialog(page, 'When and how much');
  await want.getByRole('radio', { name: 'A month' }).check();
  await want.getByRole('radio', { name: 'April' }).check();
  await want.getByRole('button', { name: 'Save' }).click();
  await expect(want).toBeHidden();

  // A search in a bed finds it on the list before it finds it in the library.
  await page.goto('./#/plot');
  await page.getByRole('button', { name: /^Bed 7\b/ }).press('Enter');
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await sheet(page).getByRole('button', { name: 'Plant', exact: true }).click();
  await search(page).fill('leek');
  await expect(rows(page, 'From your grow list')).toHaveText([/^LeekSow in a seedbed in April/]);
  await expect(found(page).first()).toHaveText(/^Leek/);
  await rows(page, 'From your grow list').click();
  await expect(sheet(page).getByRole('radio', { name: 'April' })).toBeChecked();

  // Whoever picks a variety for it still wants it in April.
  await page.goto('./#/crops/leek?variety=musselburgh');
  await dialog(page, 'Musselburgh').getByRole('button', { name: 'Choose a bed' }).click();
  const where = dialog(page, 'Where will the leeks go?');
  await expect(where.getByText('Sow in a seedbed in April.')).toBeVisible();
  await where.getByRole('button', { name: /^Bed 5/ }).click();
  await expect(sheet(page).getByRole('radio', { name: 'April' })).toBeChecked();
  await sheet(page).getByRole('button', { name: 'Plan 40 leeks' }).click();
  await expect(growing(page)).toHaveText([/^Leek ‘Musselburgh’Sow in a seedbed 1 to 30 Apr\./]);

  // And it is on the list as it was, with its variety.
  await growing(page).click();
  // With a key, because the notice about the plan can still lie over the foot of the page.
  await page.getByRole('button', { name: 'Take it out of the bed' }).press('Enter');
  await press(page, 'Show the list');
  await expect(rows(page, 'No bed yet')).toHaveText([
    /^Leek ‘Musselburgh’Sow in a seedbed in April\./,
  ]);

  // Another variety is not in that bed, nor on the list.
  await page.goto('./#/plan/crops');
  await search(page).fill('oarsman');
  await expect(
    page.getByRole('button', { name: 'Leek ‘Oarsman’ on your grow list' }),
  ).toHaveAttribute('aria-pressed', 'false');
});

test('a variety with a season of its own is planned for it', async ({ page }) => {
  await goToDate(page, '2026-12-24');
  await page.goto('./#/crops/broad-bean');
  await section(page, 'Or: sow outdoors in autumn').click();
  await expect(
    page.getByText('such as Aquadulce Claudia, The Sutton or De Monica.', { exact: false }),
  ).toBeVisible();
  await section(page, /^\d+ varieties$/).click();
  await page
    .getByRole('list', { name: 'Varieties' })
    .getByRole('button', { name: /^Aquadulce Claudia.*Best sown in November\./ })
    .click();
  await dialog(page, 'Aquadulce Claudia').getByRole('button', { name: 'Choose a bed' }).click();
  await dialog(page, 'Where will the broad beans go?')
    .getByRole('button', { name: /^Bed 7/ })
    .click();

  // It is Christmas, and beans are sown in spring. Not these.
  const way = sheet(page).getByLabel('How to start it');
  await expect(way).toHaveValue('autumn-direct-sow');
  await expect(
    sheet(page).getByText(/^\d+ broad bean plants\. Sow outdoors from .* Nov/),
  ).toBeVisible();
  await expect(sheet(page).getByText('Best sown in November. You can also sow it')).toBeVisible();

  // A way that somebody picks stays picked, whatever the variety, with a word about it.
  await way.selectOption('Sow outdoors in spring');
  await sheet(page).getByRole('button', { name: 'Dreadnought' }).click();
  await expect(way).toHaveValue('direct-sow');
  await way.selectOption('Sow outdoors in autumn');
  await expect(sheet(page).getByText('Not how Dreadnought is usually grown.')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Aquadulce Claudia' }).click();
  await expect(sheet(page).getByText(/^Not how/)).toBeHidden();
  await sheet(page)
    .getByRole('button', { name: /^Plan \d+ broad bean plants$/ })
    .click();
  await expect(growing(page)).toHaveText([/^Broad bean ‘Aquadulce Claudia’Sow outdoors .* Nov/]);
});

test('beans for next summer go in in spring, also when they are best sown in autumn', async ({
  page,
}) => {
  await goToDate(page, '2026-12-24');
  await page.goto('./#/crops/broad-bean');
  await press(page, 'Add to grow list');
  await press(page, 'When and how much');
  const want = dialog(page, 'When and how much');
  await want.getByLabel('Variety').selectOption('Aquadulce Claudia');
  await expect(want.getByText('Best sown in November. You can also sow it')).toBeVisible();
  await expect(want.getByText(/^Sow outdoors from (early|mid|late) Mar, and pick/)).toBeVisible();
  await want.getByRole('button', { name: 'Save' }).click();
  await expect(want).toBeHidden();
  await expect(
    page.getByRole('heading', { name: 'On your grow list for 2027', exact: true }),
  ).toBeVisible();

  // The bed and its form have it at the same time.
  await press(page, 'Choose a bed');
  const where = dialog(page, 'Where will the broad beans go?');
  await expect(where.getByText(/^Sow outdoors from (early|mid|late) Mar/)).toBeVisible();
  await where.getByRole('button', { name: /^Bed 7/ }).click();
  await expect(sheet(page).getByLabel('How to start it')).toHaveValue('direct-sow');
  await expect(
    sheet(page).getByText(/^\d+ broad bean plants\. Sow outdoors from .* Mar/),
  ).toBeVisible();
});

test('a bed of trees is left to them, unless its settings say otherwise', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/crops/courgette?do=plant');
  const where = dialog(page, 'Where will the courgettes go?');
  await where.getByRole('button', { name: 'Show 3 that are better left' }).click();
  const fruitBed = where.getByRole('button', { name: /^Fruit bed/ });
  await expect(where.getByRole('list', { name: 'Better not' }).getByRole('button')).toHaveCount(3);
  await expect(fruitBed).toContainText('Kept for its trees. Apple tree and Plum/gage tree take');

  // What it is for is one of its settings, which say what that does.
  await openList(page);
  await openBed(page);
  await openSection(page, 'Bed settings');
  await expect(sheet(page).getByText('It is left to the trees in it.')).toBeVisible();
  await sheet(page).getByLabel('What it is for').selectOption('Vegetables, in rotation');
  await expect(sheet(page).getByText('Any crop can be suggested for it.')).toBeVisible();
  await page.goto('./#/crops/courgette?do=plant');
  await expect(where.getByRole('list', { name: 'Could work' })).toContainText('Trees stand in it.');
  await expect(fruitBed).toBeVisible();

  // The page of a crop knows the trees that bear it.
  await page.goto('./#/crops/plum');
  await expect(rows(page, 'On your plot')).toHaveText([/in Fruit bed\.$/, /in Fruit bed\.$/]);
});

test('a crop of the user’s own works like any other', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/plan/crops');
  await search(page).fill('oca');
  await press(page, 'Add it as your own crop');
  await expect(page.getByText('What does “oca” grow like?')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Find a crop' }).fill('maincrop');
  await press(page, /^Potato, maincrop/);

  // It starts from the potato, and says what the packet says instead.
  await expect(page.getByLabel('Name')).toHaveValue('oca');
  await expect(months(page, 'Plant')).toContainText('April to May');
  await months(page, 'Plant').getByRole('button', { name: 'April' }).click();
  await page.getByLabel('Name').fill('');
  await press(page, 'Save');
  await expect(page.getByText('Give it a name.')).toBeVisible();
  await page.getByLabel('Name').fill('oca');
  await press(page, 'Save');
  await expect(heading(page, 'Oca')).toBeVisible();
  await expect(page.getByText('Oca added')).toBeVisible();
  await expect(page.getByText('Plant from early May.')).toBeVisible();

  // It is in the list, and Back does not go through the form again.
  await press(page, 'Back');
  await expect(found(page)).toHaveText([/^Oca/]);
  await search(page).fill('');
  await page.getByText('Yours', { exact: true }).click();
  await rows(page, 'Yours').filter({ hasText: /^Oca/ }).click();

  await press(page, 'Choose a bed');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Bed 5/ })
    .click();
  await sheet(page)
    .getByRole('button', { name: /^Plan \d+ oca plants$/ })
    .click();
  await expect(growing(page)).toHaveText([/^OcaPlant /]);

  // What is planted keeps its crop.
  await page.goto('./#/crops/oca');
  await press(page, 'Change or delete it');
  await expect(page.getByText('It has to stay while it is planted')).toBeVisible();
});

test('a crop of the user’s own can be changed and deleted', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/plan/crops');
  await press(page, 'Add your own crop');
  // The list that it comes from has a tomato too, and stays until this page is ready.
  await expect(page.getByText('What does it grow like?')).toBeVisible();
  await press(page, /^Tomato, outdoor/);
  await page.getByLabel('Name').fill('tomatillo');
  await press(page, 'Save');
  await expect(heading(page, 'Tomatillo')).toBeVisible();
  await putAway(page, 'Tomatillo added');

  // Months that do not add up are not saved, and the rest are kept as they are typed.
  await press(page, 'Change or delete it');
  const planting = months(page, 'Plant out');
  await expect(planting).toContainText('May');
  await planting.getByRole('button', { name: 'May' }).click();
  await planting.getByRole('button', { name: 'March' }).click();
  await press(page, 'Save');
  await expect(planting.getByRole('alert')).toHaveText(
    'It is sown from March to April, so planting out has to last as long.',
  );
  await planting.getByRole('button', { name: 'March' }).click();
  await planting.getByRole('button', { name: 'June' }).click();
  await page.getByLabel('Name').fill('Ground cherry');
  await press(page, 'Save');
  await expect(heading(page, 'Ground cherry')).toBeVisible();
  await expect(page.getByText('early Jun to late Jun')).toBeVisible();
  await putAway(page, 'Ground cherry changed');

  // Deleting it leads back to the list, and Undo brings it back.
  await press(page, 'Change or delete it');
  await press(page, /^Delete /);
  await expect(page.getByText('Ground cherry deleted')).toBeVisible();
  await expect(page).toHaveURL(/#\/plan\/crops$/);
  await expect(page.getByText('Yours', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).first().click();
  await page.getByText('Yours', { exact: true }).click();
  await expect(rows(page, 'Yours')).toHaveText([/^Ground cherry/]);
});

test('a variety of the user’s own can be changed, deleted and planted', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/crops/leek');
  await section(page, /^\d+ varieties$/).click();
  await press(page, 'Add a variety');
  const form = page.getByRole('dialog', { name: 'Add a variety' });
  await form.getByLabel('Name of the variety').fill('Grandad’s');
  await form.getByRole('button', { name: 'Save' }).click();
  const row = page
    .getByRole('list', { name: 'Varieties' })
    .getByRole('button', { name: /^Grandad/ });
  await row.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Change or delete it' }).click();
  const change = page.getByRole('dialog', { name: 'Change Grandad’s' });
  await change.getByLabel('Notes').fill('Saved from last year.');
  await change.getByRole('button', { name: 'Save' }).click();
  const variety = page.getByRole('dialog', { name: 'Grandad’s', exact: true });
  await expect(variety).toContainText('Saved from last year.');

  // It can go, and come back.
  await variety.getByRole('button', { name: 'Change or delete it' }).click();
  await change.getByRole('button', { name: 'Delete it' }).click();
  await expect(page.getByText('Grandad’s deleted')).toBeVisible();
  await expect(row).toBeHidden();
  // The latest step stands first.
  await page.getByRole('button', { name: 'Undo' }).first().click();
  await row.click();

  // Found from the list and deleted there, it leaves the page of its crop open.
  await page.goto('./#/plan/crops');
  await search(page).fill('grandad');
  await found(page).click();
  await variety.getByRole('button', { name: 'Change or delete it' }).click();
  await change.getByRole('button', { name: 'Delete it' }).click();
  await expect(page.getByText('Grandad’s deleted').first()).toBeVisible();
  await expect(change).toBeHidden();
  await expect(variety).toBeHidden();
  await expect(heading(page, 'Leek')).toBeVisible();
  // Undo brings it back with its dialog, as it was.
  await page.getByRole('button', { name: 'Undo' }).first().click();
  await expect(variety).toContainText('Saved from last year.');

  // It is planted like the others, and then it has to stay.
  await variety.getByRole('button', { name: 'Choose a bed' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Bed 5/ })
    .click();
  await sheet(page).getByRole('button', { name: 'Plan 80 leeks' }).click();
  await expect(growing(page)).toHaveText([/^Leek ‘Grandad’s’Sow /]);
  await page.goto('./#/crops/leek?variety=grandad-s&do=variety');
  await expect(change).toContainText('It has to stay while it is planted');
  await expect(change.getByRole('button', { name: 'Delete it' })).toBeHidden();
});

test('the crop screens fit a phone', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  const width = page.viewportSize()?.width;
  const fits = { width, small: [] };
  await page.goto('./#/plan/crops');
  await expect(page.getByRole('heading', { name: 'All crops' })).toBeVisible();
  expect(await misfits(page), 'the list').toEqual(fits);
  await search(page).fill('nothing like it');
  await expect(page.getByRole('heading', { name: 'Nothing matches' })).toBeVisible();
  expect(await misfits(page), 'nothing found').toEqual(fits);

  await page.goto('./#/crops/apple');
  await expect(section(page, /varieties$/)).toBeVisible();
  for (const closed of (await section(page, /./).all()).reverse()) await closed.click();
  expect(await misfits(page), 'a crop').toEqual(fits);
  await press(page, /^Fiesta/);
  // A tree goes on the plot and in no bed, so it can only be listed.
  await expect(dialog(page, 'Fiesta').getByRole('button', { name: 'Choose a bed' })).toBeHidden();
  expect(await misfits(page), 'a variety').toEqual(fits);

  await page.goto('./#/crops/lettuce-loose-leaf');
  await press(page, 'Add to grow list');
  await press(page, 'When and how much');
  await dialog(page, 'When and how much').getByRole('radio', { name: 'A month' }).check();
  expect(await misfits(page), 'when and how much').toEqual(fits);
  await page.goBack();
  await press(page, 'Choose a bed');
  const where = dialog(page, 'Where will the loose-leaf lettuce go?');
  await expect(where.getByRole('list', { name: 'Good places' })).toBeVisible();
  expect(await misfits(page), 'the beds').toEqual(fits);
  await page.goto('./#/plan/list');
  await expect(rows(page, 'No bed yet')).toHaveCount(1);
  expect(await misfits(page), 'the grow list').toEqual(fits);

  await page.goto('./#/crops/new?name=oca&like=potato-maincrop');
  await expect(page.getByLabel('Name')).toHaveValue('oca');
  expect(await misfits(page), 'the form').toEqual(fits);
  await page.goto('./#/problems/leek-rust');
  await expect(heading(page, 'Leek rust')).toBeVisible();
  expect(await misfits(page), 'a problem').toEqual(fits);
});

test('a crop says what sowing it early or late does to its harvest', async ({ page }) => {
  await goToDate(page, '2027-01-10');
  await page.goto('./#/crops/carrot');
  const words = page.getByText(/^Sown in \w+ \w+, ready about .* Sown in \w+ Jul, ready about /);
  await expect(words).toBeVisible();
  await words.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `screenshots/crop-early-or-late-${test.info().project.name}.png` });
});
