import type { Crop } from '../../domain/types';

export default {
  id: 'dahlia',
  name: 'Dahlia',
  aliases: ['dahlias', 'dahlia tubers', 'cut flowers'],
  binomial: 'Dahlia',
  family: 'asteraceae',
  rotationGroup: 'flexible',
  category: 'flower',
  lifecycle: 'annual',
  hardiness: 'tender',
  glyph: 'flower',
  colour: '#B52A5B',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Start tubers or seed indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-9, -4],
      depthCm: 2,
      germinationDays: [10, 24],
      weeksToTransplant: 8,
      hardenOffDays: 14,
      plantOutWeeks: [1.5, 5],
      holdDaysMax: 21,
      frostShift: 'with-frost',
    },
    {
      id: 'tubers',
      label: 'Plant dormant tubers outdoors',
      anchor: 'last-frost',
      sowWeeks: [-4, -1],
      depthCm: 12,
      germinationDays: [24, 40],
      frostShift: 'with-frost',
      daysToMaturity: [90, 115],
    },
    {
      id: 'plants',
      label: 'Buy young plants',
      anchor: 'last-frost',
      sowWeeks: [1.5, 6],
      hardenOffDays: 10,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [50, 75],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 95,
    pickEveryDays: 3,
    keepsDays: 4,
    endsWith: ['frost'],
    readyWhen:
      'The flower is almost fully open and firm behind. Dahlias hardly open any more once cut.',
  },
  spacing: {
    inRowCm: 60,
    betweenRowCm: 70,
  },
  height: {
    cm: 120,
    needsSupport: true,
  },
  supports: ['canes', 'cage'],
  spreadCm: 60,
  water: {
    need: 'medium',
    kc: [0.5, 1.05, 0.95],
    stageDays: [25, 35, 75, 20],
    rootDepthCm: 45,
    depletionP: 0.4,
    criticalStages: ['from first bud to the end of September'],
  },
  feed: 'heavy',
  manure: 'wants',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'slugs-and-snails',
      severity: 3,
    },
    {
      problemId: 'blackfly',
      severity: 2,
    },
    {
      problemId: 'earwigs',
      severity: 2,
    },
    {
      problemId: 'powdery-mildew',
      severity: 1,
    },
    {
      problemId: 'grey-mould',
      severity: 1,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Pinch out the main stem',
      afterStage: 'firstHarvest',
      offsetDays: -35,
      note: 'At about 40 cm tall, just above a pair of leaves.',
    },
    {
      name: 'Stake and tie in',
      afterStage: 'plantOut',
      offsetDays: 0,
      note: 'One strong cane beside each, before the soil hides where a tuber lies. Tie the stems in as they grow. A big clump is steadier with three or four round it and string between them.',
      putsUpSupport: true,
    },
    {
      name: 'Lift or cover the tubers',
      afterStage: 'lastHarvest',
      offsetDays: 7,
      note: 'Once frost blackens the leaves. Cut to about 10 cm and store the tubers dry and frost-free, or leave them under 15 cm of mulch.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'First flower buds',
      daysToFirstHarvest: [18, 30],
    },
    {
      key: 'first-flower',
      label: 'First bud showing colour',
      daysToFirstHarvest: [4, 8],
    },
  ],
  seedLifeYears: [2, 4],
  varieties: [
    {
      id: 'cafe-au-lait',
      name: 'Café au Lait',
      type: 'Dinnerplate, cream',
      overrides: {
        height: {
          cm: 110,
          needsSupport: true,
        },
      },
    },
    {
      id: 'bishop-of-llandaff',
      name: 'Bishop of Llandaff',
      type: 'Dark leaves, red',
      overrides: {
        height: {
          cm: 90,
          needsSupport: true,
        },
      },
    },
    {
      id: 'bishops-children',
      name: "Bishop's Children",
      type: 'From seed, mixed',
      overrides: {
        height: {
          cm: 70,
          needsSupport: false,
        },
      },
    },
    {
      id: 'david-howard',
      name: 'David Howard',
      type: 'Dark leaves, orange',
      overrides: {
        height: {
          cm: 100,
          needsSupport: true,
        },
      },
    },
  ],
  notes:
    'The best value cut flower on an allotment: the more you cut, the more it gives, from July until the frost. Feed with high potash every two weeks once buds show.',
  sources: [
    'https://www.rhs.org.uk/plants/dahlia/growing-guide',
    'https://www.kingsseeds.com/58914-Dahlia-Bishops-Children',
  ],
  quality: 'reviewed',
} satisfies Crop;
