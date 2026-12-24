import type { Crop } from '../../domain/types';

export default {
  id: 'rosemary',
  name: 'Rosemary',
  aliases: ['common rosemary'],
  binomial: 'Salvia rosmarinus',
  family: 'lamiaceae',
  rotationGroup: 'perennial',
  category: 'herb',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'herb',
  colour: '#6D8791',
  methods: [
    {
      id: 'plants',
      label: 'Plant from pots',
      anchor: 'fixed',
      sowDates: ['04-01', '07-15'],
      pace: 'calendar',
      frostShift: 'none',
    },
    {
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-10, -2],
      depthCm: 0.3,
      germinationDays: [14, 35],
      weeksToTransplant: 14,
      hardenOffDays: 14,
      plantOutWeeks: [4, 14],
      holdDaysMax: 60,
      pace: 'warmth',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [180, 365],
  maturityFrom: 'transplant',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 230,
    pickEveryDays: 21,
    keepsDays: 60,
    readyWhen: 'Snip soft tips about 10 cm long, a few from each side.',
  },
  spacing: {
    inRowCm: 75,
    betweenRowCm: 90,
  },
  height: {
    cm: 120,
    needsSupport: false,
  },
  spreadCm: 90,
  water: {
    need: 'low',
    kc: [0.4, 0.7, 0.6],
    stageDays: [30, 40, 140, 40],
    rootDepthCm: 70,
    depletionP: 0.6,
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
      severity: 2,
    },
    {
      problemId: 'frost-damage',
      severity: 1,
    },
  ],
  protection: [],
  care: [],
  seedLifeYears: [1, 3],
  perennial: {
    harvestWindows: [['03-15', '11-15']],
    yearsToFirstHarvest: 0.8,
    yearlyCare: [
      {
        name: 'Prune after flowering',
        window: ['05-20', '06-30'],
        note: "Trim this year's growth by a third. Old bare wood will not sprout again.",
      },
      {
        name: 'Shelter in hard frost',
        window: ['11-15', '12-31'],
        note: 'Fleece or a wall helps below about -8 °C, and good drainage helps more.',
      },
    ],
  },
  varieties: [
    {
      id: 'miss-jessopps-upright',
      name: "Miss Jessopp's Upright",
      type: 'Upright',
      overrides: {
        height: {
          cm: 180,
          needsSupport: false,
        },
      },
      notes: 'Good for a low hedge.',
    },
    {
      id: 'foxtail',
      name: 'Foxtail',
      type: 'Bushy',
      agm: true,
    },
    {
      id: 'roman-beauty',
      name: 'Roman Beauty',
      type: 'Compact',
      overrides: {
        height: {
          cm: 60,
          needsSupport: false,
        },
      },
      agm: true,
    },
    {
      id: 'blue-spears',
      name: 'Blue Spears',
      type: 'Upright',
      agm: true,
    },
    {
      id: 'corsican-blue',
      name: 'Corsican Blue',
      type: 'Bushy, dark blue flowers',
      agm: true,
    },
  ],
  notes:
    'An evergreen shrub that wants the sunniest, driest spot you have. Seed is slow and patchy, so most people buy a plant or root a cutting.',
  sources: [
    'https://www.rhs.org.uk/herbs/rosemary/grow-your-own',
    'https://www.kingsseeds.com/80236-Herb-Rosemary-Perennial',
  ],
  quality: 'reviewed',
} satisfies Crop;
