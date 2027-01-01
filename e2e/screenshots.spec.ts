import { expect, type Page, test } from '@playwright/test';
import { openSection, openView, showExamples, showLayer, showList } from './helpers';
import { rest, sharp, sharpPictures, snap } from './pictures';

test.use(sharpPictures);

/** Starts Edit layout with this chosen, and waits for the map to come close to it. */
const edit = async (page: Page, name: RegExp) => {
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await page.getByRole('button', { name }).press('Enter');
  await page.waitForTimeout(400);
};
const openBed = async (page: Page, name: RegExp) => {
  await page.getByRole('button', { name }).press('Enter');
  // With a key: the button still moves down a line when the sheet hears whose roots are in the bed.
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await rest(page);
};
const choose = async (page: Page, name: string | RegExp) => {
  await page.getByRole('dialog').getByRole('button', { name }).click();
  await rest(page);
};

/** Takes the notice off the picture. Its button has a role only while the notice is hovered or focused. */
const dismiss = async (page: Page) => {
  await page.getByLabel('Dismiss').click();
  await expect(page.getByLabel('Dismiss')).toHaveCount(0);
};
/** Puts a crop on the grow list from its page. */
const list = async (page: Page, crop: string) => {
  await page.goto(`./#/crops/${crop}`);
  await page.getByRole('button', { name: 'Add to grow list' }).click();
  await dismiss(page);
};

const draft = async (page: Page) => {
  for (const crop of ['leek', 'garlic', 'courgette', 'tomato-greenhouse']) await list(page, crop);
  await page.goto('./#/plan/list');
  await page.getByRole('button', { name: 'Draft my plan' }).click();
  await expect(page.getByRole('button', { name: 'Try other beds' })).toBeVisible();
  await rest(page);
};

/** Begins a sketch with three crops, of which garlic goes where onions have just been. */
const sketch = async (page: Page) => {
  for (const crop of ['leek', 'garlic', 'courgette']) await list(page, crop);
  await page.goto('./#/plot?tool=sketch');
  await page.getByRole('button', { name: 'Garlic', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Bed 8\b/ }).press('Enter');
  await expect(page.getByRole('button', { name: /^Bed 8, Garlic/ })).toBeVisible();
  await rest(page);
};

/** Opens the form for sweetcorn in a bed, with the other two of the three sisters ticked. */
const pickSisters = async (page: Page) => {
  await openBed(page, /^Bed 5\b/);
  await choose(page, 'Plant');
  await choose(page, /^Sweetcorn/);
  for (const name of ['Grow something among', 'Climbing French bean', 'Winter squash']) {
    await page.getByRole('switch', { name }).check();
  }
  await rest(page);
};
const planSisters = async (page: Page) => {
  await pickSisters(page);
  await choose(page, 'Plan 3 crops');
  await dismiss(page);
};
/** Opens the form for runner beans in a bed, and has them climb wigwams. */
const pickWigwam = async (page: Page) => {
  await openBed(page, /^Bed 5\b/);
  await choose(page, 'Plant');
  await choose(page, /^Runner bean/);
  const support = page.getByLabel('Held up by');
  await support.selectOption('Wigwam');
  await support.scrollIntoViewIfNeeded();
  await rest(page);
};
/** Plans one crop for a bed, as the form has it, and leaves the bed open. */
const planAlone = async (page: Page, crop: RegExp) => {
  await openBed(page, /^Bed 5\b/);
  await choose(page, 'Plant');
  await choose(page, crop);
  await choose(page, /^Plan \d+ /);
  // The form goes a moment later, and has buttons with "plant" in their names too.
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Plan \d+ / })).toBeHidden();
  await dismiss(page);
};

