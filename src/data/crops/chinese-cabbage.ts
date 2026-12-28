import type { Crop } from '../../domain/types';

export default {
  id: 'chinese-cabbage',
  name: 'Chinese cabbage',
  aliases: ['chinese leaves', 'napa cabbage', 'nappa cabbage', 'wong bok'],
  binomial: 'Brassica rapa (Pekinensis Group)',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'half-hardy',
  glyph: 'salad',
  colour: '#B7CC86',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow where it will grow',
      anchor: 'last-frost',
      sowWeeks: [5, 12],
      depthCm: 1.5,
      germinationDays: [4, 8],
      minSoilTempC: 10,
      lastSowDate: '08-05',
      frostShift: 'with-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [2, 11],
      depthCm: 1.5,
      germinationDays: [3, 7],
      weeksToTransplant: 4,
      hardenOffDays: 5,
      plantOutWeeks: [6, 15],
      lastSowDate: '08-05',
      lastPlantDate: '08-31',
      holdDaysMax: 5,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [70, 105],
  maturityFrom: 'sow',
  harvest: {
    style: 'once',
    durationDays: 21,
    keepsDays: 14,
    endsWith: ['bolting', 'frost'],
    readyWhen: 'The head feels firm when you press the top. Cut it before the first hard frost.',
  },
  spacing: {
    inRowCm: 35,
    betweenRowCm: 40,
  },
  height: {
    cm: 40,
    needsSupport: false,
  },
  spreadCm: 35,
  water: {
    need: 'high',
    kc: [0.7, 1.05, 0.95],
    stageDays: [15, 25, 40, 15],
    rootDepthCm: 30,
    depletionP: 0.3,
    criticalStages: ['throughout, because dry plants run to flower'],
  },
  feed: 'moderate',
  manure: 'wants',
  ph: [6.5, 7.5],
  limeBefore: true,
  sun: 'full',
  goodAfter: ['legume', 'potato-first-early', 'garlic'],
  goodBefore: ['legume', 'garlic', 'solanaceae'],
  problems: [
    {
      problemId: 'flea-beetle',
      severity: 2,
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
      problemId: 'clubroot',
      severity: 3,
    },
    {
      problemId: 'cabbage-root-fly',
      severity: 2,
    },
  ],
  protection: [
    {
      type: 'mesh',
      why: 'Keeps out flea beetle, root fly and caterpillars',
      fromStage: 'sowDirect',
    },
  ],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 21,
      note: 'To about 35 cm apart for full heads, or 15 cm for baby leaves. Eat the thinnings.',
    },
    {
      name: 'Tie the leaves up',
      afterStage: 'firstHarvest',
      offsetDays: -14,
      note: 'A loop of soft string round the head keeps it clean and pale.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'Middle leaves fold in and a head starts',
      daysToFirstHarvest: [18, 30],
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
    gddToMaturity: [840, 1120],
  },
  seedLifeYears: [3, 4],
  varieties: [
    {
      id: 'yuki',
      name: 'Yuki',
      type: 'Barrel-shaped, F1',
      daysToMaturity: [80, 105],
      agm: true,
    },
  ],
  notes:
    'Sow after midsummer. Long days, cold nights and dry soil all make it flower before it hearts.',
  sources: [
    'https://www.rhs.org.uk/vegetables/chinese-cabbage/grow-your-own',
    'https://www.kingsseeds.com/85005-chinese-cabbage-yuki',
  ],
  quality: 'reviewed',
} satisfies Crop;
