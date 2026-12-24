import type { Crop } from '../../domain/types';

export default {
  id: 'chives',
  name: 'Chives',
  aliases: ['chive', 'garlic chives', 'chinese chives'],
  binomial: 'Allium schoenoprasum',
  family: 'amaryllidaceae',
  rotationGroup: 'perennial',
  category: 'herb',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'herb',
  colour: '#9A7BB8',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-10.5, -2],
      depthCm: 0.5,
      germinationDays: [10, 18],
      weeksToTransplant: 7,
      hardenOffDays: 7,
      plantOutWeeks: [-3, 6],
      holdDaysMax: 28,
      pace: 'calendar',
      frostShift: 'with-frost',
    },
    {
      id: 'plants',
      label: 'Plant from pots or a split clump',
      anchor: 'fixed',
      sowDates: ['03-15', '09-30'],
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [85, 110],
  maturityFrom: 'sow',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 180,
    pickEveryDays: 21,
    keepsDays: 21,
    endsWith: ['frost'],
    readyWhen:
      'The leaves are about 15 cm long. Snip a handful to 3 cm above the soil and it grows back in three weeks or so.',
  },
  spacing: {
    inRowCm: 20,
    betweenRowCm: 30,
  },
  height: {
    cm: 30,
    needsSupport: false,
  },
  spreadCm: 25,
  water: {
    need: 'medium',
    kc: [0.6, 0.95, 0.8],
    stageDays: [30, 40, 120, 40],
    rootDepthCm: 30,
    depletionP: 0.3,
    criticalStages: ['hot dry spells'],
  },
  feed: 'moderate',
  manure: 'avoid-fresh',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'leek-rust',
      severity: 2,
    },
    {
      problemId: 'onion-white-rot',
      severity: 1,
    },
  ],
  protection: [],
  care: [],
  milestones: [
    {
      key: 'established',
      label: 'New shoots at the surface in spring',
      daysToFirstHarvest: [14, 28],
    },
    {
      key: 'first-flower',
      label: 'Purple flower buds',
      daysToFirstHarvest: [0, 0],
      note: 'The flowers are good to eat and bees love them. Cut them off if you want more leaves.',
    },
  ],
  seedLifeYears: [1, 2],
  perennial: {
    harvestWindows: [['03-20', '10-31']],
    yearsToFirstHarvest: 0,
    yearlyCare: [
      {
        name: 'Cut back after flowering',
        window: ['06-15', '07-20'],
        note: 'To about 3 cm. Fresh leaves follow in two to three weeks.',
      },
      {
        name: 'Split old clumps',
        window: ['09-15', '10-31'],
        note: 'Every three years or so, into pieces of about ten shoots.',
      },
    ],
  },
  varieties: [
    {
      id: 'common-chives',
      name: 'Common chives',
      type: 'Fine-leaved',
      notes: 'Purple flowers from May.',
    },
    {
      id: 'garlic-chives',
      name: 'Garlic Chives',
      type: 'Flat-leaved',
      notes: 'Allium tuberosum. Mild garlic flavour and white flowers in late summer.',
    },
  ],
  notes:
    'A neat edging plant that comes back every year. Fine in part shade as long as the soil does not dry out.',
  sources: [
    'https://www.rhs.org.uk/herbs/chives/grow-your-own',
    'https://www.kingsseeds.com/80213-chives',
    'https://www.kingsseeds.com/80214-herb-garlic-chives-perennial',
  ],
  quality: 'reviewed',
} satisfies Crop;
