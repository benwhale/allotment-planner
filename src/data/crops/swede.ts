import type { Crop } from '../../domain/types';

export default {
  id: 'swede',
  name: 'Swede',
  aliases: ['rutabaga', 'neep', 'neeps', 'swedish turnip', 'yellow turnip'],
  binomial: 'Brassica napus (Napobrassica Group)',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'biennial',
  hardiness: 'hardy',
  glyph: 'root',
  colour: '#B98B62',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow where it will grow',
      anchor: 'last-frost',
      sowWeeks: [-2, 5],
      depthCm: 2,
      germinationDays: [6, 12],
      minSoilTempC: 7,
      lastSowDate: '06-30',
      frostShift: 'with-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-2, 4],
      depthCm: 2,
      germinationDays: [4, 8],
      weeksToTransplant: 4,
      hardenOffDays: 5,
      plantOutWeeks: [2, 9],
      lastSowDate: '06-30',
      lastPlantDate: '07-15',
      holdDaysMax: 7,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [130, 180],
  maturityFrom: 'sow',
  harvest: {
    style: 'stand',
    durationDays: 90,
    keepsDays: 60,
    endsWith: ['bolting'],
    readyWhen:
      'Roots are 10 to 15 cm across. Lift them as you need them, or use them small from about 5 cm.',
  },
  spacing: {
    inRowCm: 23,
    betweenRowCm: 40,
  },
  height: {
    cm: 45,
    needsSupport: false,
  },
  spreadCm: 30,
  water: {
    need: 'medium',
    kc: [0.7, 1.05, 0.95],
    stageDays: [25, 40, 75, 30],
    rootDepthCm: 40,
    depletionP: 0.5,
    criticalStages: ['July to September, while the roots swell'],
  },
  feed: 'light',
  manure: 'avoid-fresh',
  ph: [6.5, 7.5],
  limeBefore: true,
  sun: 'full',
  goodAfter: ['legume', 'potato-first-early'],
  goodBefore: ['legume', 'solanaceae', 'cucurbit'],
  problems: [
    {
      problemId: 'clubroot',
      severity: 3,
    },
    {
      problemId: 'flea-beetle',
      severity: 2,
    },
    {
      problemId: 'powdery-mildew',
      severity: 2,
    },
    {
      problemId: 'cabbage-root-fly',
      severity: 2,
    },
    {
      problemId: 'pigeons',
      severity: 1,
    },
    {
      problemId: 'downy-mildew',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'mesh',
      why: 'Keeps out flea beetle, root fly and pigeons',
      fromStage: 'sowDirect',
    },
  ],
  care: [
    {
      name: 'Thin in stages',
      afterStage: 'sowDirect',
      offsetDays: 28,
      note: 'To about 23 cm apart in the end. Crowded swedes stay small.',
    },
    {
      name: 'Water in dry spells',
      afterStage: 'firstHarvest',
      offsetDays: -50,
      note: 'Dry roots split later, turn bitter and get mildew.',
    },
  ],
  milestones: [
    {
      key: 'bulbing',
      label: 'The root starts to swell at soil level',
      daysToFirstHarvest: [55, 80],
    },
  ],
  thermal: {
    baseC: 0,
    gddToMaturity: [1980, 2470],
  },
  seedLifeYears: [4, 4],
  varieties: [
    {
      id: 'marian',
      name: 'Marian',
      type: 'Purple top',
      resistances: ['clubroot', 'powdery-mildew'],
      notes: 'Stores well in a frost-free shed.',
    },
    {
      id: 'tweed',
      name: 'Tweed',
      type: 'F1',
      resistances: ['clubroot'],
    },
    {
      id: 'magres',
      name: 'Magres',
      resistances: ['powdery-mildew'],
      agm: true,
    },
    {
      id: 'gowrie',
      name: 'Gowrie',
      agm: true,
    },
    {
      id: 'brora',
      name: 'Brora',
      type: 'Purple top',
      agm: true,
    },
  ],
  notes:
    'Slow, hardy and little work after thinning. Leave them in the ground until Christmas, or later under a layer of straw.',
  sources: [
    'https://www.rhs.org.uk/vegetables/swede/grow-your-own',
    'https://www.kingsseeds.com/14603-Swede-Marian',
    'https://www.kingsseeds.com/14606-Swede-Tweed-F1',
  ],
  quality: 'reviewed',
} satisfies Crop;
