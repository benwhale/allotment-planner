import type { Crop } from '../../domain/types';

export default {
  id: 'cornflower',
  name: 'Cornflower',
  aliases: ['cornflowers', 'bachelors button', 'cut flowers'],
  binomial: 'Centaurea cyanus',
  family: 'asteraceae',
  rotationGroup: 'flexible',
  category: 'flower',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'flower',
  colour: '#3F62B5',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [-7, 1],
      depthCm: 1,
      germinationDays: [8, 18],
      minSoilTempC: 6,
      frostShift: 'with-frost',
    },
    {
      id: 'autumn-direct-sow',
      label: 'Sow in early autumn',
      anchor: 'first-frost',
      sowWeeks: [-6, -2],
      depthCm: 1,
      germinationDays: [8, 18],
      pace: 'calendar',
      frostShift: 'against-frost',
      harvestDates: ['05-20', '07-20'],
    },
  ],
  daysToMaturity: [80, 105],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 50,
    pickEveryDays: 3,
    keepsDays: 4,
    readyWhen: 'The outer petals are open and the middle is still tight.',
  },
  spacing: {
    inRowCm: 20,
    betweenRowCm: 30,
  },
  height: {
    cm: 80,
    needsSupport: true,
  },
  supports: ['sticks'],
  spreadCm: 25,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.9],
    stageDays: [25, 30, 45, 10],
    rootDepthCm: 40,
    depletionP: 0.55,
    criticalStages: [],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  succession: {
    intervalDays: 28,
    maxSowings: 3,
  },
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'powdery-mildew',
      severity: 2,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 30,
      note: 'To about 20 cm apart.',
    },
    {
      name: 'Take off dead flowers',
      afterStage: 'firstHarvest',
      offsetDays: 10,
      note: 'Twice a week, to keep new ones coming.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'First flower buds',
      daysToFirstHarvest: [10, 18],
    },
  ],
  seedLifeYears: [1, 3],
  varieties: [
    {
      id: 'double-blue',
      name: 'Double Blue',
      type: 'Tall, blue',
      notes: 'Also sold as Blue Ball.',
    },
    {
      id: 'black-ball',
      name: 'Black Ball',
      type: 'Tall, dark maroon',
    },
    {
      id: 'polka-dot',
      name: 'Polka Dot',
      type: 'Compact, mixed',
      overrides: {
        height: {
          cm: 45,
          needsSupport: false,
        },
      },
    },
  ],
  notes:
    'Happy on poor dry soil. September sowings flower first and grow twice the size of spring ones. Bees and butterflies visit all day.',
  sources: [
    'https://www.kingsseeds.com/57901-Cornflower-Double-Blue',
    'https://www.kingsseeds.com/57905-Cornflower-Black-Ball',
    'https://higgledygarden.com/2025/06/15/growing-cornflowers-from-seed-a-higgledy-ramble/',
  ],
  quality: 'reviewed',
} satisfies Crop;
