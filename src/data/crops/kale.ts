import type { Crop } from '../../domain/types';

export default {
  id: 'kale',
  name: 'Kale',
  aliases: ['curly kale', 'borecole', 'red russian kale', 'purple kale', 'baby kale'],
  binomial: 'Brassica oleracea (Acephala Group)',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'biennial',
  hardiness: 'hardy',
  glyph: 'brassica',
  colour: '#5B8C5A',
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
      harvestDates: ['09-01', '04-15'],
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
      harvestDates: ['09-01', '04-15'],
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
    durationDays: 200,
    readyWhen:
      'Lower leaves are as long as your hand. Take two or three from each plant and leave the top to keep growing.',
  },
  spacing: {
    inRowCm: 45,
    betweenRowCm: 45,
  },
  height: {
    cm: 75,
    needsSupport: false,
  },
  spreadCm: 45,
  water: {
    need: 'medium',
    kc: [0.7, 1, 0.95],
    stageDays: [25, 35, 150, 40],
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
      severity: 3,
    },
    {
      problemId: 'cabbage-caterpillars',
      severity: 2,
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
      name: 'Firm in before the gales',
      afterStage: 'plantOut',
      offsetDays: 90,
      note: 'Tread round the stems, and stake the tall kinds.',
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
      id: 'dwarf-green-curled',
      name: 'Dwarf Green Curled',
      type: 'Curly, compact',
      overrides: {
        height: {
          cm: 55,
          needsSupport: false,
        },
      },
      notes: 'Stands hard weather and needs no stake.',
    },
    {
      id: 'red-russian',
      name: 'Red Russian',
      type: 'Flat, tender leaves',
      notes: 'Good young in salads. Less hardy than the curly kinds.',
    },
    {
      id: 'redbor',
      name: 'Redbor',
      type: 'Curly, purple, F1',
      overrides: {
        height: {
          cm: 90,
          needsSupport: true,
        },
      },
      agm: true,
    },
    {
      id: 'reflex',
      name: 'Reflex',
      type: 'Curly, F1',
      agm: true,
      notes: 'Picks over a long season.',
    },
    {
      id: 'starbor',
      name: 'Starbor',
      type: 'Curly, compact, F1',
      overrides: {
        height: {
          cm: 50,
          needsSupport: false,
        },
      },
      agm: true,
    },
    {
      id: 'winterbor',
      name: 'Winterbor',
      type: 'Curly, very hardy, F1',
      harvestDates: ['10-01', '03-15'],
    },
    {
      id: 'cottagers-kale',
      name: "Cottager's Kale",
      type: 'Tall, late',
      harvestDates: ['10-01', '04-30'],
      notes: 'Leaves in winter, then a flush of shoots in spring.',
    },
  ],
  notes:
    'The easiest of the family. It is less fussy about soil than cabbage and copes better with clubroot and cold.',
  sources: [
    'https://www.rhs.org.uk/vegetables/kale/grow-your-own',
    'https://www.kingsseeds.com/10602-Borecole-Dwarf-Green-Curled-Award-of-Garden-Merit',
    'https://www.kingsseeds.com/10608-Borecole-Red-Russian-Award-of-Garden-Merit',
    'https://www.kingsseeds.com/10604-Borecole-Winterbor-F1-Award-of-Garden-Merit',
    'https://www.kingsseeds.com/10612-Kale-Cottagers',
  ],
  quality: 'reviewed',
} satisfies Crop;
