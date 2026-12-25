import type { Crop } from '../../domain/types';

export default {
  id: 'gooseberry',
  name: 'Gooseberry',
  aliases: ['gooseberries', 'goosegog', 'goosegogs'],
  binomial: 'Ribes uva-crispa',
  family: 'grossulariaceae',
  rotationGroup: 'perennial',
  category: 'fruit',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'soft-fruit',
  colour: '#9DBF57',
  methods: [
    {
      id: 'bare-root',
      label: 'Plant bare-root bushes',
      anchor: 'fixed',
      sowDates: ['11-01', '03-15'],
      pace: 'calendar',
      frostShift: 'none',
    },
    {
      id: 'plants',
      label: 'Plant from pots',
      anchor: 'fixed',
      sowDates: ['10-01', '04-30'],
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [540, 620],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 40,
    pickEveryDays: 10,
    keepsDays: 14,
    readyWhen:
      'For cooking, thin out hard green berries in June. For eating raw, wait until the rest are coloured and give a little.',
  },
  spacing: {
    inRowCm: 135,
    betweenRowCm: 150,
  },
  height: {
    cm: 120,
    needsSupport: false,
  },
  spreadCm: 130,
  water: {
    need: 'medium',
    kc: [0.4, 1.05, 0.6],
    stageDays: [25, 45, 70, 50],
    rootDepthCm: 60,
    depletionP: 0.5,
    criticalStages: ['while the fruit swells'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [6, 7],
  sun: 'part',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'gooseberry-sawfly',
      severity: 3,
    },
    {
      problemId: 'powdery-mildew',
      severity: 3,
    },
    {
      problemId: 'birds',
      severity: 2,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
    { problemId: 'spotted-wing-drosophila', severity: 1 },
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
      key: 'bud-burst',
      label: 'Buds breaking',
      daysToFirstHarvest: [80, 100],
    },
    {
      key: 'full-flower',
      label: 'In flower',
      daysToFirstHarvest: [50, 65],
    },
    {
      key: 'fruit-set',
      label: 'Berries the size of a pea',
      daysToFirstHarvest: [25, 40],
    },
  ],
  perennial: {
    harvestWindows: [['06-05', '08-05']],
    yearsToFirstHarvest: 1.5,
    yearlyCare: [
      {
        name: 'Prune in late winter',
        window: ['12-01', '03-10'],
        note: "Keep an open cup, easy to reach into. Shorten last year's side shoots to one or two buds.",
      },
      {
        name: 'Feed and mulch',
        window: ['02-15', '03-31'],
        note: 'High-potash feed, then compost. Too much nitrogen brings mildew.',
      },
      {
        name: 'Look for sawfly',
        window: ['04-20', '05-20'],
        note: 'Check the middle of the bush for tiny green caterpillars, and pick them off.',
      },
      {
        name: 'Thin the fruit for cooking',
        window: ['06-01', '06-20'],
        note: 'Take every other berry, and the rest grow bigger.',
      },
      {
        name: 'Shorten new side shoots',
        window: ['06-20', '07-15'],
        note: 'To about five leaves, to let air in.',
      },
    ],
  },
  varieties: [
    {
      id: 'invicta',
      name: 'Invicta',
      type: 'Green, cooking',
      harvestDates: ['06-01', '07-25'],
      resistances: ['powdery-mildew'],
      agm: true,
      notes: 'Very heavy crops, and very thorny.',
    },
    {
      id: 'careless',
      name: 'Careless',
      type: 'Green, cooking and eating',
      harvestDates: ['06-01', '07-20'],
      agm: true,
    },
    {
      id: 'greenfinch',
      name: 'Greenfinch',
      type: 'Green, cooking',
      harvestDates: ['06-05', '07-20'],
      resistances: ['powdery-mildew'],
      agm: true,
    },
    {
      id: 'hinnonmaki-rod',
      name: 'Hinnonmäki Röd',
      type: 'Red, eating and cooking',
      harvestDates: ['06-10', '08-01'],
      resistances: ['powdery-mildew'],
      agm: true,
    },
    {
      id: 'leveller',
      name: 'Leveller',
      type: 'Yellow, eating',
      harvestDates: ['06-10', '08-05'],
      agm: true,
      notes: 'Wonderful flavour, but wants good soil.',
    },
    {
      id: 'captivator',
      name: 'Captivator',
      type: 'Red, nearly thornless',
      harvestDates: ['06-15', '08-10'],
      resistances: ['powdery-mildew'],
    },
  ],
  notes:
    'Tough and long-lived. Grow it as a goblet on a short leg so that you can pick without bleeding, or as a cordon 30 to 38 cm apart. One bush gives 2.5 to 5.5 kg.',
  sources: [
    'https://www.rhs.org.uk/fruit/gooseberries/grow-your-own',
    'https://www.kingsseeds.com/93108-gooseberry-captivator-1-bush',
  ],
  quality: 'reviewed',
} satisfies Crop;
