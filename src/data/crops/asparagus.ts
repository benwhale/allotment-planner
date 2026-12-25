import type { Crop } from '../../domain/types';

export default {
  id: 'asparagus',
  name: 'Asparagus',
  aliases: ['asparagus crowns', 'asparagus spears', 'sparrow grass'],
  binomial: 'Asparagus officinalis',
  family: 'other',
  rotationGroup: 'perennial',
  category: 'veg',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'asparagus',
  colour: '#6E8F4E',
  methods: [
    {
      id: 'crowns',
      label: 'Plant crowns',
      anchor: 'fixed',
      sowDates: ['03-01', '04-25'],
      depthCm: 10,
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [730, 780],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 50,
    pickEveryDays: 3,
    keepsDays: 2,
    readyWhen:
      'Spears are no more than 18 cm tall with tight tips. Cut them about 2.5 cm below the soil with a sharp knife.',
  },
  spacing: {
    inRowCm: 40,
    betweenRowCm: 45,
  },
  height: {
    cm: 150,
    needsSupport: true,
  },
  supports: ['stakes-and-string'],
  spreadCm: 45,
  water: {
    need: 'low',
    kc: [0.5, 0.95, 0.3],
    stageDays: [50, 30, 100, 50],
    rootDepthCm: 100,
    depletionP: 0.45,
    criticalStages: ['the first two summers'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [6.3, 7.5],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'asparagus-beetle',
      severity: 3,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 2,
    },
    {
      problemId: 'frost-damage',
      severity: 1,
    },
    {
      problemId: 'crown-rot',
      severity: 1,
    },
  ],
  protection: [],
  care: [],
  milestones: [
    {
      key: 'cropping-slowing',
      label: 'Spears thin as a pencil',
      daysToFirstHarvest: [0, 0],
      note: 'Stop cutting, and let the rest grow into ferns.',
    },
  ],
  seedLifeYears: [3, 4],
  perennial: {
    harvestWindows: [['04-20', '06-15']],
    yearsToFirstHarvest: 2,
    yearlyCare: [
      {
        name: 'Weed by hand and mulch',
        window: ['02-15', '03-31'],
        note: 'The roots are shallow, so do not hoe or dig. Add about 5 cm of compost.',
      },
      {
        name: 'Stop cutting',
        window: ['06-10', '06-21'],
        note: 'The ferns have to grow all summer to feed next year.',
      },
      {
        name: 'Hold up the ferns',
        window: ['06-25', '07-20'],
        note: 'Canes and string down each side stop the wind from rocking the crowns.',
        putsUpSupport: true,
      },
      {
        name: 'Cut down the ferns',
        window: ['10-20', '11-30'],
        note: 'When they are yellow, to about 2.5 cm. Clear them away, because asparagus beetle winters in them.',
      },
    ],
  },
  varieties: [
    {
      id: 'gijnlim',
      name: 'Gijnlim',
      type: 'All male, early',
      harvestDates: ['04-15', '06-10'],
      agm: true,
      notes: 'Early and heavy.',
    },
    {
      id: 'ariane',
      name: 'Ariane',
      type: 'All male, early',
      harvestDates: ['04-15', '06-10'],
    },
    {
      id: 'backlim',
      name: 'Backlim',
      type: 'All male, mid to late',
      harvestDates: ['04-25', '06-21'],
      agm: true,
    },
    {
      id: 'guelph-millennium',
      name: 'Guelph Millennium',
      type: 'All male, late',
      harvestDates: ['04-28', '06-21'],
      agm: true,
      notes: 'Late spears miss most frosts, and it copes with heavier soil.',
    },
    {
      id: 'connovers-colossal',
      name: "Connover's Colossal",
      type: 'Heritage',
      harvestDates: ['04-20', '06-15'],
      agm: true,
      notes: 'Can be raised from seed, which adds a year.',
    },
  ],
  notes:
    'Give each crown a hole 20 cm deep. Spread the roots over a small mound in it, cover them up to the tips of the buds, and put 5 cm of compost on top. Cut nothing for two years, then for six weeks in the third spring and eight weeks after that. A bed crops for twenty years.',
  sources: [
    'https://www.rhs.org.uk/vegetables/asparagus/grow-your-own',
    'https://www.kingsseeds.com/91010-asparagus-gijnlim-f1-12-crowns',
    'https://www.kingsseeds.com/10201-Asparagus-Connovers-Colossal',
  ],
  quality: 'reviewed',
} satisfies Crop;
