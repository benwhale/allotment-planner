import { expect, type Page, test } from '@playwright/test';
import { heading, misfits, putAway, sheet } from './helpers';

/** The app takes the date from the clock, so a test can visit any season. */
const goToDate = (page: Page, date: string) => page.clock.setFixedTime(`${date}T10:00:00`);

const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click();
const part = (page: Page, name: RegExp) => page.getByRole('radio', { name });
const open = (page: Page, name: 'In the box' | 'Sow now' | 'Replace') =>
  page.getByText(new RegExp(`^${name} \\d+$`)).click();
/** What is open of the box. The message about a packet is a dialog too, and names it as well. */
const opened = (page: Page, title: string) =>
  page.getByRole('dialog', { name: title, exact: true });
const rows = (page: Page, list: string) =>
  page.getByRole('list', { name: list, exact: true }).getByRole('listitem');

/** From the search on: what was typed leads to one crop, and the rest is filled in. */
async function find(page: Page, typed: string): Promise<void> {
  await page.getByRole('searchbox', { name: 'What does it say on the packet?' }).fill(typed);
  await page.getByRole('list', { name: 'What it may be' }).getByRole('button').first().click();
  await expect(page.getByLabel('Variety', { exact: true })).toBeVisible();
}

test('packets go in by the name of their variety, and lead to a bed', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/seeds');
  await expect(page.getByText('Your seed box is empty')).toBeVisible();
  await press(page, 'Add a packet');
  await find(page, 'musselburgh');
  await expect(page.getByLabel('Variety', { exact: true })).toHaveValue('Musselburgh');
  await press(page, 'Add it, then another');
  await expect(page.getByText('Leek ‘Musselburgh’ added to the box')).toBeVisible();

  // The year is one tap, and says at once what it means for the seed.
  await find(page, 'nantes 2');
  await expect(page.getByText('Good', { exact: true })).toBeVisible();
  await press(page, '2024');
  await expect(page.getByText('Test first', { exact: true })).toBeVisible();
  await page.getByText('Some', { exact: true }).click();
  await press(page, 'Add to the box');

  // Back in the box, both are there with their state.
  await expect(part(page, /^In the box 2$/)).toBeChecked();
  await expect(rows(page, 'In the box')).toHaveText([
    /^Carrot ‘Nantes 2’2024, some leftTest first$/,
    /^Leek ‘Musselburgh’2027, fullGood$/,
  ]);

  await open(page, 'Sow now');
  await expect(rows(page, 'Now')).toHaveText([
    /^Leek ‘Musselburgh’Sow indoors now, until [^.]+\.(Plan it)?$/,
  ]);
  await expect(rows(page, 'Later this year')).toHaveText([/^Carrot ‘Nantes 2’/]);
  await press(page, 'Plan it: Leek ‘Musselburgh’');
  await page
    .getByRole('dialog', { name: 'Where will the leeks go?' })
    .getByRole('button', { name: /^Bed 5/ })
    .click();
  await sheet(page)
    .getByRole('button', { name: /^Plan \d+ leeks$/ })
    .click();
  await page.goto('./#/plan/seeds?show=sow');
  await expect(rows(page, 'Now')).toHaveText([/In your plan: Bed 5, /]);
  await expect(page.getByRole('button', { name: /^Plan it: Leek/ })).toBeHidden();
});

test('a variety that the library does not know goes in under the crop it belongs to', async ({
  page,
}) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/seeds/new');
  const search = page.getByRole('searchbox', { name: 'What does it say on the packet?' });
  await search.fill('carrot purple haze');
  await expect(rows(page, 'What it may be')).toHaveText([/^Carrot ‘Purple Haze’/]);

  await search.fill('blue moon');
  await press(page, 'Choose its crop');
  await expect(page.getByText('Which crop is ‘Blue Moon’?')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Find its crop' }).fill('kohlrabi');
  await press(page, 'Kohlrabi');
  await expect(page.getByLabel('Variety', { exact: true })).toHaveValue('Blue Moon');

  // Back goes a step at a time.
  await page.goBack();
  await expect(page.getByText('Which crop is ‘Blue Moon’?')).toBeVisible();
  await page.goForward();
  await press(page, 'Add to the box');
  await expect(rows(page, 'In the box')).toHaveText([/^Kohlrabi ‘Blue Moon’2027, full/]);
});

