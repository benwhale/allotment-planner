import type { Crop } from '../../domain/types';

export default {
  id: 'chard',
  name: 'Swiss chard',
  aliases: ['chard', 'rainbow chard', 'ruby chard', 'leaf beet', 'silver beet', 'seakale beet'],
  binomial: 'Beta vulgaris subsp. cicla var. flavescens',
  family: 'amaranthaceae',
  rotationGroup: 'chenopod',
  category: 'veg',
  lifecycle: 'biennial',
  hardiness: 'hardy',
  glyph: 'beet',
  colour: '#C23B52',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [-5, 9],
      depthCm: 2.5,
      germinationDays: [8, 16],
      minSoilTempC: 8,
      lastSowDate: '07-31',
      frostShift: 'with-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-8, 8],
      depthCm: 2,
      germinationDays: [6, 12],
      weeksToTransplant: 4.5,
      hardenOffDays: 7,
      plantOutWeeks: [-3, 13],
      lastPlantDate: '08-20',
      holdDaysMax: 14,
      frostShift: 'with-frost',
      daysToMaturity: [70, 90],
    },
  ],
  daysToMaturity: [60, 84],
  maturityFrom: 'sow',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 130,
    pickEveryDays: 10,
    keepsDays: 14,
    endsWith: ['bolting', 'frost'],
    readyWhen:
      'Leaves are about 20 cm long. Twist or cut the outer ones at the base and leave the middle to grow.',
  },
  spacing: {
    inRowCm: 28,
    betweenRowCm: 40,
    blockCm: 30,
  },
  height: {
    cm: 50,
    needsSupport: false,
  },
  spreadCm: 35,
  water: {
    need: 'medium',
    kc: [0.5, 1, 0.95],
    stageDays: [20, 30, 80, 40],
    rootDepthCm: 50,
    depletionP: 0.4,
    criticalStages: ['dry spells in summer'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [6.5, 7.5],
  sun: 'part',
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
    {
      type: 'cloche',
      why: 'Keeps leaves usable through winter',
    },
  ],
  care: [
    {
      name: 'Thin the row',
      afterStage: 'sowDirect',
      offsetDays: 28,
      note: 'To about 25 cm apart. The thinnings are good to eat.',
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
    gddToMaturity: [500, 770],
  },
  seedLifeYears: [4, 4],
  varieties: [
    {
      id: 'bright-lights',
      name: 'Bright Lights',
      type: 'Mixed colours',
      agm: true,
    },
    {
      id: 'rhubarb-chard',
      name: 'Rhubarb Chard',
      type: 'Red stems',
      agm: true,
    },
    {
      id: 'fordhook-giant',
      name: 'Fordhook Giant',
      type: 'White stems, large',
      agm: true,
      notes: 'The heaviest cropper.',
    },
    {
      id: 'lucullus',
      name: 'Lucullus',
      type: 'White stems',
      agm: true,
    },
    {
      id: 'white-silver',
      name: 'White Silver',
      type: 'White stems, wide',
    },
  ],
  notes:
    'One of the most generous crops for the space: six plants feed a family from June to the first hard frosts, and often again in spring. Cook the stalks a few minutes longer than the leaves.',
  sources: [
    'https://www.rhs.org.uk/vegetables/chard/grow-your-own',
    'https://www.kingsseeds.com/10515-Leaf-Beet-Rhubarb-Chard-Award-of-Garden-Merit',
    'https://www.kingsseeds.com/10516-Leaf-Beet-Swiss-Chard',
    'https://www.kingsseeds.com/10521-Leaf-Beet-Rainbow-Chard',
    'https://charlesdowding.co.uk/blogs/no-dig-resources/sowing-timeline',
  ],
  quality: 'reviewed',
} satisfies Crop;