/** Seed of every age: good, on its last good year, one to test, one to replace and one used up. */
const showSeeds = (part: 'box' | 'sow' | 'replace') => async (page: Page) => {
  const year = new Date().getFullYear();
  for (const [crop, variety, age, left] of [
    ['leek', 'Musselburgh', 0, 'Most'],
    ['beetroot', 'Boltardy', 2, 'Full'],
    ['carrot', 'Nantes 2', 3, 'Some'],
    ['parsnip', 'Gladiator', 2, 'Most'],
    ['purple-sprouting-broccoli', 'Claret', 1, 'Some'],
  ] as const) {
    await page.goto(`./#/seeds/new?crop=${crop}&variety=${variety}`);
    await page.getByRole('button', { name: `${year - age}`, exact: true }).click();
    await page.getByText(left, { exact: true }).click();
    await page.getByRole('button', { name: 'Add to the box' }).click();
    await page.getByLabel('Dismiss').click();
  }
  await page.goto(`./#/plan/seeds?show=${part}`);
  await expect(page.getByRole('listitem').first()).toBeVisible();
};

interface Picture {
  name: string;
  path: string;
  list?: boolean;
  sheet?: boolean;
  select?: RegExp;
  fullPage?: boolean;
  /** Whatever else it takes to get there. */
  steps?: (page: Page) => Promise<void>;
}

