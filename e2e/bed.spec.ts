import { expect, type Locator, type Page, test } from '@playwright/test';
import { openSection, sheet, sheetAtRest, showList } from './helpers';
import { setPlace, summerWeather } from './weather';

test.use({ serviceWorkers: 'block' }); // for the made-up weather

/** A wet spring, then ten days without a drop: every bed with something in it is thirsty. */
const spring = { [-52]: 12, [-45]: 15, [-38]: 9, [-31]: 16, [-24]: 11, [-17]: 14, [-11]: 6 };

async function dryPlot(
  page: Page,
  lately: Record<number, number> = {},
  chance: Record<number, number> = {},
) {
  await summerWeather(page, { rain: { ...spring, ...lately }, chance });
  await setPlace(page);
  await page.goto('./#/plot');
  await page.reload(); // without the message that the place was saved
}

/** A bed or tree on the map, whatever it says about itself after its name. */
const onMap = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}\\b`) });

/** The map says when a bed needs water, and nothing of the kind when it has enough. */
const needsNoWater = (bed: Locator) => expect(bed).not.toHaveAccessibleName(/water/);

async function open(page: Page, name: string) {
  await onMap(page, name).press('Enter');
  await expect(sheet(page).getByRole('heading', { name, exact: true })).toBeVisible();
}

async function longPress(page: Page, name: string) {
  const box = await onMap(page, name).boundingBox();
  if (!box) throw new Error(`${name} is not on the map`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.mouse.up();
}

const block = (page: Page, name: string) =>
  sheet(page).getByRole('button', { name, exact: true }).first();
const toast = (page: Page, words: string | RegExp) =>
  page.getByRole('region', { name: 'Notifications' }).getByText(words);

test('a bed is watered in one tap, and the toast changes how much or takes it back', async ({
  page,
}) => {
  await dryPlot(page);
  await expect(onMap(page, 'Bed 1')).toHaveAccessibleName(/water today/);
  await open(page, 'Bed 1');
  await expect(sheet(page).getByText('Water today')).toBeVisible();

  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await block(page, 'Watered').click();
  await expect(toast(page, 'Watered Bed 1')).toBeVisible();
  await expect(toast(page, /^A good soak, about \d+ litres/)).toBeVisible();
  await needsNoWater(onMap(page, 'Bed 1'));

  await page.getByRole('button', { name: 'Change amount' }).click();
  await sheet(page).getByRole('radio', { name: '1', exact: true }).click();
  await expect(sheet(page).getByRole('status')).toHaveText('1 can, 10 litres');
  await expect(onMap(page, 'Bed 1')).toHaveAccessibleName(/water today/);
  await sheet(page).getByRole('radio', { name: 'Good soak' }).click();
  await expect(sheet(page).getByRole('status')).toHaveText(/^A good soak/);
  await needsNoWater(onMap(page, 'Bed 1'));
  await block(page, 'Done').click();

  // The same from the menu of another bed, and taken back.
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(sheet(page)).toBeHidden();
  await longPress(page, 'Bed 8');
  await page.getByRole('menuitem', { name: 'Watered' }).click();
  await needsNoWater(onMap(page, 'Bed 8'));
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(onMap(page, 'Bed 8')).toHaveAccessibleName(/water today/);
});

test('the list and the sheet say how wet a bed is, and ask for water where the map does', async ({
  page,
}) => {
  await dryPlot(page, { [-5]: 10, [-3]: 8, 1: 9 }, { 1: 50 });
  // On a slow start the map is there before the water has been worked out.
  await expect(onMap(page, 'Bed 1')).toHaveAccessibleName(/water today/);
  const map = await page.locator('.map-target[data-target=bed]').evaluateAll((beds) =>
    beds.map((bed) => {
      const [name = '', ...words] = bed.getAttribute('aria-label')?.split(', ') ?? [];
      return [name, words.find((word) => word.startsWith('water')) ?? null] as const;
    }),
  );
  await showList(page);
  const said = new Map<string, string>();
  for (const [name, asks] of map) {
    const row = page
      .getByRole('list', { name: 'Beds' })
      .getByRole('button', { name: new RegExp(`^${name}\\b`) });
    const [state = 'nothing'] =
      (await row.innerText()).match(/Water (soon|today)|Wet|Fine|Dry/) ?? [];
    expect(state.startsWith('Water') ? state.toLowerCase() : null, name).toBe(asks);
    said.set(name, state);
  }
  // Rain that may come tomorrow is worth waiting for, except for what is young.
  const waiting = page.getByRole('button', { name: /can wait for rain/ });
  await expect(waiting).not.toHaveCount(0);
  await expect(waiting.getByText('Dry', { exact: true })).toHaveCount(await waiting.count());
  expect([...said.values()]).not.toContain('nothing');
  await waiting.first().click();
  await expect(sheet(page).getByText('Dry can wait for rain')).toBeVisible();
  await openSection(page, 'Water');
  await expect(sheet(page).getByText(/^About \d+ mm of rain is possible tomorrow/)).toBeVisible();
  await expect(sheet(page).getByText(/^Water (soon|today)/)).toHaveCount(0);
});

test('what is logged moves the bed at once with no signal', async ({ page, context }) => {
  await dryPlot(page);
  await expect(onMap(page, 'Bed 1')).toHaveAccessibleName(/water today/);
  await context.setOffline(true);
  await open(page, 'Bed 1');
  await openSection(page, 'Water');
  const feel = (name: string) => sheet(page).getByRole('radio', { name });

  await feel('Moist').click();
  await needsNoWater(onMap(page, 'Bed 1'));
  await feel('Dry').click();
  await expect(onMap(page, 'Bed 1')).toHaveAccessibleName(/water today/);
  await block(page, 'Watered').click();
  await needsNoWater(onMap(page, 'Bed 1'));
  // It was dry before the water, which says nothing about how it is now.
  await expect(feel('Dry')).not.toBeChecked();

  await block(page, 'Log').click();
  await block(page, 'Fed or mulched').click();
  await sheet(page).getByRole('button', { name: 'Covered' }).click();
  await sheet(page).getByRole('button', { name: 'Fleece' }).click();
  await expect(onMap(page, 'Bed 1')).toHaveAccessibleName(/covered/);
});

test('a soil check in the evening overrules rain that missed the plot', async ({ page }) => {
  await dryPlot(page, { 0: 12 });
  await open(page, 'Bed 1');
  await openSection(page, 'Water');
  const dry = sheet(page).getByRole('radio', { name: 'Dry' });
  await dry.click();
  await expect(onMap(page, 'Bed 1')).toHaveAccessibleName(/water today/);

  await page.clock.fastForward('10:00:00');
  await needsNoWater(onMap(page, 'Bed 1'));
  // It has rained since the last look, or so they say.
  await expect(dry).not.toBeChecked();
  await dry.click();
  await expect(onMap(page, 'Bed 1')).toHaveAccessibleName(/water today/);
});

test('the reason names the rain, what was used and the tree, and a gauge counts for more', async ({
  page,
}) => {
  await dryPlot(page, { [-4]: 4 });
  await open(page, 'Bed 1');
  await openSection(page, 'Water');
  await expect(
    sheet(page).getByText(/^\d+ mm of rain in the last \d+ days, against about \d+ mm used/),
  ).toContainText(/Apple tree takes about \d+% of the water/);

  await sheet(page).getByRole('button', { name: 'Show each day' }).click();
  await expect(
    sheet(page).getByRole('list', { name: 'Day by day' }).getByRole('listitem'),
  ).toHaveCount(14);

  await sheet(page).getByRole('button', { name: 'Add a rain gauge reading' }).click();
  const gauge = page.getByRole('dialog', { name: 'Rain gauge', exact: true });
  await gauge.getByRole('textbox', { name: 'Rain in it' }).fill('30');
  await gauge.getByRole('button', { name: 'Save the reading' }).click();
  await expect(gauge).toBeHidden();
  await needsNoWater(onMap(page, 'Bed 1'));
  // It rained on the bed next door as well.
  await needsNoWater(onMap(page, 'Bed 8'));

  // Put right, it takes the place of what was there and does not come on top.
  await sheet(page).getByRole('button', { name: 'Change today’s rain gauge reading' }).click();
  await expect(gauge.getByRole('textbox', { name: 'Rain in it' })).toHaveValue('30');
  await gauge.getByRole('textbox', { name: 'Rain in it' }).fill('0');
  await gauge.getByRole('button', { name: 'Save the reading' }).click();
  await expect(gauge).toBeHidden();
  await expect(onMap(page, 'Bed 1')).toHaveAccessibleName(/water today/);
});

test('what was done to a bed is one tap, a label and a line that can be changed', async ({
  page,
}) => {
  await dryPlot(page);
  await open(page, 'Bed 3');
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await block(page, 'Log').click();
  await block(page, 'Fed or mulched').click();
  await block(page, 'Manured').click();
  await expect(block(page, 'Manured')).toHaveAttribute('aria-pressed', 'true');

  // Lime drives the goodness out of manure, and the app says so before it is on.
  await expect(sheet(page).getByRole('list', { name: 'Good to know' })).toContainText(/lime/i);

  await block(page, 'Manured').click();
  await sheet(page).getByRole('radio', { name: 'Horse' }).click();
  await sheet(page).getByRole('textbox', { name: 'How much?' }).fill('3 barrows');
  await sheet(page).getByRole('radio', { name: 'Yesterday' }).click();
  await expect(sheet(page).getByRole('status')).toHaveText('Manured yesterday');
  await block(page, 'Back to the list').click();
  await block(page, 'Done').click();
  await expect(
    sheet(page)
      .getByText(/^Manured Jun .26$/)
      .first(),
  ).toBeVisible();

  await openSection(page, 'Condition');
  const line = sheet(page).getByRole('button', { name: /^Manured yesterday/ });
  await expect(line).toContainText('Horse manure, 3 barrows');
  await line.click();
  await page
    .getByRole('dialog', { name: 'Manured yesterday' })
    .getByRole('button', { name: 'Remove this' })
    .click();
  await expect(line).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(line).toBeVisible();
});

test('past crops tell the rotation what to leave out, and a bed can be renamed', async ({
  page,
}) => {
  await dryPlot(page);
  await open(page, 'Bed 1');
  await openSection(page, 'Rotation');
  await block(page, 'Add what grew here before').click();
  const before = page.getByRole('dialog', { name: 'What grew in Bed 1?' });
  await before.getByRole('radio', { name: '2025' }).click();
  await before.getByRole('button', { name: 'Show all other crops' }).click();
  await before.getByRole('button', { name: 'Potato, first early' }).click();
  await before.getByRole('searchbox', { name: 'Find a crop' }).fill('garl');
  const garlic = before.getByRole('button', { name: 'Garlic' });
  await garlic.click();
  await expect(garlic).toHaveAttribute('aria-pressed', 'true');
  await garlic.click();
  await expect(garlic).toHaveAttribute('aria-pressed', 'false');
  await before.getByRole('button', { name: 'Close' }).click();
  await expect(
    sheet(page).getByText(/^If you have the choice, grow these in another bed for now:/),
  ).toHaveText(
    'If you have the choice, grow these in another bed for now: the potato family until 2028.',
  );
  // The carrots that grow there now can have company, so theirs is said apart.
  await expect(
    sheet(page).getByText(/^This bed has the carrot family in \d{4}\. .* until 2029\.$/),
  ).toBeVisible();
  await expect(sheet(page).getByText(/^Nothing is written down before 2025,/)).toBeVisible();
  await expect(sheet(page).getByRole('list', { name: 'What grew here' })).toContainText(
    'Potato family first early potatoes',
  );
  await openSection(page, 'Growing now and next');
  await block(page, 'Show 1 crop that came before').click();
  await expect(sheet(page).getByText('Grew here in 2025.')).toBeVisible();

  await openSection(page, 'Bed settings');
  const name = sheet(page).getByRole('textbox', { name: 'Name' });
  await name.fill('Parsnips');
  await name.press('Enter');
  await expect(sheet(page).getByRole('heading', { name: 'Parsnips' })).toBeVisible();
  await expect(onMap(page, 'Parsnips')).toBeVisible();
  // The phone's Back takes the field away while the cursor is in it.
  await name.fill('Roots');
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(onMap(page, 'Roots')).toBeVisible();
});

test('soil and cover change how long the water lasts', async ({ page }) => {
  await dryPlot(page, { [-3]: 11 });
  const leeks = onMap(page, 'Bed 8');
  await expect(leeks).toHaveAccessibleName(/water soon/);
  await open(page, 'Bed 8');
  await openSection(page, 'Bed settings');
  const setting = (name: string) => sheet(page).getByRole('combobox', { name, exact: true });
  await setting('Soil').selectOption('Sand');
  await expect(leeks).toHaveAccessibleName(/water today/);
  await setting('Soil').selectOption('Loam');
  await expect(leeks).toHaveAccessibleName(/water soon/);
  await setting('Cover').selectOption('Polytunnel');
  await expect(leeks).toHaveAccessibleName(/, covered/);
  await needsNoWater(leeks);
  await openSection(page, 'Condition');
  await expect(sheet(page).getByRole('list', { name: 'What was done' })).toContainText(
    'Covered today',
  );
});

test('a wider tree takes more from the beds around it', async ({ page }) => {
  await dryPlot(page);
  await open(page, 'Apple tree');
  await expect(sheet(page).getByText(/^Drinks from Fruit bed/)).toBeVisible();
  await openSection(page, 'Size and roots');
  const share = async () => {
    const row = sheet(page).getByRole('button', { name: /^Bed 2 about/ });
    return Number(/about (\d+)%/.exec((await row.textContent()) ?? '')?.[1]);
  };
  const usual = await share();
  await sheet(page).getByRole('button', { name: 'More: Width of the leaves' }).click();
  await sheet(page).getByRole('button', { name: 'More: Width of the leaves' }).click();
  await expect.poll(share).toBeGreaterThan(usual);
  await expect(sheet(page).getByText('5 m wide, 3.5 m tall')).toBeVisible();

  await sheet(page)
    .getByRole('button', { name: /^Bed 2 about/ })
    .click();
  await expect(sheet(page).getByRole('heading', { name: 'Bed 2', exact: true })).toBeVisible();
});

test('a plot without a place says what it needs, and still keeps the log', async ({ page }) => {
  await page.goto('./#/plot');
  await open(page, 'Bed 1');
  await openSection(page, 'Water');
  await expect(sheet(page).getByText(/^Once the app knows where your plot is/)).toBeVisible();
  await block(page, 'Watered').click();
  await expect(sheet(page).getByRole('list', { name: 'Waterings' })).toContainText('Watered today');
  await block(page, 'Say where it is').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});

test('a tap on a bed shows its three buttons, and nothing has to be pulled up', async ({
  page,
}) => {
  await page.goto('./#/plot');
  await onMap(page, 'Bed 1').press('Enter');
  await sheetAtRest(page);
  for (const name of ['Watered', 'Log', 'Plant']) {
    await expect(block(page, name)).toBeInViewport({ ratio: 1 });
  }
  // Nothing else is there but the head of the sheet and what the bed is like.
  await expect(sheet(page).locator('[data-action]:visible')).toHaveCount(4);
});

test('from the lowest height an action comes up, and Back brings the map and the focus back', async ({
  page,
}) => {
  await page.goto('./#/plot');
  await onMap(page, 'Bed 1').press('Enter');
  await sheetAtRest(page);
  const top = async () => (await sheet(page).boundingBox())?.y ?? 0;
  const low = await top();
  const log = block(page, 'Log');
  await log.press('Enter');
  await sheetAtRest(page);
  expect(await top()).toBeLessThan(low);
  await expect(log).toBeFocused();
  // One thing in it leads to choices of its own.
  await block(page, 'Fed or mulched').press('Enter');
  await expect(block(page, 'Manured')).toBeVisible();
  await page.goBack();
  await expect(block(page, 'Plant')).toBeVisible();
  await sheetAtRest(page);
  await expect.poll(top).toBe(low);
  await expect(log).toBeFocused();
});

test('all the question marks on the map go at once, and come back with Undo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/plot');
  const words = page.getByText(/^\d+ to check$/);
  await expect(words).toBeVisible();
  await page.getByRole('button', { name: 'They’re all right' }).click();
  await expect(words).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(words).toBeVisible();

  // A low phone needs the height for the plot, and there the sheet of any of them has the button.
  await page.setViewportSize({ width: 360, height: 640 });
  await expect(words).toBeHidden();
  await open(page, 'Fruit bed');
  await block(page, 'Show more').click();
  await expect(
    sheet(page)
      .getByText(/^Check this/)
      .first(),
  ).toBeVisible();
  await sheet(page)
    .getByRole('button', { name: /^All \d+ are right$/ })
    .click();
  await expect(words).toHaveCount(0);
  await expect(sheet(page).getByRole('button', { name: 'It’s right' })).toHaveCount(0);
});
