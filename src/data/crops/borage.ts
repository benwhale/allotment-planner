import type { Crop } from '../../domain/types';

export default {
  id: 'borage',
  name: 'Borage',
  aliases: ['starflower', 'edible flowers', 'bee plant'],
  binomial: 'Borago officinalis',
  family: 'other',
  rotationGroup: 'flexible',
  category: 'flower',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'flower',
  colour: '#4B6CC1',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow in pots, plant out',
      anchor: 'last-frost',
      sowWeeks: [-10, -4],
      depthCm: 1,
      germinationDays: [7, 14],
      weeksToTransplant: 4.5,
      hardenOffDays: 7,
      plantOutWeeks: [-5, 1],
      holdDaysMax: 7,
      frostShift: 'with-frost',
    },
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [-8, 4],
      depthCm: 1,
      germinationDays: [7, 21],
      minSoilTempC: 8,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [55, 75],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 85,
    pickEveryDays: 3,
    keepsDays: 2,
    endsWith: ['frost'],
    readyWhen:
      'The flowers are open and blue. Pull them off their hairy caps for salads and drinks.',
  },
  spacing: {
    inRowCm: 25,
    betweenRowCm: 30,
  },
  height: {
    cm: 70,
    needsSupport: false,
  },
  spreadCm: 45,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.9],
    stageDays: [20, 30, 60, 15],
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
      problemId: 'powdery-mildew',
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
      note: 'To about 25 cm apart.',
    },
    {
      name: 'Take off dead flowers',
      afterStage: 'firstHarvest',
      offsetDays: 21,
      note: 'Unless you want it to seed itself, which it does freely.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'First flower buds',
      daysToFirstHarvest: [7, 14],
    },
  ],
  seedLifeYears: [3, 5],
  varieties: [
    {
      id: 'white-borage',
      name: 'Alba',
      type: 'White flowers',
    },
  ],
  notes:
    'Bees love it. In a trial in British gardens and allotments, strawberries beside it had about a third more fruit. For that it has to flower when they do, so start it in pots in early spring and plant it out while it is small, because it dislikes being moved.',
  sources: [
    'https://www.rhs.org.uk/plants/57301/wd/details',
    'https://www.rhsplants.co.uk/plants/_/borago-officinalis/classid.2000039152/',
    'https://johnnyseeds.com/growers-library/herbs/borage/borage-key-growing-information.html',
    'https://doi.org/10.1111/een.12880',
  ],
  quality: 'unreviewed',
} satisfies Crop;
