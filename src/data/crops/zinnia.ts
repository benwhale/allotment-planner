import type { Crop } from '../../domain/types';

export default {
  id: 'zinnia',
  name: 'Zinnia',
  aliases: ['zinnias', 'cut flowers'],
  binomial: 'Zinnia elegans',
  family: 'asteraceae',
  rotationGroup: 'flexible',
  category: 'flower',
  lifecycle: 'annual',
  hardiness: 'tender',
  glyph: 'flower',
  colour: '#D8385E',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-3, 1],
      depthCm: 0.5,
      germinationDays: [6, 12],
      weeksToTransplant: 5,
      hardenOffDays: 12,
      plantOutWeeks: [2, 6],
      holdDaysMax: 5,
      frostShift: 'with-frost',
    },
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [2, 4],
      depthCm: 0.5,
      germinationDays: [7, 14],
      minSoilTempC: 15,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [80, 98],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 75,
    pickEveryDays: 3,
    keepsDays: 7,
    endsWith: ['frost', 'mildew'],
    readyWhen:
      'Hold the stem 20 cm below the flower and shake it. If the neck is stiff, cut it. If it wobbles, wait.',
  },
  spacing: {
    inRowCm: 30,
    betweenRowCm: 35,
    blockCm: 30,
  },
  height: {
    cm: 75,
    needsSupport: true,
  },
  supports: ['sticks'],
  spreadCm: 30,
  water: {
    need: 'medium',
    kc: [0.5, 1, 0.9],
    stageDays: [20, 30, 65, 10],
    rootDepthCm: 40,
    depletionP: 0.45,
    criticalStages: ['dry spells, at the roots so that the leaves stay dry'],
  },
  feed: 'light',
  manure: 'ok',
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
      problemId: 'powdery-mildew',
      severity: 2,
    },
    {
      problemId: 'grey-mould',
      severity: 1,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 28,
      note: 'To about 30 cm apart, once they have two pairs of leaves.',
    },
    {
      name: 'Pinch out the tips',
      afterStage: 'plantOut',
      offsetDays: 14,
      note: 'At about 25 cm tall, for longer stems and more of them.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'First flower buds',
      daysToFirstHarvest: [12, 20],
    },
  ],
  seedLifeYears: [2, 4],
  varieties: [
    {
      id: 'benarys-giant',
      name: "Benary's Giant",
      type: 'Large, tall',
      overrides: {
        height: {
          cm: 100,
          needsSupport: true,
        },
      },
    },
    {
      id: 'dahlia-flowered',
      name: 'Dahlia Flowered',
      type: 'Large, mixed',
    },
    {
      id: 'queen-lime-red',
      name: 'Queen Lime Red',
      type: 'Dusky pink and green',
    },
    {
      id: 'envy',
      name: 'Envy',
      type: 'Lime green',
      overrides: {
        height: {
          cm: 60,
          needsSupport: false,
        },
      },
    },
  ],
  notes:
    'Loves heat and sulks in a cold spell, so do not rush it. It hates having its roots disturbed, so sow in modules. Flowers in about twelve weeks and keeps on until the frost.',
  sources: [
    'https://www.rhs.org.uk/plants/zinnia/growing-guide',
    'https://www.kingsseeds.com/76502-Zinnia-Dahlia-Flowered',
    'https://www.kingsseeds.com/76515-Zinnia-Envy',
    'https://www.gardenersworld.com/plants/how-to/grow-plants/how-to-sow-zinnia-seeds-outdoors/',
  ],
  quality: 'reviewed',
} satisfies Crop;