test('what runs out is bought again with a tick, and the list can be copied', async ({ page }) => {
  // WebKit has no permission for it to be asked for, so the clipboard is a made-up one.
  await page.addInitScript(() => {
    const writeText = async (text: string) => {
      document.documentElement.dataset.copied = text;
    };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText } });
  });
  await goToDate(page, '2026-12-24');
  await page.goto('./#/seeds/new?crop=parsnip&variety=Gladiator');
  await expect(page.getByText('Parsnip seed rarely keeps beyond a year')).toBeVisible();
  await press(page, 'Add it, then another');
  await find(page, 'musselburgh');
  await press(page, 'Add to the box');
  await putAway(page, 'Leek ‘Musselburgh’ added to the box');

  // One packet is used up.
  await press(page, /^Leek ‘Musselburgh’/);
  const packet = opened(page, 'Leek ‘Musselburgh’');
  await packet.getByText('Empty', { exact: true }).click();
  await expect(packet.getByRole('button', { name: 'Sow from this' })).toBeHidden();
  await packet.getByRole('button', { name: 'Close' }).click();
  await expect(rows(page, 'Used up')).toHaveText([/^Leek ‘Musselburgh’2026, used up/]);

  await open(page, 'Replace');
  const list = rows(page, 'To buy');
  await expect(list.filter({ hasText: 'Leek seed' })).toHaveText([/None left\./]);
  await press(page, 'Copy list');
  const copied = await page.locator('html').getAttribute('data-copied');
  expect(copied?.split('\n')).toEqual(
    expect.arrayContaining(['Leek seed ‘Musselburgh’', 'Parsnip seed ‘Gladiator’']),
  );
  await putAway(page, 'List copied');

  // A tick buys it, the line stays where it was, and taking the tick out undoes it.
  const before = Number((await page.getByText(/^Replace \d+$/).textContent())?.slice(8));
  const tick = page.getByRole('checkbox', { name: 'Bought: Parsnip seed ‘Gladiator’' });
  await tick.check();
  await expect(page.getByText('Parsnip seed ‘Gladiator’ added to the box')).toBeVisible();
  await expect(part(page, new RegExp(`^Replace ${before - 1}$`))).toBeChecked();
  // On the iPhone it lies over the middle of the box that was ticked.
  await putAway(page, 'Parsnip seed ‘Gladiator’ added to the box');
  await tick.uncheck();
  await expect(part(page, new RegExp(`^Replace ${before}$`))).toBeChecked();
  await tick.check();
  await putAway(page, 'Parsnip seed ‘Gladiator’ added to the box');
  // From its line it leads to the packet, for the year or the supplier.
  await press(page, 'Parsnip seed ‘Gladiator’ Bought, and in the box.');
  await expect(heading(page, 'Change packet')).toBeVisible();
  await page.goBack();

  // The new packet is for next spring, which is also its last, and by then the old one is too old.
  await open(page, 'In the box');
  await expect(rows(page, 'In the box').filter({ hasText: 'Parsnip' })).toHaveText([
    /^Parsnip ‘Gladiator’2027, fullUse in 2027$/,
    /^Parsnip ‘Gladiator’2026, fullReplace$/,
  ]);
});

test('a crop is planned from a packet, which is asked about once it is sown', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/seeds/new');
  await find(page, 'musselburgh');
  await press(page, 'Add it, then another');
  await find(page, 'oarsman');
  await press(page, 'Add to the box');
  await putAway(page, 'Leek ‘Oarsman’ added to the box');
  await open(page, 'Sow now');
  await press(page, 'Plan it: Leek ‘Musselburgh’');
  await page
    .getByRole('dialog', { name: 'Where will the leeks go?' })
    .getByRole('button', { name: /^Bed 5/ })
    .click();

  // The form has the packet ticked and starts it as the box said. The planting leads back to it.
  await expect(sheet(page).getByText(/^\d+ leeks\. Sow indoors now, /)).toBeVisible();
  const packet = (name: string) => sheet(page).getByRole('switch', { name });
  await expect(packet('Musselburgh')).toBeChecked();
  await expect(packet('Oarsman')).not.toBeChecked();
  await sheet(page)
    .getByRole('button', { name: /^Plan \d+ leeks$/ })
    .click();
  await sheet(page)
    .getByRole('list', { name: 'Growing now and next' })
    .getByRole('button', { name: /^Leek/ })
    .click();
  await expect(heading(page, 'Leek ‘Musselburgh’')).toBeVisible();
  const planting = page.url();
  await press(page, /^From your seed box/);
  await expect(opened(page, 'Leek ‘Musselburgh’')).toBeVisible();
  await page.goto(planting);

  // To skip the question changes nothing, and it does not come up again for the same sowing.
  const question = page.getByRole('dialog', { name: 'How much is left?' });
  const sown = page.getByRole('checkbox', { name: /^(Sow|Sown) indoors/ });
  await sown.click();
  await expect(question).toContainText('Leek seed ‘Musselburgh’ from 2027. It was full before.');
  await question.getByRole('button', { name: 'Skip' }).click();
  await expect(question).toBeHidden();
  const seed = page.getByRole('button', { name: /^From your seed box/ });
  await expect(seed).toContainText('2027, full');
  await page.reload();
  await expect(seed).toContainText('2027, full');
  await expect(question).toBeHidden();

  // An answer is kept, and what is used up is to be bought again.
  await sown.click();
  await expect(sown).not.toBeChecked();
  await sown.click();
  await question.getByRole('button', { name: 'Empty' }).click();
  await expect(seed).toContainText('2027, used up');
  await page.goto('./#/plan/seeds?show=replace');
  await expect(page.getByText('Leek seed ‘Musselburgh’', { exact: true })).toBeVisible();
});

