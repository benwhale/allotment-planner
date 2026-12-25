import type { Crop } from '../../domain/types';

export default {
  id: 'aubergine',
  name: 'Aubergine',
  aliases: ['aubergines', 'eggplant', 'brinjal'],
  binomial: 'Solanum melongena',
  family: 'solanaceae',
  rotationGroup: 'flexible',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'tender',
  glyph: 'tomato',
  colour: '#4B2A55',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-10, -6],
      depthCm: 0.5,
      germinationDays: [8, 21],
      weeksToTransplant: 10,
      hardenOffDays: 14,
      plantOutWeeks: [1.5, 4.5],
      minSoilTempC: 14,
      lastPlantWeeks: -17,
      holdDaysMax: 18,
      frostShift: 'with-frost',
    },
    {
      id: 'plants',
      label: 'Buy young plants',
      anchor: 'last-frost',
      sowWeeks: [1.5, 5],
      hardenOffDays: 10,
      minSoilTempC: 14,
      lastPlantWeeks: -17,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [75, 105],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 60,
    pickEveryDays: 7,
    keepsDays: 10,
    endsWith: ['frost'],
    readyWhen:
      'Skin is glossy and springs back when pressed. Dull skin means it has gone over and turned bitter.',
  },
  spacing: {
    inRowCm: 60,
    betweenRowCm: 60,
  },
  height: {
    cm: 75,
    needsSupport: true,
  },
  supports: ['canes'],
  spreadCm: 55,
  water: {
    need: 'medium',
    kc: [0.6, 1.05, 0.9],
    stageDays: [30, 40, 65, 20],
    rootDepthCm: 50,
    depletionP: 0.3,
    criticalStages: ['flowering', 'while the fruit swells'],
  },
  feed: 'heavy',
  manure: 'wants',
  ph: [6, 7],
  sun: 'full',
  goodAfter: ['legume', 'lettuce-loose-leaf'],
  goodBefore: ['garlic', 'broad-bean'],
  problems: [
    {
      problemId: 'glasshouse-red-spider-mite',
      severity: 3,
    },
    {
      problemId: 'aphids',
      severity: 3,
    },
    {
      problemId: 'glasshouse-whitefly',
      severity: 2,
    },
    {
      problemId: 'grey-mould',
      severity: 1,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 1,
    },
    {
      problemId: 'verticillium-wilt',
      severity: 1,
    },
    { problemId: 'damping-off', severity: 1 },
    { problemId: 'blossom-end-rot', severity: 1 },
  ],
  protection: [
    {
      type: 'cloche',
      why: 'Outdoors they need every bit of extra warmth',
      fromStage: 'plantOut',
    },
  ],
  care: [
    {
      name: 'Pinch out the growing tip',
      afterStage: 'plantOut',
      offsetDays: 20,
      note: 'At about 30 cm tall, for a bushy plant.',
    },
    {
      name: 'Start a high-potash feed',
      afterStage: 'plantOut',
      offsetDays: 35,
      note: 'When the first fruits set, then every week or two.',
    },
    {
      name: 'Leave five or six fruits',
      afterStage: 'plantOut',
      offsetDays: 60,
      note: 'Take off later flowers, so the ones you keep reach a good size.',
    },
  ],
  milestones: [
    {
      key: 'first-flower',
      label: 'First flowers open',
      daysToFirstHarvest: [40, 60],
      note: 'Tap or mist the flowers on warm days to help them set.',
    },
    {
      key: 'fruit-set',
      label: 'First fruits the size of a walnut',
      daysToFirstHarvest: [21, 35],
    },
  ],
  thermal: {
    baseC: 10,
    capC: 37.8,
    gddToMaturity: [450, 600],
  },
  seedLifeYears: [4, 4],
  varieties: [
    {
      id: 'bonica',
      name: 'Bonica',
      type: 'Large, dark',
      agm: true,
      notes: 'Early and reliable.',
    },
    {
      id: 'moneymaker',
      name: 'Moneymaker',
      type: 'Long, dark',
      daysToMaturity: [70, 100],
      notes: 'Also early. Not the tomato of the same name.',
    },
    {
      id: 'long-purple',
      name: 'Long Purple',
      type: 'Long, dark',
    },
    {
      id: 'galine',
      name: 'Galine',
      type: 'Small, dark, compact',
      overrides: {
        height: {
          cm: 60,
          needsSupport: false,
        },
      },
      agm: true,
    },
    {
      id: 'kaberi',
      name: 'Kaberi',
      type: 'Small, compact',
      daysToMaturity: [68, 98],
      overrides: {
        height: {
          cm: 60,
          needsSupport: false,
        },
      },
      agm: true,
    },
    {
      id: 'clara',
      name: 'Clara',
      type: 'White',
      daysToMaturity: [70, 100],
      agm: true,
    },
  ],
  notes:
    'The neediest of the tomato family. Treat it as a greenhouse or tunnel crop unless your plot is very warm and sheltered. It wants at least five months from sowing.',
  sources: [
    'https://www.rhs.org.uk/vegetables/aubergines/grow-your-own',
    'https://www.kingsseeds.com/10403-Aubergine-Moneymaker-F1-Solanum-melongena',
    'https://www.kingsseeds.com/10401-Aubergine-Long-Purple-Solanuum-melongena',
    'https://www.kingsseeds.com/10408-Aubergine-Clara-F1',
  ],
  quality: 'reviewed',
} satisfies Crop;
