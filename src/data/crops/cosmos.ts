import type { Crop } from '../../domain/types';

export default {
  id: 'cosmos',
  name: 'Cosmos',
  aliases: ['mexican aster', 'cosmea', 'cut flowers'],
  binomial: 'Cosmos bipinnatus',
  family: 'asteraceae',
  rotationGroup: 'flexible',
  category: 'flower',
  lifecycle: 'annual',
  hardiness: 'tender',
  glyph: 'flower',
  colour: '#D97FA5',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-8, 0],
      depthCm: 0.5,
      germinationDays: [7, 14],
      weeksToTransplant: 6,
      hardenOffDays: 12,
      plantOutWeeks: [0.5, 6],
      holdDaysMax: 10,
      frostShift: 'with-frost',
    },
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [0, 4],
      depthCm: 0.5,
      germinationDays: [8, 18],
      minSoilTempC: 12,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [84, 105],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 90,
    pickEveryDays: 3,
    keepsDays: 5,
    endsWith: ['frost'],
    readyWhen: 'Petals are just unfolding and not yet flat.',
  },
  spacing: {
    inRowCm: 35,
    betweenRowCm: 40,
  },
  height: {
    cm: 100,
    needsSupport: true,
  },
  supports: ['canes', 'sticks'],
  spreadCm: 40,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.9],
    stageDays: [25, 30, 65, 15],
    rootDepthCm: 50,
    depletionP: 0.5,
    criticalStages: [],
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
      severity: 2,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 32,
      note: 'To about 30 cm apart, and a little more for the tall kinds.',
    },
    {
      name: 'Pinch out the tips',
      afterStage: 'plantOut',
      offsetDays: 14,
      note: 'At about 20 cm tall, for bushier plants.',
    },
    {
      name: 'Stake the tall kinds',
      afterStage: 'plantOut',
      offsetDays: 30,
      note: 'When they are about 60 cm tall. Tie in every stem, or wind breaks off the outer ones.',
      putsUpSupport: true,
    },
    {
      name: 'Take off dead flowers',
      afterStage: 'firstHarvest',
      offsetDays: 0,
      note: 'Every week, back to a side bud, or it stops flowering.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'First round buds',
      daysToFirstHarvest: [12, 21],
    },
  ],
  seedLifeYears: [3, 4],
  varieties: [
    {
      id: 'purity',
      name: 'Purity',
      type: 'White, tall',
      overrides: {
        height: {
          cm: 120,
          needsSupport: true,
        },
      },
    },
    {
      id: 'dazzler',
      name: 'Dazzler',
      type: 'Deep pink',
      overrides: {
        height: {
          cm: 100,
          needsSupport: true,
        },
      },
    },
    {
      id: 'xanthos',
      name: 'Xanthos',
      type: 'Pale yellow, compact',
      overrides: {
        height: {
          cm: 60,
          needsSupport: false,
        },
      },
    },
    {
      id: 'sonata-mixed',
      name: 'Sonata mixed',
      type: 'Compact',
      overrides: {
        height: {
          cm: 60,
          needsSupport: false,
        },
      },
    },
  ],
  notes:
    'Easy, airy and never out of flower from July to the frosts. Rich soil gives leaves instead of flowers. Good for hoverflies, whose young eat aphids.',
  sources: [
    'https://www.kingsseeds.com/58120-Cosmos-Dazzler',
    'https://www.kingsseeds.com/58112-Cosmos-bipinnatus-Xanthos',
    'https://www.sarahraven.com/blogs/growing-guides/how-to-plant-and-grow-cosmos',
    'https://mr-fothergills.co.uk/collections/cosmos-seeds',
  ],
  quality: 'reviewed',
} satisfies Crop;
