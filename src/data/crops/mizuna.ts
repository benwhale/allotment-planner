import type { Crop } from '../../domain/types';

export default {
  id: 'mizuna',
  name: 'Mizuna and mustard greens',
  aliases: [
    'mibuna',
    'mustard greens',
    'mustard leaves',
    'oriental salad leaves',
    'komatsuna',
    'winter salad',
  ],
  binomial: 'Brassica rapa and Brassica juncea',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'salad',
  colour: '#7E9F4F',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow where it will grow',
      anchor: 'last-frost',
      sowWeeks: [-4, 17],
      depthCm: 1,
      germinationDays: [3, 7],
      minSoilTempC: 7,
      lastSowDate: '09-15',
      frostShift: 'with-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-8, 16],
      depthCm: 1,
      germinationDays: [3, 7],
      weeksToTransplant: 3,
      hardenOffDays: 5,
      plantOutWeeks: [-5, 19],
      lastSowDate: '09-10',
      holdDaysMax: 7,
      frostShift: 'with-frost',
      daysToMaturity: [48, 65],
    },
  ],
  daysToMaturity: [28, 50],
  maturityFrom: 'sow',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 60,
    pickEveryDays: 10,
    keepsDays: 7,
    endsWith: ['bolting'],
    readyWhen:
      'Leaves are 10 cm long. Cut a handful, leave 3 cm of stem and it grows back three or four times.',
  },
  spacing: {
    inRowCm: 15,
    betweenRowCm: 20,
  },
  height: {
    cm: 30,
    needsSupport: false,
  },
  spreadCm: 20,
  water: {
    need: 'medium',
    kc: [0.7, 1, 0.95],
    stageDays: [8, 14, 35, 20],
    rootDepthCm: 25,
    depletionP: 0.3,
    criticalStages: ['throughout, because dry plants run to flower'],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'part',
  succession: {
    intervalDays: 21,
    maxSowings: 6,
  },
  goodAfter: ['legume', 'solanaceae', 'flexible', 'garlic'],
  goodBefore: ['legume', 'flexible', 'umbellifer'],
  problems: [
    {
      problemId: 'flea-beetle',
      severity: 3,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 2,
    },
    {
      problemId: 'bolting',
      severity: 2,
    },
    {
      problemId: 'clubroot',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'mesh',
      why: 'Stops flea beetle peppering the leaves with holes',
      fromStage: 'sowDirect',
    },
    {
      type: 'fleece',
      why: 'Keeps autumn sowings growing for longer',
    },
  ],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 21,
      note: 'To 10 to 15 cm apart. Eat the thinnings. There is no need if you cut them as baby leaves.',
    },
  ],
  milestones: [
    {
      key: 'bolting',
      label: 'A flower stalk in the middle',
      daysToFirstHarvest: [0, 0],
      note: 'The leaves turn hot. Eat the shoots and sow some more.',
    },
  ],
  thermal: {
    baseC: 4,
    gddToMaturity: [240, 470],
  },
  seedLifeYears: [3, 4],
  varieties: [
    {
      id: 'mizuna',
      name: 'Mizuna',
      type: 'Feathery, mild',
    },
    {
      id: 'red-frills',
      name: 'Red Frills',
      type: 'Mustard, fine and red',
    },
    {
      id: 'golden-streaks',
      name: 'Golden Streaks',
      type: 'Mustard, fine and green',
      notes: 'Sweeter than most mustards.',
    },
  ],
  notes:
    'Sow in August for leaves right through autumn, and into winter under cover. Spring sowings are quick to flower.',
  sources: [
    'https://www.kingsseeds.com/85282-Mustard-Red-Frills',
    'https://www.kingsseeds.com/31253-Mustard-Golden-Streaks-Brassica-juncea',
  ],
  quality: 'unreviewed',
} satisfies Crop;