test('a sowing that finishes one packet asks nothing about the next', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  for (const year of ['2026', '2027']) {
    await page.goto('./#/seeds/new?crop=leek&variety=musselburgh');
    await press(page, year);
    await press(page, 'Add to the box');
    await expect(rows(page, 'In the box').filter({ hasText: year })).toBeVisible();
    await putAway(page, 'Leek ‘Musselburgh’ added to the box');
  }
  // The older one is to be used up first.
  await page.goto('./#/crops/leek?do=plant');
  await page.getByRole('button', { name: /^Bed 5/ }).click();
  await sheet(page)
    .getByRole('button', { name: /^Plan \d+ leeks$/ })
    .click();
  await sheet(page)
    .getByRole('list', { name: 'Growing now and next' })
    .getByRole('button', { name: /^Leek/ })
    .click();
  const seed = page.getByRole('button', { name: /^From your seed box/ });
  await expect(seed).toContainText('2026, full');
  await page.getByRole('checkbox', { name: /^Sow/ }).click();
  const question = page.getByRole('dialog', { name: 'How much is left?' });
  await question.getByRole('button', { name: 'Empty' }).click();
  await expect(seed).toContainText('2026, used up');
  await expect(question).toBeHidden();
  await page.goto('./#/plan/seeds');
  await expect(rows(page, 'In the box')).toHaveText([/^Leek ‘Musselburgh’2027, full/]);
  await expect(question).toBeHidden();
});

test('what is in the box is on the page of its crop, and on that of its variety', async ({
  page,
}) => {
  await goToDate(page, '2027-01-10');
  await page.goto('./#/plan/crops');
  await expect(page.getByRole('radio', { name: 'Vegetables' })).toBeVisible();
  await expect(page.getByText('You have seeds')).toHaveCount(0);

  // It goes in from the variety, and is there when that comes back.
  await page.goto('./#/crops/leek?variety=musselburgh');
  const variety = page.getByRole('dialog', { name: 'Musselburgh', exact: true });
  await variety.getByRole('button', { name: 'Add to seed box' }).click();
  await expect(page.getByLabel('Variety', { exact: true })).toHaveValue('Musselburgh');
  await press(page, 'Add to the box');
  await expect(rows(page, 'Seed')).toHaveText([/^In your seed box2027, fullGood$/]);
  await expect(variety.getByRole('button', { name: 'Add to seed box' })).toBeHidden();
  await variety.getByRole('button', { name: 'Close' }).click();
  await expect(rows(page, 'In your seed box')).toHaveText([/^Musselburgh2027, fullGood$/]);

  await page.goto('./#/plan/crops');
  const leek = page.getByRole('button', { name: /^Leek.*You have seeds.*Good/ });
  await expect(leek).toBeVisible();
  await page.getByRole('radio', { name: 'Your seeds' }).click();
  await expect(rows(page, 'In the box')).toHaveText([/^Leek ‘Musselburgh’/]);
  await page.getByRole('radio', { name: 'All crops' }).click();
  await leek.click();
  await rows(page, 'In your seed box').getByRole('button').click();
  await expect(opened(page, 'Leek ‘Musselburgh’')).toBeVisible();
});

test('seeds that were counted go down by the number, and Undo puts it back', async ({ page }) => {
  await goToDate(page, '2026-12-24');
  await page.goto('./#/seeds/new?crop=courgette&variety=Defender');
  await press(page, 'Sow-by date, count, supplier or notes');
  await page.getByLabel('How many seeds').fill('8');
  await press(page, 'Add to the box');
  await press(page, /^Courgette ‘Defender’/);
  const packet = page.getByRole('dialog', { name: 'Courgette ‘Defender’', exact: true });
  await packet.getByRole('button', { name: 'Less: How many seeds are left' }).click();
  await packet.getByRole('button', { name: 'Close' }).click();
  await expect(rows(page, 'In the box')).toHaveText([/^Courgette ‘Defender’2026, 7 seeds left/]);
  await press(page, /^Courgette ‘Defender’/);
  await packet.getByRole('button', { name: 'None left' }).click();
  await expect(rows(page, 'Used up')).toHaveText([/^Courgette ‘Defender’2026, used up$/]);
  await press(page, 'Undo');
  await expect(rows(page, 'In the box')).toHaveText([/^Courgette ‘Defender’2026, 7 seeds left/]);
});

