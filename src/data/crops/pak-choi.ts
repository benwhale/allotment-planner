import type { Crop } from '../../domain/types';

export default {
  id: 'pak-choi',
  name: 'Pak choi',
  aliases: ['bok choy', 'pak choy', 'pac choi', 'tatsoi', 'choy sum', 'oriental greens'],
  binomial: 'Brassica rapa (Chinensis Group)',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'half-hardy',
  glyph: 'salad',
  colour: '#8DB57A',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow where it will grow',
      anchor: 'last-frost',
      sowWeeks: [0, 14],
      depthCm: 2,
      germinationDays: [4, 8],
      minSoilTempC: 10,
      lastSowDate: '08-20',
      frostShift: 'with-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-4, 12],
      depthCm: 1.5,
      germinationDays: [3, 7],
      weeksToTransplant: 4,
      hardenOffDays: 7,
      plantOutWeeks: [0, 16],
      lastSowDate: '08-15',
      lastPlantDate: '09-07',
      holdDaysMax: 7,
      frostShift: 'with-frost',
      daysToMaturity: [52, 75],
    },
  ],
  daysToMaturity: [45, 70],
  maturityFrom: 'sow',
  harvest: {
    style: 'once',
    durationDays: 12,
    keepsDays: 7,
    endsWith: ['bolting', 'frost'],
    readyWhen:
      'The base is plump and the leaves still upright. Cut whole heads, or take baby leaves from about 30 days.',
  },
  spacing: {
    inRowCm: 25,
    betweenRowCm: 30,
  },
  height: {
    cm: 35,
    needsSupport: false,
  },
  spreadCm: 25,
  water: {
    need: 'high',
    kc: [0.7, 1.05, 0.95],
    stageDays: [12, 18, 25, 10],
    rootDepthCm: 25,
    depletionP: 0.3,
    criticalStages: ['throughout, because dry plants run to flower'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'part',
  succession: {
    intervalDays: 21,
    maxSowings: 5,
  },
  goodAfter: ['legume', 'potato-first-early', 'garlic'],
  goodBefore: ['legume', 'garlic'],
  problems: [
    {
      problemId: 'flea-beetle',
      severity: 3,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 3,
    },
    {
      problemId: 'bolting',
      severity: 3,
    },
    {
      problemId: 'cabbage-caterpillars',
      severity: 2,
    },
    {
      problemId: 'cabbage-root-fly',
      severity: 1,
    },
    {
      problemId: 'clubroot',
      severity: 2,
    },
  ],
  protection: [
    {
      type: 'mesh',
      why: 'Keeps out flea beetle and caterpillars',
      fromStage: 'sowDirect',
    },
  ],
  care: [
    {
      name: 'Thin or crop as baby leaves',
      afterStage: 'sowDirect',
      offsetDays: 25,
      note: 'Leave one every 25 cm for full heads.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'Leaf bases thicken and overlap',
      daysToFirstHarvest: [10, 18],
    },
    {
      key: 'bolting',
      label: 'A flower stalk in the middle',
      daysToFirstHarvest: [0, 0],
      note: 'Cut it now. The shoots are good to eat.',
    },
  ],
  thermal: {
    baseC: 4,
    gddToMaturity: [520, 830],
  },
  seedLifeYears: [3, 3],
  varieties: [
    {
      id: 'joi-choi',
      name: 'Joi Choi',
      type: 'White stems, F1',
      daysToMaturity: [45, 60],
    },
    {
      id: 'summer-breeze',
      name: 'Summer Breeze',
      type: 'Green stems',
      agm: true,
      notes: 'Good resistance to bolting.',
    },
    {
      id: 'glacier',
      name: 'Glacier',
      type: 'White stems',
      agm: true,
      notes: 'Good resistance to bolting.',
    },
    {
      id: 'red-choi',
      name: 'Red Choi',
      type: 'Purple leaves, F1',
      agm: true,
    },
    {
      id: 'canton-dwarf',
      name: 'Canton Dwarf',
      type: 'Small, white stems',
      daysToMaturity: [40, 60],
      overrides: {
        spacing: {
          inRowCm: 15,
          betweenRowCm: 25,
        },
      },
    },
  ],
  notes:
    'July and August sowings after early potatoes are the most reliable. Cold nights or dry soil in spring make it flower.',
  sources: [
    'https://www.rhs.org.uk/vegetables/pak-choi/grow-your-own',
    'https://www.kingsseeds.com/85001-pak-choi-joi-choi-f1',
    'https://www.kingsseeds.com/31204-pak-choi-canton-dwarf',
    'https://www.kingsseeds.com/85003-pak-choi-red-f1',
  ],
  quality: 'reviewed',
} satisfies Crop;
