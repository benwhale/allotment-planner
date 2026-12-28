import type { Crop } from '../../domain/types';

export default {
  id: 'winter-purslane',
  name: 'Winter purslane',
  aliases: ['claytonia', "miner's lettuce", 'miners lettuce', 'winter salad'],
  binomial: 'Claytonia perfoliata',
  family: 'other',
  rotationGroup: 'flexible',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'salad',
  colour: '#7DB46C',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'first-frost',
      sowWeeks: [-12, -5],
      depthCm: 0.5,
      germinationDays: [8, 18],
      frostShift: 'against-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'first-frost',
      sowWeeks: [-11, -4],
      depthCm: 0.5,
      germinationDays: [7, 14],
      weeksToTransplant: 4,
      hardenOffDays: 4,
      plantOutWeeks: [-7, 1],
      holdDaysMax: 14,
      frostShift: 'against-frost',
    },
  ],
  daysToMaturity: [56, 84],
  maturityFrom: 'sow',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 160,
    pickEveryDays: 14,
    keepsDays: 21,
    endsWith: ['bolting'],
    readyWhen:
      'Leaves are about 5 cm across. Cut a handful to 3 cm above the soil and it grows back.',
  },
  spacing: {
    inRowCm: 15,
    betweenRowCm: 20,
    blockCm: 15,
  },
  height: {
    cm: 20,
    needsSupport: false,
  },
  spreadCm: 20,
  water: {
    need: 'low',
    kc: [0.7, 1, 0.95],
    stageDays: [20, 30, 120, 30],
    rootDepthCm: 20,
    depletionP: 0.3,
    criticalStages: ['the first weeks after sowing'],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: ['legume', 'potato-first-early', 'garlic'],
  goodBefore: ['legume', 'spring-onion'],
  problems: [
    {
      problemId: 'slugs-and-snails',
      severity: 1,
    },
    {
      problemId: 'birds',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'cloche',
      why: 'Keeps leaves clean and growing in winter',
    },
  ],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 35,
      note: 'To about 15 cm apart, a few at a time. Eat the thinnings.',
    },
  ],
  milestones: [
    {
      key: 'true-leaves',
      label: 'First round leaves with a stem through them',
      daysToFirstHarvest: [14, 28],
    },
    {
      key: 'bolting',
      label: 'White flowers in the middle of each leaf',
      daysToFirstHarvest: [0, 0],
      note: 'Flowers are good to eat too. Pull it before it drops seed everywhere.',
    },
  ],
  seedLifeYears: [3, 4],
  varieties: [],
  notes:
    'Mild, juicy leaves from October to April for almost no work. It seeds itself freely, so clear it by May unless you want it back.',
  sources: [
    'https://www.kingsseeds.com/11650-Claytonia-Winter-Purslane',
    'https://charlesdowding.co.uk/blogs/no-dig-resources/sowing-timeline',
    'https://www.rhs.org.uk/vegetables/salad-leaves/grow-your-own',
  ],
  quality: 'reviewed',
} satisfies Crop;
