import type { Crop } from '../../domain/types';

export default {
  id: 'sweet-pepper',
  name: 'Sweet pepper',
  aliases: ['sweet peppers', 'peppers', 'bell pepper', 'capsicum', 'romano pepper', 'pimento'],
  binomial: 'Capsicum annuum',
  family: 'solanaceae',
  rotationGroup: 'flexible',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'tender',
  glyph: 'tomato',
  colour: '#D8442C',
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
  daysToMaturity: [70, 105],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 65,
    pickEveryDays: 7,
    keepsDays: 14,
    endsWith: ['frost'],
    readyWhen:
      'Full size, firm and glossy. Pick green for more fruit, or leave about a month longer for red and sweet.',
  },
  spacing: {
    inRowCm: 40,
    betweenRowCm: 45,
  },
  height: {
    cm: 70,
    needsSupport: true,
  },
  spreadCm: 40,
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
      problemId: 'aphids',
      severity: 3,
    },
    {
      problemId: 'glasshouse-red-spider-mite',
      severity: 2,
    },
    {
      problemId: 'blossom-end-rot',
      severity: 2,
    },
    {
      problemId: 'glasshouse-whitefly',
      severity: 1,
    },
    {
      problemId: 'grey-mould',
      severity: 1,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 1,
    },
    { problemId: 'damping-off', severity: 1 },
    { problemId: 'sun-scorch', severity: 1 },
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
      name: 'Stake and tie in',
      afterStage: 'plantOut',
      offsetDays: 25,
      note: 'Laden branches snap easily.',
    },
    {
      name: 'Start a high-potash feed',
      afterStage: 'plantOut',
      offsetDays: 35,
      note: 'When the first fruits set, then every week or two.',
    },
  ],
  milestones: [
    {
      key: 'first-flower',
      label: 'First flowers open',
      daysToFirstHarvest: [50, 70],
      note: 'Pinch out the very first flower so the plant grows bigger before it fruits.',
    },
    {
      key: 'fruit-set',
      label: 'First fruits behind the flowers',
      daysToFirstHarvest: [38, 52],
      gddToFirstHarvest: [347, 396],
      note: 'Another four weeks or so takes them from green to red.',
    },
    {
      key: 'colouring',
      label: 'First fruit changing colour',
      daysToFirstHarvest: [0, 0],
    },
  ],
  thermal: {
    baseC: 11.1,
    capC: 37.8,
    gddToMaturity: [340, 490],
  },
  seedLifeYears: [2, 3],
  varieties: [
    {
      id: 'redskin',
      name: 'Redskin',
      type: 'Bell, compact',
      overrides: {
        height: {
          cm: 45,
          needsSupport: false,
        },
      },
      agm: true,
      notes: 'Small enough for a pot.',
    },
    {
      id: 'mohawk',
      name: 'Mohawk',
      type: 'Bell, orange, compact',
      overrides: {
        height: {
          cm: 45,
          needsSupport: false,
        },
      },
      agm: true,
    },
    {
      id: 'corno-di-toro-rosso',
      name: 'Corno di Toro Rosso',
      type: 'Long, pointed',
      agm: true,
      notes: 'Sweet, thin-skinned and one of the best without heat.',
    },
    {
      id: 'beauty-bell',
      name: 'Beauty Bell',
      type: 'Bell, red',
    },
    {
      id: 'snackbite',
      name: 'Snackbite',
      type: 'Mini',
      daysToMaturity: [65, 95],
    },
    {
      id: 'friggitello',
      name: 'Friggitello',
      type: 'Small, pointed',
      daysToMaturity: [60, 90],
      agm: true,
      notes: 'Pick green and fry whole.',
    },
  ],
  notes:
    'Best in a greenhouse, tunnel or large cloche. Outdoors it needs the hottest spot on the plot and a good summer. Wait until nights stay above 12 °C before planting out.',
  sources: [
    'https://www.rhs.org.uk/vegetables/peppers/grow-your-own',
    'https://www.kingsseeds.com/13609-pepper-sweet-redskin-f1',
    'https://www.kingsseeds.com/13606-pepper-sweet-beauty-bell-f1',
    'https://www.kingsseeds.com/13638-sweet-pepper-snackbite-f1',
  ],
  quality: 'reviewed',
} satisfies Crop;
