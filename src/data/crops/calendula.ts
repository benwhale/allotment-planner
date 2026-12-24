import type { Crop } from '../../domain/types';

export default {
  id: 'calendula',
  name: 'Calendula',
  aliases: ['pot marigold', 'english marigold', 'marigold', 'edible flowers'],
  binomial: 'Calendula officinalis',
  family: 'asteraceae',
  rotationGroup: 'flexible',
  category: 'flower',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'flower',
  colour: '#EE8A22',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [-7, 3],
      depthCm: 1,
      germinationDays: [7, 16],
      minSoilTempC: 6,
      frostShift: 'with-frost',
    },
    {
      id: 'autumn-direct-sow',
      label: 'Sow in early autumn',
      anchor: 'first-frost',
      sowWeeks: [-6, -2],
      depthCm: 1,
      germinationDays: [7, 16],
      pace: 'calendar',
      frostShift: 'against-frost',
      harvestDates: ['05-10', '07-31'],
    },
  ],
  daysToMaturity: [65, 90],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 80,
    pickEveryDays: 3,
    keepsDays: 5,
    readyWhen: 'Flowers are half to fully open. Petals are good in salads.',
  },
  spacing: {
    inRowCm: 15,
    betweenRowCm: 30,
  },
  height: {
    cm: 45,
    needsSupport: false,
  },
  spreadCm: 30,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.9],
    stageDays: [20, 25, 60, 15],
    rootDepthCm: 40,
    depletionP: 0.5,
    criticalStages: [],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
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
    {
      problemId: 'slugs-and-snails',
      severity: 1,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 30,
      note: 'To about 12 cm apart.',
    },
    {
      name: 'Take off dead flowers',
      afterStage: 'firstHarvest',
      offsetDays: 14,
      note: 'Every week, unless you want it to seed itself.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'First flower buds',
      daysToFirstHarvest: [10, 18],
    },
  ],
  seedLifeYears: [4, 5],
  varieties: [
    {
      id: 'orange-king',
      name: 'Orange King',
      type: 'Double, orange',
    },
    {
      id: 'bulls-eye',
      name: "Bull's Eye",
      type: 'Double, dark middle',
    },
    {
      id: 'indian-prince',
      name: 'Indian Prince',
      type: 'Double, dark orange',
    },
    {
      id: 'snow-princess',
      name: 'Snow Princess',
      type: 'Pale cream',
    },
  ],
  notes:
    'Sow once and it comes back every year from its own seed. It feeds hoverflies early and late in the season, and the petals are edible.',
  sources: [
    'https://www.kingsseeds.com/55203-Calendula-Orange-King',
    'https://www.kingsseeds.com/55214-Calendula-Bulls-Eye',
  ],
  quality: 'reviewed',
} satisfies Crop;
