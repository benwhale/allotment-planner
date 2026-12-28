import type { Crop } from '../../domain/types';

export default {
  id: 'lambs-lettuce',
  name: "Lamb's lettuce",
  aliases: ['corn salad', 'mache', 'mâche', 'lambs lettuce', 'salad leaves', 'winter salad'],
  binomial: 'Valerianella locusta',
  family: 'other',
  rotationGroup: 'flexible',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'salad',
  colour: '#5F9E57',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'first-frost',
      sowWeeks: [-12, -3],
      depthCm: 1,
      germinationDays: [8, 18],
      frostShift: 'against-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'first-frost',
      sowWeeks: [-11, -2],
      depthCm: 1,
      germinationDays: [7, 14],
      weeksToTransplant: 4,
      hardenOffDays: 4,
      plantOutWeeks: [-7, 2],
      holdDaysMax: 14,
      frostShift: 'against-frost',
    },
  ],
  daysToMaturity: [63, 98],
  maturityFrom: 'sow',
  harvest: {
    style: 'stand',
    durationDays: 110,
    pickEveryDays: 14,
    keepsDays: 28,
    endsWith: ['bolting'],
    readyWhen:
      'The rosette is about 8 cm across. Cut the whole plant at soil level, or take a few leaves from each.',
  },
  spacing: {
    inRowCm: 10,
    betweenRowCm: 15,
    blockCm: 10,
  },
  height: {
    cm: 10,
    needsSupport: false,
  },
  spreadCm: 10,
  water: {
    need: 'low',
    kc: [0.7, 1, 0.95],
    stageDays: [20, 30, 90, 20],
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
    {
      problemId: 'downy-mildew',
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
      note: 'To 10 to 15 cm apart, a few at a time. Eat the thinnings.',
    },
  ],
  milestones: [
    {
      key: 'true-leaves',
      label: 'Three pairs of leaves',
      daysToFirstHarvest: [28, 42],
    },
    {
      key: 'bolting',
      label: 'The middle stretches up',
      daysToFirstHarvest: [0, 0],
      note: 'Usually in April. Cut it all now.',
    },
  ],
  varieties: [
    {
      id: 'vit',
      name: 'Vit',
      type: 'Narrow leaves',
      notes: 'Quick, and copes with mildew.',
    },
    {
      id: 'verte-de-cambrai',
      name: 'Verte de Cambrai',
      type: 'Round leaves, very hardy',
    },
    {
      id: 'grote-noordhollandse',
      name: 'Grote Noordhollandse',
      type: 'Large leaves',
    },
  ],
  notes:
    'The hardiest salad of all, and a fine way to use ground between autumn and spring. Give it a cloche for better leaves, though it will survive without.',
  sources: [
    'https://www.rhs.org.uk/vegetables/salad-leaves/grow-your-own',
    'https://www.kingsseeds.com/11702-Corn-Salad-Vit',
    'https://www.kingsseeds.com/V155-Corn-Salad-Verte-de-Cambrai',
    'https://www.kingsseeds.com/11701-Corn-Salad-Grote-Noord-Hollandse-Lambs-Lettuce',
    'https://charlesdowding.co.uk/blogs/no-dig-resources/sowing-timeline',
  ],
  quality: 'reviewed',
} satisfies Crop;