// Pictures of key screens for reviewers. They go to screenshots/.
const screens: Picture[] = [
  { name: 'today', path: './#/today' },
  { name: 'plot', path: './#/plot' },
  { name: 'plot-list', path: './#/plot', list: true },
  { name: 'sheet', path: './#/plot', sheet: true },
  // What is chosen must show on every ground: a tree over soil and grass, a hedge at the plot's edge.
  { name: 'plot-tree', path: './#/plot', select: /^Apple tree\b/ },
  { name: 'plot-hedge', path: './#/plot', select: /^East hedge\b/ },
  { name: 'view', path: './#/plot', steps: openView },
  {
    // A layer with its key above the map, and the choices with a layer among them.
    name: 'view-layer',
    path: './#/dev/gallery',
    steps: async (page) => {
      await showExamples(page);
      await page.goto('./#/plot');
      await showLayer(page, 'Example');
    },
  },
  {
    // Close enough for each plant to be drawn as itself.
    name: 'plot-near',
    path: './#/plot',
    steps: async (page) => {
      const box = await page.getByRole('button', { name: /^Bed 6\b/ }).boundingBox();
      if (box) await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
      await rest(page);
    },
  },
  {
    // The title bar and the buttons that a mode such as "Edit layout" has, under a sheet.
    name: 'mode',
    path: './#/dev/gallery',
    steps: async (page) => {
      for (const name of ['Mode', 'Add']) await page.getByRole('button', { name }).last().click();
      await rest(page);
    },
  },
  { name: 'edit', path: './#/plot', steps: (page) => edit(page, /^Bed 5\b/) },
  { name: 'edit-tree', path: './#/plot', steps: (page) => edit(page, /^Apple tree\b/) },
  {
    name: 'edit-numbers',
    path: './#/plot',
    steps: async (page) => {
      await edit(page, /^Bed 5\b/);
      await page.getByRole('button', { name: 'Show more' }).press('Enter');
      await rest(page);
    },
  },
  {
    name: 'edit-shape',
    path: './#/plot',
    steps: async (page) => {
      await edit(page, /^Bed 5\b/);
      await openSection(page, 'Shape');
      await page.getByRole('radio', { name: 'L-shape' }).check();
      await page.getByRole('textbox', { name: /^Side C/ }).focus();
      await rest(page);
    },
  },
  {
    name: 'edit-plot',
    path: './#/plot',
    steps: async (page) => {
      await page.getByRole('button', { name: 'Edit layout' }).click();
      await page.getByRole('button', { name: 'The plot' }).click();
      await rest(page);
    },
  },
  {
    // In the hand: the guides, and the label beside the finger.
    name: 'edit-drag',
    path: './#/plot',
    steps: async (page) => {
      await edit(page, /^Bed 5\b/);
      const box = await page.getByRole('button', { name: /^Bed 5\b/ }).boundingBox();
      if (!box) return;
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 9, y + 9);
      await page.mouse.move(x + 30, y + 24, { steps: 6 });
    },
  },
  {
    name: 'plant',
    path: './#/plot',
    steps: async (page) => {
      await openBed(page, /^Bed 5\b/);
      await choose(page, 'Plant');
    },
  },
  {
    name: 'plant-leek',
    path: './#/plot',
    steps: async (page) => {
      await openBed(page, /^Bed 5\b/);
      await choose(page, 'Plant');
      await choose(page, /^Leek/);
      await choose(page, 'Musselburgh');
    },
  },
  {
    name: 'plant-month',
    path: './#/plot',
    steps: async (page) => {
      await openBed(page, /^Bed 5\b/);
      await choose(page, 'Plant');
      await choose(page, /^Leek/);
      await page.getByRole('radio', { name: 'A month' }).check();
    },
  },
  // What holds a crop up: on the form, and on the page of what has been planned with it.
  { name: 'plant-support', path: './#/plot', steps: pickWigwam },
  {
    name: 'planting-support',
    path: './#/plot',
    fullPage: true,
    steps: async (page) => {
      await pickWigwam(page);
      await choose(page, /^Plan \d/);
      await dismiss(page);
      await choose(page, /^Runner bean/);
    },
  },
  {
    // Only planned so far, so it can still be changed, moved, taken out of its bed or dropped.
    name: 'planting-plan',
    path: './#/plot',
    fullPage: true,
    steps: async (page) => {
      await openBed(page, /^Bed 5\b/);
      await choose(page, 'Plant');
      await choose(page, /^Leek/);
      await choose(page, /^Plan \d/);
      await dismiss(page);
      await choose(page, /^Leek/);
    },
  },
  {
    name: 'planting',
    path: './#/plot',
    fullPage: true,
    steps: async (page) => {
      await openBed(page, /^Bed 8\b/);
      await choose(page, /^Leek/);
    },
  },
  {
    // It was there before the app was used, and it is picked every year.
    name: 'planting-perennial',
    path: './#/plot',
    fullPage: true,
    steps: async (page) => {
      await openBed(page, /^Rhubarb bed\b/);
      await choose(page, /^Rhubarb/);
    },
  },
  // Crops that share the same ground: in the form, on the page of the main crop, and in the sketch.
  { name: 'together', path: './#/plot', steps: pickSisters },
  // A main crop that comes last, and what a bed with one is worth to a crop that does well among it.
  {
    name: 'together-around',
    path: './#/plot',
    steps: async (page) => {
      await planAlone(page, /^Winter squash/);
      await choose(page, 'Plant');
      await choose(page, /^Sweetcorn/);
    },
  },
  {
    name: 'together-beds',
    path: './#/plot',
    steps: async (page) => {
      await planAlone(page, /^Sweetcorn/);
      await page.goto('./#/crops/climbing-french-bean?do=plant');
      // Behind the beds that have nothing in them.
      await page.getByText('Among the sweetcorn.').scrollIntoViewIfNeeded();
      await rest(page);
    },
  },
  {
    name: 'together-planting',
    path: './#/plot',
    fullPage: true,
    steps: async (page) => {
      await planSisters(page);
      await choose(page, /^Sweetcorn/);
    },
  },
  {
    name: 'together-sketch',
    path: './#/plot',
    steps: async (page) => {
      await planSisters(page);
      await page.goto('./#/plot?tool=sketch');
      await page.getByRole('button', { name: /^Bed 5\b/ }).press('Enter');
      await rest(page);
    },
  },
  { name: 'plan', path: './#/plan', fullPage: true },
  {
    name: 'plan-drafted',
    path: './#/plan/list',
    steps: async (page) => {
      await draft(page);
      await page.goto('./#/plan');
      await expect(page.getByRole('button', { name: 'Open my draft' })).toBeVisible();
    },
    fullPage: true,
  },
  { name: 'calendar', path: './#/plan/calendar?month=3&show=all', fullPage: true },
  { name: 'rotation-plan', path: './#/plan/rotation', fullPage: true },
  { name: 'rotation-all-beds', path: './#/plan/before', fullPage: true },
  {
    name: 'rotation-ask',
    path: './#/plan/before',
    steps: async (page) => {
      await page.getByRole('button', { name: 'Fill in the blanks' }).click();
      await rest(page);
    },
  },
  {
    name: 'gaps',
    path: './#/plan/gaps',
    steps: (page) => page.getByRole('list', { name: 'For Bed 5' }).waitFor(),
  },
  { name: 'crops', path: './#/plan/crops' },
  { name: 'crop', path: './#/crops/leek', fullPage: true },
  { name: 'crop-perennial', path: './#/crops/apple', fullPage: true },
  {
    name: 'crop-variety',
    path: './#/crops/leek',
    steps: async (page) => {
      await page.getByRole('button', { name: /^\d+ varieties$/ }).click();
      await page.getByRole('button', { name: /^Oarsman/ }).click();
      await rest(page);
    },
  },
  {
    name: 'crop-beds',
    path: './#/crops/leek',
    steps: async (page) => {
      await page.getByRole('button', { name: 'Choose a bed' }).click();
      await rest(page);
    },
  },
  {
    name: 'crop-listed',
    path: './#/crops/leek',
    steps: (page) => list(page, 'leek'),
  },
  {
    name: 'crop-want',
    path: './#/crops/leek',
    steps: async (page) => {
      await list(page, 'leek');
      await page.getByRole('button', { name: 'When and how much' }).click();
      await page.getByRole('radio', { name: 'A month' }).check();
    },
  },
  {
    name: 'grow-list',
    path: './#/plan/list',
    steps: async (page) => {
      for (const crop of ['leek', 'garlic', 'courgette']) await list(page, crop);
      await page.goto('./#/plan/list');
      await expect(page.getByRole('list', { name: 'No bed yet' })).toBeVisible();
    },
  },
  {
    name: 'choose',
    path: './#/plan/choose?season=2027',
    steps: async (page) => {
      for (const crop of ['Leek', 'Beetroot', 'Courgette']) {
        await page.getByRole('button', { name: crop, exact: true }).click();
        await expect(page.getByRole('group', { name: crop, exact: true })).toBeVisible();
      }
    },
    fullPage: true,
  },
  { name: 'draft', path: './#/plan/list', steps: draft, fullPage: true },
  {
    name: 'draft-crop',
    path: './#/plan/list',
    steps: async (page) => {
      await draft(page);
      await page.getByRole('button', { name: /Leek, only in the draft/ }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /^Leek .* of the bed/ })
        .click();
      await rest(page);
    },
  },
  { name: 'sketch', path: './#/plan/list', steps: sketch },
  {
    // With a crop in hand every bed says how well it suits.
    name: 'sketch-hand',
    path: './#/plan/list',
    steps: async (page) => {
      await sketch(page);
      await page.getByRole('button', { name: 'Leek', exact: true }).press('Enter');
      await rest(page);
    },
  },
  {
    name: 'sketch-plan',
    path: './#/plan/list',
    steps: async (page) => {
      await sketch(page);
      await page.getByRole('button', { name: /^Bed 8\b/ }).press('Enter');
      await rest(page);
    },
  },
  { name: 'crop-own', path: './#/crops/new?name=Oca&like=potato-maincrop', fullPage: true },
  { name: 'seeds-box', path: './#/plan/seeds', steps: showSeeds('box') },
  { name: 'seeds-sow', path: './#/plan/seeds', steps: showSeeds('sow') },
  { name: 'seeds-replace', path: './#/plan/seeds', steps: showSeeds('replace') },
  { name: 'seeds-new', path: './#/seeds/new?crop=onion' },
  { name: 'problem', path: './#/problems/clubroot', fullPage: true },
  { name: 'journal', path: './#/journal' },
  { name: 'log', path: './#/log' },
  {
    name: 'log-several-where',
    path: './#/log/condition',
    steps: async (page) => {
      for (const name of ['Tick Bed 2', 'Tick Bed 3', 'Tick Bed 4']) {
        await page.getByRole('checkbox', { name }).check();
      }
    },
  },
  {
    name: 'log-several-what',
    path: './#/log/condition',
    steps: async (page) => {
      await page.getByRole('checkbox', { name: 'Tick Bed 2' }).check();
      await page.getByRole('checkbox', { name: 'Tick Bed 3' }).check();
      await page.getByRole('button', { name: 'Go on with 2 beds' }).click();
      await page.getByRole('button', { name: 'Fed', exact: true }).click();
      await page.getByRole('button', { name: 'Tomato feed' }).click();
    },
  },
  {
    name: 'log-sowing',
    path: './#/log/plant',
    steps: async (page) => {
      await page.getByRole('button', { name: /^Bed 5\b/ }).click();
      await page.getByRole('button', { name: /^Carrot/ }).click();
      await expect(page.getByRole('button', { name: /^Log \d+ carrots/ })).toBeVisible();
    },
  },
  { name: 'settings', path: './#/settings', fullPage: true },
];

