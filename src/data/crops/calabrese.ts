import type { Crop } from '../../domain/types';

export default {
  id: 'calabrese',
  name: 'Calabrese',
  aliases: ['broccoli', 'green broccoli', 'summer broccoli', 'supermarket broccoli'],
  binomial: 'Brassica oleracea (Italica Group)',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'brassica',
  colour: '#4E8A5E',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-11, -3],
      depthCm: 2,
      germinationDays: [5, 10],
      weeksToTransplant: 5,
      hardenOffDays: 10,
      plantOutWeeks: [-6, 2],
      frostShift: 'with-frost',
    },
    {
      id: 'direct-sow',
      label: 'Sow where it will grow',
      anchor: 'last-frost',
      sowWeeks: [-3, 7],
      depthCm: 2,
      germinationDays: [5, 12],
      minSoilTempC: 7,
      lastSowDate: '07-10',
      frostShift: 'with-frost',
    },
    {
      id: 'plants',
      label: 'Buy young plants',
      anchor: 'last-frost',
      sowWeeks: [-5, 6],
      frostShift: 'with-frost',
      daysToMaturity: [60, 85],
    },
  ],
  daysToMaturity: [90, 125],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 45,
    readyWhen:
      'The head is 10 to 15 cm across, firm and tight. Cut it before any yellow shows, then leave the stump for side shoots.',
  },
  spacing: {
    inRowCm: 40,
    betweenRowCm: 45,
  },
  height: {
    cm: 60,
    needsSupport: false,
  },
  spreadCm: 45,
  water: {
    need: 'high',
    kc: [0.7, 1.05, 0.95],
    stageDays: [25, 35, 45, 30],
    rootDepthCm: 40,
    depletionP: 0.45,
    criticalStages: ['the first weeks after planting out', 'while the head swells'],
  },
  feed: 'heavy',
  manure: 'wants',
  ph: [6.5, 7.5],
  limeBefore: true,
  sun: 'full',
  succession: {
    intervalDays: 28,
    maxSowings: 4,
  },
  goodAfter: ['legume', 'potato-first-early'],
  goodBefore: ['garlic', 'solanaceae'],
  problems: [
    {
      problemId: 'pigeons',
      severity: 3,
    },
    {
      problemId: 'cabbage-caterpillars',
      severity: 3,
    },
    {
      problemId: 'clubroot',
      severity: 3,
    },
    {
      problemId: 'cabbage-root-fly',
      severity: 3,
    },
    {
      problemId: 'bolting',
      severity: 2,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 2,
    },
    {
      problemId: 'cabbage-whitefly',
      severity: 1,
    },
    {
      problemId: 'flea-beetle',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'mesh',
      why: 'Keeps out caterpillars, root fly and pigeons',
      fromStage: 'plantOut',
    },
    {
      type: 'collar',
      why: 'A disc round the stem stops cabbage root fly laying beside it',
      fromStage: 'plantOut',
    },
  ],
  care: [
    {
      name: 'Feed as the head forms',
      afterStage: 'firstHarvest',
      offsetDays: -21,
      note: 'A nitrogen-rich feed now, and again once the main head is cut, brings more side shoots.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'A button of head can be felt in the middle',
      daysToFirstHarvest: [18, 25],
      note: 'It is about 1 cm across. Water well from now on.',
    },
    {
      key: 'cropping-slowing',
      label: 'Side shoots thin, buds opening yellow',
      daysToFirstHarvest: [0, 0],
    },
  ],
  thermal: {
    baseC: 0,
    gddToMaturity: [0, 0],
  },
  varieties: [
    {
      id: 'green-magic',
      name: 'Green Magic',
      type: 'Early, F1',
      daysToMaturity: [90, 115],
      agm: true,
      notes: 'Dense heads, then plenty of side shoots.',
    },
    {
      id: 'ironman',
      name: 'Ironman',
      type: 'F1',
      daysToMaturity: [110, 125],
      agm: true,
    },
    {
      id: 'marathon',
      name: 'Marathon',
      type: 'Later, F1',
      daysToMaturity: [105, 130],
      agm: true,
      notes: 'Slow to run to seed, so it suits later sowings.',
    },
    {
      id: 'kabuki',
      name: 'Kabuki',
      type: 'Compact, F1',
      overrides: {
        spacing: {
          inRowCm: 30,
          betweenRowCm: 40,
        },
      },
      agm: true,
    },
    {
      id: 'belstar',
      name: 'Belstar',
      type: 'F1',
      agm: true,
    },
    {
      id: 'monclano',
      name: 'Monclano',
      type: 'F1',
      daysToMaturity: [105, 120],
      resistances: ['clubroot'],
    },
    {
      id: 'green-sprouting',
      name: 'Green Sprouting',
      type: 'Traditional',
      notes: 'Many small spears and no single big head.',
    },
  ],
  notes:
    'A check in growth gives tiny heads, so plant it young and never let it dry out. From May it is best sown where it will grow.',
  sources: [
    'https://www.rhs.org.uk/vegetables/calabrese/grow-your-own',
    'https://www.kingsseeds.com/11010-Calabrese-Green-Magic-F1',
    'https://www.kingsseeds.com/11012-Calabrese-Ironman-F1-AGM',
    'https://www.kingsseeds.com/11008-calabrese-marathon-f1',
    'https://www.kingsseeds.com/11011-Calabrese-Monclano-F1',
    'https://www.kingsseeds.com/11001-Calabrese-Green-Sprouting',
  ],
  quality: 'reviewed',
} satisfies Crop;
