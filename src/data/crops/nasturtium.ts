import type { Crop } from '../../domain/types';

export default {
  id: 'nasturtium',
  name: 'Nasturtium',
  aliases: ['nasturtiums', 'indian cress', 'edible flowers'],
  binomial: 'Tropaeolum majus',
  family: 'other',
  rotationGroup: 'flexible',
  category: 'flower',
  lifecycle: 'annual',
  hardiness: 'tender',
  glyph: 'flower',
  colour: '#E2571E',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [0, 4],
      depthCm: 2,
      germinationDays: [8, 18],
      minSoilTempC: 10,
      frostShift: 'with-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in pots, plant out',
      anchor: 'last-frost',
      sowWeeks: [-5, 0],
      depthCm: 2,
      germinationDays: [7, 14],
      weeksToTransplant: 4.5,
      hardenOffDays: 7,
      plantOutWeeks: [0.5, 5],
      holdDaysMax: 7,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [56, 80],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 90,
    pickEveryDays: 3,
    keepsDays: 5,
    endsWith: ['frost'],
    readyWhen:
      'Pick flowers fully open and young leaves for a peppery salad. Green seed pods can be pickled like capers.',
  },
  spacing: {
    inRowCm: 25,
    betweenRowCm: 40,
  },
  height: {
    cm: 30,
    needsSupport: false,
  },
  supports: ['net', 'wigwam'],
  spreadCm: 45,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.9],
    stageDays: [15, 25, 75, 15],
    rootDepthCm: 30,
    depletionP: 0.5,
    criticalStages: [],
  },
  feed: 'light',
  manure: 'avoid-fresh',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'blackfly',
      severity: 3,
    },
    {
      problemId: 'cabbage-caterpillars',
      severity: 2,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 30,
      note: 'To about 25 cm apart.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'First flower buds',
      daysToFirstHarvest: [10, 16],
    },
  ],
  seedLifeYears: [3, 5],
  varieties: [
    {
      id: 'empress-of-india',
      name: 'Empress of India',
      type: 'Bushy, red',
      overrides: {
        height: {
          cm: 30,
          needsSupport: false,
        },
      },
    },
    {
      id: 'tom-thumb',
      name: 'Tom Thumb',
      type: 'Dwarf, mixed',
      overrides: {
        height: {
          cm: 25,
          needsSupport: false,
        },
      },
    },
    {
      id: 'alaska',
      name: 'Alaska',
      type: 'Variegated leaves',
      overrides: {
        height: {
          cm: 30,
          needsSupport: false,
        },
      },
    },
    {
      id: 'climbing-mix',
      name: 'Climbing Mix',
      type: 'Climbing',
      overrides: {
        height: {
          cm: 180,
          needsSupport: true,
        },
      },
    },
  ],
  notes:
    'Does best on poor soil. Blackfly and cabbage white butterflies pile on to it, so check it often: it can lure them off crops nearby, or breed them.',
  sources: [
    'https://www.rhs.org.uk/plants/nasturtiums/annual-nasturtiums/how-to-grow-annual-nasturtiums',
    'https://www.kingsseeds.com/68713-Nasturtium-Empress-Of-India',
    'https://www.kingsseeds.com/68707-Nasturtium-Tom-Thumb-Mxd',
  ],
  quality: 'reviewed',
} satisfies Crop;