const themes = ['light', 'dark', 'sun'];

for (const { name, path, list, sheet, select, fullPage, steps } of screens) {
  test(`screenshots of ${name}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (list) await showList(page);
    if (select) {
      await page.getByRole('button', { name: select }).press('Enter');
      await rest(page);
    }
    if (sheet) await openBed(page, /^Bed 5\b/);
    await steps?.(page);
    await page.evaluate(() => document.fonts.ready);
    for (const theme of themes) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      }, theme);
      await snap(page, {
        path: `screenshots/${name}-${theme}-${info.project.name}.png`,
        fullPage,
      });
    }
  });
}

test.describe('pictures that are looked at here too', () => {
  test.use(sharp);

  // docs/04, P1: the same elements as in the concept, in each theme, and every bed's state without colour.
  test('screenshots of the plot beside the design concept', async ({ page, context }, info) => {
    const phone = { width: 390, height: 844 };
    await page.setViewportSize(phone);
    await page.goto('./#/dev/gallery');
    await showExamples(page); // gives each bed one of the two marks for water
    await page.goto('./#/plot');
    await expect(page.getByRole('button', { name: /^Bed 5\b/ })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const concept = await context.newPage();
    await concept.setViewportSize(phone);
    await concept.goto('./design/concept.html');

    const pictures: Buffer[] = [];
    for (const [theme, label] of Object.entries({
      light: 'Light',
      dark: 'Dark',
      sun: 'Bright sun',
    })) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      }, theme);
      await concept.getByRole('button', { name: label, exact: true }).click();
      pictures.push(await page.screenshot(), await concept.screenshot());
    }
    await page.setViewportSize({
      width: pictures.length * (phone.width + 8),
      height: phone.height,
    });
    await page.setContent(
      `<body style="margin:0;display:flex;gap:8px;background:#777">${pictures
        .map((png) => `<img width="390" src="data:image/png;base64,${png.toString('base64')}">`)
        .join('')}</body>`,
    );
    // Loaded is not yet decoded. Once, on a busy machine that skips the next line, all came out blank.
    await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
    const path = `screenshots/plot-beside-concept`;
    await snap(page, { path: `${path}-${info.project.name}.png` });
    // On each picture by itself: WebKit draws nothing at all for a filter on so wide a page.
    await page.addStyleTag({ content: 'img { filter: grayscale(1) }' });
    const grey = await page.screenshot({ path: `${path}-grey-${info.project.name}.png` });
    expect(grey.length).toBeGreaterThan(300_000); // an empty one is under 100 kB
  });

  test('screenshots of the gallery', async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./#/dev/gallery');
    await page.evaluate(() => document.fonts.ready);
    for (const label of ['Light', 'Dark', 'Bright sun']) {
      const name = label.toLowerCase().replace(' ', '-');
      await snap(page.getByRole('region', { name: label, exact: true }), {
        path: `screenshots/gallery-${name}-${info.project.name}.png`,
      });
    }
    // The same with the colour taken out: a stamp, a block and what is chosen must still be told apart.
    for (const label of ['Light', 'Dark', 'Bright sun']) {
      const name = label.toLowerCase().replace(' ', '-');
      const region = page.getByRole('region', { name: label, exact: true });
      // On its parts, because WebKit draws nothing for a filter on something so long.
      await region.evaluate((el) => {
        for (const part of el.querySelectorAll<HTMLElement>(':scope > *')) {
          part.style.filter = 'grayscale(1)';
        }
      });
      const grey = await region.screenshot({
        path: `screenshots/gallery-${name}-grey-${info.project.name}.png`,
      });
      expect(grey.length).toBeGreaterThan(300_000); // an empty one is under 100 kB
    }
  });
});
