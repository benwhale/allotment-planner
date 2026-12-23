import type { Crop } from '../../domain/types';

export default {
  id: 'kohlrabi',
  name: 'Kohlrabi',
  aliases: ['kohl rabi', 'turnip cabbage', 'german turnip'],
  binomial: 'Brassica oleracea (Gongylodes Group)',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'brassica',
  colour: '#A9C58B',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow where it will grow',
      anchor: 'last-frost',
      sowWeeks: [-4, 11],
      depthCm: 1.5,
      germinationDays: [5, 10],
      minSoilTempC: 10,
      lastSowDate: '07-31',
      frostShift: 'with-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-8, 0],
      depthCm: 1.5,
      germinationDays: [4, 8],
      weeksToTransplant: 4,
      hardenOffDays: 7,
      plantOutWeeks: [-4, 5],
      frostShift: 'with-frost',
    },
    {
      id: 'plants',
      label: 'Buy young plants',
      anchor: 'last-frost',
      sowWeeks: [-3, 6],
      frostShift: 'with-frost',
      daysToMaturity: [35, 55],
    },
  ],
  daysToMaturity: [55, 85],
  maturityFrom: 'sow',
  harvest: {
    style: 'once',
    durationDays: 21,
    readyWhen:
      'The swollen stem is between a golf ball and a tennis ball. Bigger ones turn woody, except in varieties bred for size.',
  },
  spacing: {
    inRowCm: 15,
    betweenRowCm: 30,
    blockCm: 25,
  },
  height: {
    cm: 35,
    needsSupport: false,
  },
  spreadCm: 25,
  water: {
    need: 'medium',
    kc: [0.7, 1.05, 0.95],
    stageDays: [15, 25, 30, 10],
    rootDepthCm: 30,
    depletionP: 0.4,
    criticalStages: ['while the stem swells'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [6, 7.5],
  limeBefore: true,
  sun: 'full',
  succession: {
    intervalDays: 21,
    maxSowings: 6,
  },
  goodAfter: ['legume', 'potato-first-early'],
  goodBefore: ['garlic', 'legume', 'solanaceae'],
  problems: [
    {
      problemId: 'clubroot',
      severity: 2,
    },
    {
      problemId: 'cabbage-root-fly',
      severity: 2,
    },
    {
      problemId: 'flea-beetle',
      severity: 2,
    },
    {
      problemId: 'pigeons',
      severity: 2,
    },
    {
      problemId: 'cabbage-caterpillars',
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
      why: 'Keeps out caterpillars, root fly and pigeons',
      fromStage: 'plantOut',
    },
  ],
  care: [
    {
      name: 'Thin to one every 15 cm',
      afterStage: 'sowDirect',
      offsetDays: 25,
      note: 'Do it while they are small. The thinnings are good in a salad.',
    },
  ],
  milestones: [
    {
      key: 'bulbing',
      label: 'The stem starts to swell above the soil',
      daysToFirstHarvest: [14, 25],
    },
  ],
  thermal: {
    baseC: 0,
    gddToMaturity: [0, 0],
  },
  varieties: [
    {
      id: 'kolibri',
      name: 'Kolibri',
      type: 'Purple, F1',
      daysToMaturity: [60, 85],
      agm: true,
    },
    {
      id: 'korist',
      name: 'Korist',
      type: 'Green, F1',
      daysToMaturity: [55, 75],
      resistances: ['downy-mildew'],
      agm: true,
      notes: 'Good for early sowings.',
    },
    {
      id: 'olivia',
      name: 'Olivia',
      type: 'Green, F1',
      agm: true,
      notes: 'Slow to bolt.',
    },
    {
      id: 'kossak',
      name: 'Kossak',
      type: 'Large, F1',
      daysToMaturity: [75, 110],
      overrides: {
        spacing: {
          inRowCm: 30,
          betweenRowCm: 30,
        },
      },
      notes: 'Stays tender at the size of a small melon.',
    },
    {
      id: 'superschmelz',
      name: 'Superschmelz',
      type: 'Giant',
      daysToMaturity: [110, 150],
      overrides: {
        spacing: {
          inRowCm: 45,
          betweenRowCm: 45,
        },
      },
      notes: 'Can grow to several kilos without turning stringy.',
    },
    {
      id: 'purple-delicacy',
      name: 'Purple Delicacy',
      type: 'Purple, hardier',
      daysToMaturity: [65, 90],
      notes: 'Suits later sowings for autumn.',
    },
  ],
  notes: 'Quick, easy and more drought-tolerant than turnips. Sow a short row every three weeks.',
  sources: [
    'https://www.rhs.org.uk/vegetables/kohl-rabi/grow-your-own',
    'https://www.kingsseeds.com/12406-Kohl-Rabi-Korfu-F1',
    'https://www.kingsseeds.com/12408-Kohl-Rabi-Kossak-F1',
    'https://www.kingsseeds.com/12405-Kohl-Rabi-Superschmelz',
    'https://www.kingsseeds.com/12402-Kohl-Rabi-Purple-Delicacy',
  ],
  quality: 'reviewed',
} satisfies Crop;
