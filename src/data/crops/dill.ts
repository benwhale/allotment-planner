import type { Crop } from '../../domain/types';

export default {
  id: 'dill',
  name: 'Dill',
  aliases: ['dill weed', 'dillweed'],
  binomial: 'Anethum graveolens',
  family: 'apiaceae',
  rotationGroup: 'umbellifer',
  category: 'herb',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'herb',
  colour: '#8DB86A',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [-4, 9],
      depthCm: 1,
      germinationDays: [8, 18],
      minSoilTempC: 9,
      lastSowDate: '07-25',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [50, 70],
  maturityFrom: 'sow',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 28,
    pickEveryDays: 7,
    keepsDays: 7,
    endsWith: ['bolting', 'frost'],
    readyWhen:
      'About 20 cm tall. Snip the feathery leaves before flowers form, or wait and cut the seed heads for pickling.',
  },
  spacing: {
    inRowCm: 15,
    betweenRowCm: 30,
  },
  height: {
    cm: 90,
    needsSupport: true,
  },
  supports: ['sticks'],
  spreadCm: 25,
  water: {
    need: 'medium',
    kc: [0.6, 1, 0.9],
    stageDays: [20, 20, 30, 10],
    rootDepthCm: 40,
    depletionP: 0.4,
    criticalStages: ['dry spells, which send it to seed'],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  succession: {
    intervalDays: 21,
    maxSowings: 4,
  },
  goodAfter: ['legume', 'brassica'],
  goodBefore: ['legume', 'spring-onion'],
  problems: [
    {
      problemId: 'bolting',
      severity: 2,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 1,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 30,
      note: 'To 15 to 20 cm apart. Use the thinnings in the kitchen.',
    },
  ],
  milestones: [
    {
      key: 'bolting',
      label: 'A yellow flower head forming',
      daysToFirstHarvest: [0, 0],
      note: 'Leaves are nearly over. Hoverflies love the flowers, and the seeds are ready when they turn brown.',
    },
  ],
  seedLifeYears: [1, 3],
  varieties: [
    {
      id: 'domino',
      name: 'Domino',
      type: 'For leaf',
      agm: true,
    },
    {
      id: 'fernleaf',
      name: 'Fernleaf',
      type: 'Compact, for leaf',
      overrides: {
        height: {
          cm: 45,
          needsSupport: false,
        },
      },
    },
    {
      id: 'mammoth',
      name: 'Mammoth',
      type: 'Tall, for seed',
      overrides: {
        height: {
          cm: 120,
          needsSupport: true,
        },
      },
    },
  ],
  notes:
    'Sow it where it is to grow, because it runs to seed if it is moved. Keep it away from fennel if you save seed, as the two cross.',
  sources: [
    'https://www.rhs.org.uk/herbs/dill/grow-your-own',
    'https://www.kingsseeds.com/80218-Herb-Dill-Annual',
    'https://www.gardenersworld.com/plants/growing-herbs/',
  ],
  quality: 'reviewed',
} satisfies Crop;
