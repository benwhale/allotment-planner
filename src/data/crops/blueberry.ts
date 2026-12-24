import type { Crop } from '../../domain/types';

export default {
  id: 'blueberry',
  name: 'Blueberry',
  aliases: ['blueberries', 'highbush blueberry'],
  binomial: 'Vaccinium corymbosum',
  family: 'ericaceae',
  rotationGroup: 'perennial',
  category: 'fruit',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'soft-fruit',
  colour: '#4A5F96',
  methods: [
    {
      id: 'plants',
      label: 'Plant from pots',
      anchor: 'fixed',
      sowDates: ['10-01', '04-15'],
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [240, 300],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 35,
    pickEveryDays: 6,
    keepsDays: 7,
    readyWhen:
      'Blue all over with a pale bloom for several days, and the berry drops into your hand. Go over the bush every week.',
  },
  spacing: {
    inRowCm: 130,
    betweenRowCm: 150,
  },
  height: {
    cm: 140,
    needsSupport: false,
  },
  spreadCm: 120,
  water: {
    need: 'medium',
    kc: [0.4, 1.05, 0.6],
    stageDays: [25, 45, 90, 50],
    rootDepthCm: 30,
    depletionP: 0.35,
    criticalStages: ['June and July, while the fruit swells'],
  },
  feed: 'light',
  manure: 'avoid-fresh',
  ph: [4, 5.5],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'birds',
      severity: 3,
    },
    {
      problemId: 'spotted-wing-drosophila',
      severity: 1,
    },
    {
      problemId: 'vine-weevil',
      severity: 1,
    },
    {
      problemId: 'powdery-mildew',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'netting',
      why: 'Birds strip ripening fruit',
    },
  ],
  care: [],
  milestones: [
    {
      key: 'full-flower',
      label: 'In flower, with white bells',
      daysToFirstHarvest: [65, 90],
    },
    {
      key: 'fruit-set',
      label: 'Green berries',
      daysToFirstHarvest: [45, 65],
    },
    {
      key: 'colouring',
      label: 'First berries turning blue',
      daysToFirstHarvest: [5, 12],
    },
  ],
  perennial: {
    harvestWindows: [['07-10', '09-15']],
    yearsToFirstHarvest: 0.7,
    yearlyCare: [
      {
        name: 'Prune in late winter',
        window: ['02-10', '03-15'],
        note: 'Leave young bushes alone. From the third year take out a quarter of the oldest stems.',
      },
      {
        name: 'Feed and top up the mulch',
        window: ['03-15', '04-30'],
        note: 'A feed for ericaceous plants, and pine bark or needles on top.',
      },
      {
        name: 'Put the net on',
        window: ['06-20', '07-10'],
      },
    ],
  },
  varieties: [
    {
      id: 'duke',
      name: 'Duke',
      type: 'Early',
      harvestDates: ['07-08', '08-05'],
      agm: true,
      notes: 'Flowers late, so it suits cold sites.',
    },
    {
      id: 'spartan',
      name: 'Spartan',
      type: 'Early to mid-season',
      harvestDates: ['07-15', '08-12'],
      agm: true,
    },
    {
      id: 'bluecrop',
      name: 'Bluecrop',
      type: 'Mid-season',
      harvestDates: ['07-20', '08-25'],
      notes: 'The most widely grown.',
    },
    {
      id: 'brigitta',
      name: 'Brigitta',
      type: 'Late',
      harvestDates: ['08-05', '09-10'],
    },
    {
      id: 'chandler',
      name: 'Chandler',
      type: 'Late, very large',
      harvestDates: ['08-05', '09-20'],
    },
    {
      id: 'ozarkblue',
      name: 'Ozarkblue',
      type: 'Late',
      harvestDates: ['08-12', '09-25'],
    },
  ],
  notes:
    'Needs acid soil, below pH 5.5. If yours is not, use a big pot of peat-free ericaceous compost. Water with rainwater, because tap water is often limy. Two varieties crop better than one.',
  sources: [
    'https://www.rhs.org.uk/fruit/blueberries/grow-your-own',
    'https://www.kingsseeds.com/93267-blueberry-duke-2-litre-pot',
    'https://www.kingsseeds.com/93024-blueberry-blue-crop-2ltr-pot',
    'https://www.kingsseeds.com/93109-blueberry-brigitta-2-litre-pot',
    'https://www.kingsseeds.com/93067-blueberry-chandler-2-litre-pot',
  ],
  quality: 'reviewed',
} satisfies Crop;