test('a packet has photos, from the form or once it is in the box', async ({ page }) => {
  const file = 'public/icons/apple-touch-icon.png';
  const choose = async (name: string) => {
    const choosing = page.waitForEvent('filechooser');
    await press(page, name);
    await (await choosing).setFiles(file);
  };
  await goToDate(page, '2027-03-01');
  await page.goto('./#/seeds/new?crop=leek&variety=musselburgh');
  await choose('Add a photo');
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible();
  await press(page, 'Add to the box');
  await putAway(page, 'Leek ‘Musselburgh’ added to the box');

  await press(page, /^Leek ‘Musselburgh’/);
  const packet = opened(page, 'Leek ‘Musselburgh’');
  const small = packet.getByRole('button', { name: /^Open photo \d: Leek ‘Musselburgh’$/ });
  await expect(small).toHaveCount(1);
  await choose('Add another photo');
  await expect(small).toHaveCount(2);
  await small.last().click();
  const large = page.getByRole('img', { name: 'Leek ‘Musselburgh’' });
  await expect(large).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(large).toBeHidden();

  await packet.getByRole('button', { name: 'Edit' }).click();
  await press(page, 'Take photo 1 away');
  await press(page, 'Save');
  // The packet is still open behind the form.
  await expect(small).toHaveCount(1);
});

test('a line can be settled without buying anything', async ({ page }) => {
  await goToDate(page, '2027-03-01');
  await page.goto('./#/seeds/new?crop=carrot&variety=Nantes 2');
  await press(page, '2024');
  await press(page, 'Add to the box');
  await open(page, 'Replace');
  await rows(page, 'Test first').getByRole('button').click();
  const line = page.getByRole('dialog', { name: 'Carrot seed ‘Nantes 2’' });
  await expect(line).toContainText('Roll ten seeds in damp kitchen paper');
  await line.getByRole('button', { name: 'Still fine' }).click();
  await expect(rows(page, 'Test first')).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await rows(page, 'Test first').getByRole('button').click();
  await line.getByRole('button', { name: 'Not growing it' }).click();
  await expect(page.getByText('Carrot seed ‘Nantes 2’ is off the list for 2027')).toBeVisible();
  await expect(rows(page, 'Test first')).toBeHidden();
});

test('Today brings up the seed order in winter, until it is put away', async ({ page }) => {
  await goToDate(page, '2026-12-24');
  await page.goto('./#/seeds/new?crop=parsnip&variety=Gladiator');
  await press(page, 'Add to the box');
  await expect(rows(page, 'In the box')).toHaveCount(1);
  await page.getByLabel('Dismiss').click();
  await page.goto('./#/today');
  await press(page, /^No hurry.*Seed to order\./);
  await expect(page.getByRole('heading', { name: 'Before you order seed' })).toBeVisible();
  await press(page, 'See the list');
  await expect(part(page, /^Replace/)).toBeChecked();
  await page.goBack();
  await press(page, 'Not now');
  await expect(page.getByRole('heading', { name: 'Before you order seed' })).toBeHidden();
});

test('the seed box fits a phone, and every target is big enough', async ({ page }) => {
  const fits = { width: page.viewportSize()?.width, small: [] };
  await goToDate(page, '2026-12-24');
  for (const typed of ['leek', 'purple sprouting broccoli claret']) {
    await page.goto('./#/seeds/new');
    await find(page, typed);
    await press(page, 'Sow-by date, count, supplier or notes');
    await press(page, '2022');
    await page.getByLabel('How many seeds').fill('a few');
    await expect(page.getByRole('button', { name: 'Add to the box' })).toBeDisabled();
    expect(await misfits(page), 'the form').toEqual(fits);
    await page.getByLabel('How many seeds').fill('40');
    await press(page, 'Add to the box');
    await expect(heading(page, 'Plan')).toBeVisible();
    await page.getByLabel('Dismiss').click();
  }
  for (const show of ['box', 'sow', 'replace']) {
    await page.goto(`./#/plan/seeds?show=${show}`);
    await expect(page.getByRole('listitem').first()).toBeVisible();
    expect(await misfits(page), show).toEqual(fits);
    await page.getByRole('listitem').first().getByRole('button').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await misfits(page), `${show}, one opened`).toEqual(fits);
  }
});
