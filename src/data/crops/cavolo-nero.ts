import type { Crop } from '../../domain/types';

export default {
  id: 'cavolo-nero',
  name: 'Cavolo nero',
  aliases: ['black kale', 'tuscan kale', 'lacinato', 'dinosaur kale', 'palm kale', 'italian kale'],
  binomial: 'Brassica oleracea (Acephala Group)',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'biennial',
  hardiness: 'hardy',
  glyph: 'brassica',
  colour: '#33524A',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-8, 6],
      depthCm: 1,
      germinationDays: [5, 10],
      weeksToTransplant: 6,
      hardenOffDays: 7,
      plantOutWeeks: [-2, 12],
      lastSowDate: '06-30',
      frostShift: 'with-frost',
      harvestDates: ['09-01', '02-28'],
    },
    {
      id: 'direct-sow',
      label: 'Sow in a seedbed, plant out',
      anchor: 'last-frost',
      sowWeeks: [-6, 6],
      depthCm: 1,
      germinationDays: [5, 12],
      weeksToTransplant: 7,
      plantOutWeeks: [1, 13],
      minSoilTempC: 7,
      lastSowDate: '06-30',
      frostShift: 'with-frost',
      harvestDates: ['09-01', '02-28'],
    },
    {
      id: 'plants',
      label: 'Buy young plants',
      anchor: 'last-frost',
      sowWeeks: [0, 12],
      frostShift: 'with-frost',
      daysToMaturity: [50, 80],
    },
  ],
  daysToMaturity: [90, 130],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 160,
    readyWhen:
      'Leaves are 20 cm or longer. Pull the lowest few off each plant and keep the crown growing.',
  },
  spacing: {
    inRowCm: 45,
    betweenRowCm: 50,
  },
  height: {
    cm: 90,
    needsSupport: true,
  },
  spreadCm: 45,
  water: {
    need: 'medium',
    kc: [0.7, 1, 0.95],
    stageDays: [25, 35, 130, 30],
    rootDepthCm: 40,
    depletionP: 0.45,
    criticalStages: ['the first weeks after planting out'],
  },
  feed: 'moderate',
  manure: 'wants',
  ph: [6, 7.5],
  limeBefore: true,
  sun: 'full',
  goodAfter: ['legume', 'potato-first-early', 'garlic'],
  goodBefore: ['cucurbit', 'sweetcorn', 'solanaceae'],
  problems: [
    {
      problemId: 'pigeons',
      severity: 2,
    },
    {
      problemId: 'cabbage-caterpillars',
      severity: 3,
    },
    {
      problemId: 'cabbage-whitefly',
      severity: 2,
    },
    {
      problemId: 'clubroot',
      severity: 2,
    },
    {
      problemId: 'cabbage-root-fly',
      severity: 1,
    },
    {
      problemId: 'flea-beetle',
      severity: 1,
    },
    {
      problemId: 'aphids',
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
      type: 'netting',
      why: 'Pigeons strip the leaves in winter',
    },
  ],
  care: [
    {
      name: 'Stake and firm in',
      afterStage: 'plantOut',
      offsetDays: 90,
      note: 'It grows tall and top-heavy, so tie it before the gales.',
    },
  ],
  milestones: [
    {
      key: 'cropping-slowing',
      label: 'Flower shoots at the top',
      daysToFirstHarvest: [0, 0],
      note: 'Eat the shoots like sprouting broccoli, then clear the plant.',
    },
  ],
  varieties: [
    {
      id: 'nero-di-toscana',
      name: 'Nero di Toscana',
      type: 'Traditional Italian',
      notes: 'The usual packet. Long, dark, puckered leaves.',
    },
    {
      id: 'black-magic',
      name: 'Black Magic',
      type: 'Compact',
      agm: true,
    },
    {
      id: 'yurok',
      name: 'Yurok',
      type: 'Compact, F1',
      agm: true,
    },
  ],
  notes:
    'Treat it like kale. It is a little less hardy than the curly kinds, so pick more heavily before the new year.',
  sources: [
    'https://www.rhs.org.uk/vegetables/kale/grow-your-own',
    'https://www.kingsseeds.com/10606-Borecole-Nero-Di-Toscana',
  ],
  quality: 'reviewed',
} satisfies Crop;
