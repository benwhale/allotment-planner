import type { Crop } from '../../domain/types';

export default {
  id: 'marrow',
  name: 'Marrow',
  aliases: ['marrows', 'vegetable marrow'],
  binomial: 'Cucurbita pepo',
  family: 'cucurbitaceae',
  rotationGroup: 'cucurbit',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'tender',
  glyph: 'cucurbit',
  colour: '#7C9F45',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-4.5, 1],
      depthCm: 2.5,
      germinationDays: [5, 10],
      weeksToTransplant: 4.5,
      hardenOffDays: 10,
      plantOutWeeks: [1.5, 5],
      minSoilTempC: 13,
      lastPlantWeeks: -15,
      holdDaysMax: 7,
      frostShift: 'with-frost',
    },
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [1, 4],
      depthCm: 2.5,
      germinationDays: [6, 14],
      minSoilTempC: 13,
      frostShift: 'with-frost',
      daysToMaturity: [77, 100],
    },
    {
      id: 'plants',
      label: 'Buy young plants',
      anchor: 'last-frost',
      sowWeeks: [1.5, 5],
      hardenOffDays: 7,
      minSoilTempC: 13,
      lastPlantWeeks: -15,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [56, 77],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 60,
    pickEveryDays: 7,
    keepsDays: 21,
    endsWith: ['mildew', 'frost'],
    readyWhen:
      'About 25 cm long and a thumbnail still marks the skin. For storing, leave until the skin is hard and sounds hollow.',
  },
  spacing: {
    inRowCm: 90,
    betweenRowCm: 120,
  },
  height: {
    cm: 50,
    needsSupport: false,
  },
  spreadCm: 100,
  water: {
    need: 'high',
    kc: [0.5, 1, 0.8],
    stageDays: [25, 30, 45, 20],
    rootDepthCm: 60,
    depletionP: 0.35,
    criticalStages: ['flowering', 'while the fruit swells'],
  },
  feed: 'heavy',
  manure: 'wants',
  ph: [6, 7],
  sun: 'full',
  goodAfter: ['legume', 'brassica', 'potato-first-early'],
  goodBefore: ['garlic', 'broad-bean', 'legume'],
  problems: [
    {
      problemId: 'slugs-and-snails',
      severity: 3,
    },
    {
      problemId: 'powdery-mildew',
      severity: 2,
    },
    {
      problemId: 'cucumber-mosaic-virus',
      severity: 1,
    },
    {
      problemId: 'poor-pollination',
      severity: 2,
    },
    {
      problemId: 'frost-damage',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'fleece',
      why: 'A cold night in early June stops them dead',
      fromStage: 'plantOut',
    },
  ],
  care: [
    {
      name: 'Lift the fruit off the soil',
      afterStage: 'firstHarvest',
      offsetDays: -14,
      note: 'A tile or some straw under each one stops rot and slugs.',
    },
  ],
  milestones: [
    {
      key: 'first-flower',
      label: 'First flowers open',
      daysToFirstHarvest: [18, 30],
      note: 'The first ones are usually male. Female flowers have a tiny marrow behind them.',
    },
    {
      key: 'fruit-set',
      label: 'First small marrows swelling',
      daysToFirstHarvest: [14, 24],
    },
    {
      key: 'cropping-slowing',
      label: 'White powder on the leaves and few new fruits',
      daysToFirstHarvest: [0, 0],
    },
  ],
  thermal: {
    baseC: 8,
    gddToMaturity: [440, 620],
  },
  seedLifeYears: [4, 6],
  varieties: [
    {
      id: 'tiger-cross',
      name: 'Tiger Cross',
      type: 'Bush, striped',
      resistances: ['cucumber-mosaic-virus'],
      agm: true,
      notes: 'Early. Young fruits make good courgettes.',
    },
    {
      id: 'badger-cross',
      name: 'Badger Cross',
      type: 'Bush, striped',
      resistances: ['cucumber-mosaic-virus'],
      agm: true,
    },
    {
      id: 'long-green-bush',
      name: 'Long Green Bush',
      type: 'Bush, striped',
      daysToMaturity: [60, 80],
    },
    {
      id: 'bush-baby',
      name: 'Bush Baby',
      type: 'Compact, small fruits',
      overrides: {
        spacing: {
          inRowCm: 75,
          betweenRowCm: 90,
        },
        height: {
          cm: 40,
          needsSupport: false,
        },
      },
      agm: true,
    },
    {
      id: 'vegetable-spaghetti',
      name: 'Vegetable Spaghetti',
      type: 'Trailing',
      daysToMaturity: [84, 105],
      overrides: {
        spacing: {
          inRowCm: 120,
          betweenRowCm: 150,
        },
      },
      notes: 'Boiled whole, the flesh comes out in strands.',
    },
  ],
  notes:
    'One or two plants are plenty. Leave three or four fruits on each if you want big ones, and pick small if you would rather have more.',
  sources: [
    'https://www.rhs.org.uk/vegetables/marrow/grow-your-own',
    'https://www.kingsseeds.com/12808-Marrow-Tiger-Cross-F1',
    'https://www.kingsseeds.com/12803-Marrow-Long-Green-Bush-4',
    'https://www.kingsseeds.com/12809-Marrow-Bush-Baby',
    'https://www.kingsseeds.com/85019-Vegetable-Spaghetti',
  ],
  quality: 'reviewed',
} satisfies Crop;
