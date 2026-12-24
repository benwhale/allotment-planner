import type { Crop } from '../../domain/types';

export default {
  id: 'perpetual-spinach',
  name: 'Perpetual spinach',
  aliases: ['spinach beet', 'leaf beet', 'everlasting spinach', 'perpetual beet'],
  binomial: 'Beta vulgaris subsp. cicla var. cicla',
  family: 'amaranthaceae',
  rotationGroup: 'chenopod',
  category: 'veg',
  lifecycle: 'biennial',
  hardiness: 'hardy',
  glyph: 'beet',
  colour: '#4F8F4A',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [-7, 11],
      depthCm: 2.5,
      germinationDays: [8, 16],
      minSoilTempC: 7,
      lastSowDate: '08-10',
      frostShift: 'with-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-10, 9],
      depthCm: 2,
      germinationDays: [6, 12],
      weeksToTransplant: 4.5,
      hardenOffDays: 7,
      plantOutWeeks: [-5, 14],
      lastPlantDate: '08-31',
      holdDaysMax: 14,
      frostShift: 'with-frost',
      daysToMaturity: [70, 90],
    },
  ],
  daysToMaturity: [56, 77],
  maturityFrom: 'sow',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 230,
    pickEveryDays: 10,
    keepsDays: 14,
    endsWith: ['bolting'],
    readyWhen:
      'Leaves are about 15 cm long. Pick the outer ones often, because the young leaves are the best to eat.',
  },
  spacing: {
    inRowCm: 23,
    betweenRowCm: 38,
    blockCm: 25,
  },
  height: {
    cm: 40,
    needsSupport: false,
  },
  spreadCm: 30,
  water: {
    need: 'medium',
    kc: [0.5, 1, 0.95],
    stageDays: [20, 30, 120, 60],
    rootDepthCm: 50,
    depletionP: 0.4,
    criticalStages: ['dry spells in summer'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [6.5, 7.5],
  sun: 'full',
  goodAfter: ['legume', 'potato-first-early', 'allium'],
  goodBefore: ['legume', 'spring-onion'],
  problems: [
    {
      problemId: 'beet-leaf-miner',
      severity: 2,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 2,
    },
    {
      problemId: 'birds',
      severity: 2,
    },
    {
      problemId: 'downy-mildew',
      severity: 1,
    },
    {
      problemId: 'bolting',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'mesh',
      why: 'Keeps leaf-mining flies off from May',
      fromStage: 'sowDirect',
    },
  ],
  care: [
    {
      name: 'Thin the row',
      afterStage: 'sowDirect',
      offsetDays: 28,
      note: 'To about 20 cm apart. The thinnings are good to eat.',
    },
  ],
  milestones: [
    {
      key: 'true-leaves',
      label: 'Leaves as long as your hand',
      daysToFirstHarvest: [14, 28],
    },
    {
      key: 'bolting',
      label: 'A thick flower stalk rising',
      daysToFirstHarvest: [0, 0],
      note: 'Usually the next April or May. Take the last leaves and clear the plant.',
    },
  ],
  thermal: {
    baseC: 5,
    gddToMaturity: [380, 600],
  },
  seedLifeYears: [4, 4],
  varieties: [
    {
      id: 'perpetual-spinach',
      name: 'Perpetual Spinach',
      type: 'Standard',
      agm: true,
    },
    {
      id: 'erbette',
      name: 'Erbette',
      type: 'Italian, smooth leaves',
      daysToMaturity: [50, 70],
      agm: true,
    },
  ],
  notes:
    'Really a leaf beet. It is far easier than true spinach: it stands heat, drought and frost, and one spring and one July sowing give leaves all year round.',
  sources: [
    'https://www.rhs.org.uk/vegetables/chard/grow-your-own',
    'https://www.kingsseeds.com/10517-Leaf-Beet-Perpetual-Spinach-Award-of-Garden-Merit',
    'https://charlesdowding.co.uk/blogs/no-dig-resources/sowing-timeline',
  ],
  quality: 'reviewed',
} satisfies Crop;
