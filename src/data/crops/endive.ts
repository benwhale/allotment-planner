import type { Crop } from '../../domain/types';

export default {
  id: 'endive',
  name: 'Endive',
  aliases: ['frisee', 'frisée', 'escarole', 'curly endive', 'batavian endive'],
  binomial: 'Cichorium endivia',
  family: 'asteraceae',
  rotationGroup: 'flexible',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'salad',
  colour: '#A8C95C',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      anchor: 'last-frost',
      sowWeeks: [-1, 12],
      depthCm: 1,
      germinationDays: [4, 10],
      weeksToTransplant: 4,
      hardenOffDays: 6,
      plantOutWeeks: [2, 16],
      lastPlantDate: '09-07',
      holdDaysMax: 7,
      frostShift: 'with-frost',
    },
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [2, 13],
      depthCm: 1,
      germinationDays: [5, 12],
      minSoilTempC: 15,
      lastSowDate: '08-15',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [70, 88],
  maturityFrom: 'sow',
  harvest: {
    style: 'once',
    durationDays: 28,
    keepsDays: 14,
    endsWith: ['bolting', 'frost'],
    readyWhen:
      'The head is full and the heart pale. Cover it with an upturned plate for ten days first if you like it less bitter.',
  },
  spacing: {
    inRowCm: 30,
    betweenRowCm: 30,
    blockCm: 30,
  },
  height: {
    cm: 30,
    needsSupport: false,
  },
  spreadCm: 30,
  water: {
    need: 'medium',
    kc: [0.7, 1, 0.95],
    stageDays: [20, 25, 25, 10],
    rootDepthCm: 30,
    depletionP: 0.3,
    criticalStages: ['dry spells, which make it bitter and bolt'],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  succession: {
    intervalDays: 28,
    maxSowings: 4,
  },
  goodAfter: ['legume', 'potato-first-early', 'garlic'],
  goodBefore: ['legume', 'spring-onion'],
  problems: [
    {
      problemId: 'slugs-and-snails',
      severity: 2,
    },
    {
      problemId: 'bolting',
      severity: 2,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
    {
      problemId: 'grey-mould',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'cloche',
      why: 'Keeps autumn heads good into December',
    },
  ],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 28,
      note: 'To about 30 cm apart in the end, a few at a time. Eat the thinnings. For baby leaves, 5 cm is enough.',
    },
    {
      name: 'Blanch the hearts',
      afterStage: 'firstHarvest',
      offsetDays: -10,
      note: 'Tie up the leaves or put a plate on top when dry, a few plants at a time.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'The heart fills with pale leaves',
      daysToFirstHarvest: [10, 20],
    },
  ],
  seedLifeYears: [5, 5],
  varieties: [
    {
      id: 'pancalieri',
      name: 'Pancalieri',
      type: 'Curled',
      agm: true,
      notes: 'Half blanches itself.',
    },
    {
      id: 'wallone',
      name: 'Wallone',
      type: 'Curled',
      agm: true,
      notes: 'Good for cutting again and again.',
    },
    {
      id: 'natacha',
      name: 'Natacha',
      type: 'Broad-leaved',
      resistances: ['bolting'],
      agm: true,
    },
    {
      id: 'en-cornet-de-bordeaux',
      name: 'En Cornet de Bordeaux',
      type: 'Broad-leaved, hardy',
      notes: 'For autumn and winter.',
    },
  ],
  notes:
    'A slightly bitter salad for autumn, when lettuces are getting scarce. It bolts if it is sown too early or gets chilled as a seedling.',
  sources: [
    'https://www.rhs.org.uk/vegetables/endive/grow-your-own',
    'https://www.kingsseeds.com/12103-Endive-Pancalieri',
    'https://www.kingsseeds.com/V150-ENDIVE-En-Cornet-De-Bordeaux',
  ],
  quality: 'reviewed',
} satisfies Crop;
