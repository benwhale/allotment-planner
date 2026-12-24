import type { Crop } from '../../domain/types';

export default {
  id: 'sage',
  name: 'Sage',
  aliases: ['common sage', 'garden sage', 'purple sage'],
  binomial: 'Salvia officinalis',
  family: 'lamiaceae',
  rotationGroup: 'perennial',
  category: 'herb',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'herb',
  colour: '#8FA08C',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-11, -2],
      depthCm: 0.6,
      germinationDays: [10, 24],
      weeksToTransplant: 9,
      hardenOffDays: 10,
      plantOutWeeks: [1, 8],
      holdDaysMax: 35,
      pace: 'warmth',
      frostShift: 'with-frost',
    },
    {
      id: 'plants',
      label: 'Plant from pots',
      anchor: 'fixed',
      sowDates: ['04-01', '07-15'],
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [90, 120],
  maturityFrom: 'transplant',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 200,
    pickEveryDays: 21,
    keepsDays: 60,
    readyWhen:
      'Leaves are as long as your thumb. Pick a few from each shoot so the plant stays leafy.',
  },
  spacing: {
    inRowCm: 45,
    betweenRowCm: 60,
  },
  height: {
    cm: 60,
    needsSupport: false,
  },
  spreadCm: 60,
  water: {
    need: 'low',
    kc: [0.4, 0.75, 0.6],
    stageDays: [30, 40, 120, 40],
    rootDepthCm: 50,
    depletionP: 0.55,
    criticalStages: [],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6.5, 8],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'rosemary-beetle',
      severity: 1,
    },
    {
      problemId: 'powdery-mildew',
      severity: 1,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 1,
    },
  ],
  protection: [],
  care: [],
  seedLifeYears: [1, 2],
  perennial: {
    harvestWindows: [['04-15', '11-15']],
    yearsToFirstHarvest: 0,
    yearlyCare: [
      {
        name: 'Prune lightly',
        window: ['04-10', '05-31'],
        note: 'Back to just above new shoots, and never into bare wood.',
      },
      {
        name: 'Replace straggly plants',
        window: ['05-01', '06-30'],
        note: 'After four or five years. Cuttings taken in summer root easily.',
      },
    ],
  },
  varieties: [
    {
      id: 'common-sage',
      name: 'Common sage',
      type: 'Grey-green',
      notes: 'The best flavour.',
    },
    {
      id: 'purple-sage',
      name: 'Purple sage',
      type: 'Purple leaves',
    },
    {
      id: 'icterina',
      name: 'Icterina',
      type: 'Gold-edged leaves',
    },
  ],
  notes:
    'An evergreen bush for a sunny, dry corner. Two plants are plenty. Winter wet kills it sooner than frost does.',
  sources: [
    'https://www.rhs.org.uk/herbs/sage/grow-your-own',
    'https://www.kingsseeds.com/80238-Herb-Sage-Perennial',
  ],
  quality: 'reviewed',
} satisfies Crop;
