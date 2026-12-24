import type { Crop } from '../../domain/types';

export default {
  id: 'basil',
  name: 'Basil',
  aliases: ['sweet basil', 'genovese basil', 'thai basil', 'greek basil'],
  binomial: 'Ocimum basilicum',
  family: 'lamiaceae',
  rotationGroup: 'flexible',
  category: 'herb',
  lifecycle: 'annual',
  hardiness: 'tender',
  glyph: 'herb',
  colour: '#4C9A3F',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-9, 3],
      depthCm: 0.6,
      germinationDays: [5, 12],
      weeksToTransplant: 7,
      hardenOffDays: 14,
      plantOutWeeks: [2.5, 9],
      minSoilTempC: 14,
      lastPlantDate: '07-25',
      holdDaysMax: 14,
      frostShift: 'with-frost',
    },
    {
      id: 'plants',
      label: 'Buy young plants',
      anchor: 'last-frost',
      sowWeeks: [2.5, 8],
      hardenOffDays: 10,
      minSoilTempC: 14,
      lastPlantDate: '07-25',
      frostShift: 'with-frost',
      daysToMaturity: [21, 35],
    },
  ],
  daysToMaturity: [91, 112],
  maturityFrom: 'sow',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 75,
    pickEveryDays: 10,
    keepsDays: 7,
    endsWith: ['frost'],
    readyWhen:
      'About 15 cm tall. Pinch shoots just above a pair of leaves, so two grow in place of one.',
  },
  spacing: {
    inRowCm: 20,
    betweenRowCm: 25,
    blockCm: 20,
  },
  height: {
    cm: 40,
    needsSupport: false,
  },
  spreadCm: 20,
  water: {
    need: 'medium',
    kc: [0.6, 1, 0.9],
    stageDays: [20, 30, 50, 10],
    rootDepthCm: 30,
    depletionP: 0.35,
    criticalStages: ['hot days, and always in the morning'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: ['legume', 'lettuce-loose-leaf'],
  goodBefore: ['legume', 'garlic'],
  problems: [
    {
      problemId: 'slugs-and-snails',
      severity: 3,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
    {
      problemId: 'grey-mould',
      severity: 1,
    },
    {
      problemId: 'downy-mildew',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'cloche',
      why: 'Outdoors it sulks in wind and cold nights',
      fromStage: 'plantOut',
    },
  ],
  care: [
    {
      name: 'Pinch out the tips',
      afterStage: 'plantOut',
      offsetDays: 7,
      note: 'At about 15 cm tall, and again whenever flower buds show.',
    },
  ],
  milestones: [
    {
      key: 'true-leaves',
      label: 'Three pairs of leaves',
      daysToFirstHarvest: [14, 24],
    },
    {
      key: 'bolting',
      label: 'Flower spikes forming',
      daysToFirstHarvest: [0, 0],
      note: 'Pinch them out to keep the leaves coming.',
    },
  ],
  seedLifeYears: [3, 4],
  varieties: [
    {
      id: 'classic-italian',
      name: 'Classic Italian',
      type: 'Large leaves',
      notes: 'The one for pesto.',
    },
    {
      id: 'aroma-2',
      name: 'Aroma 2',
      type: 'Large leaves',
      agm: true,
    },
    {
      id: 'greek',
      name: 'Greek',
      type: 'Tiny leaves, compact',
      overrides: {
        height: {
          cm: 25,
          needsSupport: false,
        },
      },
      notes: 'A neat dome that copes best with the outdoors.',
    },
    {
      id: 'mrs-burns-lemon',
      name: "Mrs Burns' Lemon",
      type: 'Lemon scent',
      agm: true,
    },
    {
      id: 'purple-ruffles',
      name: 'Purple Ruffles',
      type: 'Purple leaves',
    },
  ],
  notes:
    'Wait until nights stay above 10 °C before planting out. It does best under glass beside tomatoes, or against a warm wall. Water in the morning, never at night.',
  sources: [
    'https://www.rhs.org.uk/herbs/basil/grow-your-own',
    'https://www.kingsseeds.com/80205-Herb-Basil-Classic-Italian',
    'https://www.kingsseeds.com/80249-Herb-Basil-Greek-Annual',
  ],
  quality: 'reviewed',
} satisfies Crop;
