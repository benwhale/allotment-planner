import type { Crop } from '../../domain/types';

export default {
  id: 'chervil',
  name: 'Chervil',
  aliases: ['french parsley', 'garden chervil'],
  binomial: 'Anthriscus cerefolium',
  family: 'apiaceae',
  rotationGroup: 'umbellifer',
  category: 'herb',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'herb',
  colour: '#9CCB7E',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [-6, 14],
      depthCm: 1,
      germinationDays: [8, 20],
      minSoilTempC: 8,
      lastSowDate: '08-31',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [50, 65],
  maturityFrom: 'sow',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 30,
    pickEveryDays: 10,
    keepsDays: 7,
    endsWith: ['bolting', 'heat'],
    readyWhen: 'About 10 to 15 cm tall. Take the outer leaves first and cut any flower stems.',
  },
  spacing: {
    inRowCm: 15,
    betweenRowCm: 30,
  },
  height: {
    cm: 40,
    needsSupport: false,
  },
  spreadCm: 20,
  water: {
    need: 'medium',
    kc: [0.6, 1, 0.95],
    stageDays: [15, 25, 25, 5],
    rootDepthCm: 30,
    depletionP: 0.3,
    criticalStages: ['dry spells, which send it to seed'],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'part',
  succession: {
    intervalDays: 28,
    maxSowings: 5,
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
    {
      problemId: 'carrot-fly',
      severity: 1,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 35,
      note: 'To about 15 cm apart. Eat the thinnings.',
    },
  ],
  milestones: [
    {
      key: 'bolting',
      label: 'White flowers on a tall stem',
      daysToFirstHarvest: [0, 0],
      note: 'Pull it out, or let it drop seed for next year.',
    },
  ],
  seedLifeYears: [1, 3],
  varieties: [
    {
      id: 'plain',
      name: 'Plain',
      type: 'Flat-leaved',
      notes: 'The usual kind, and the best flavour.',
    },
    {
      id: 'curled',
      name: 'Curled',
      type: 'Curly',
    },
  ],
  notes:
    'Tastes of mild aniseed and likes cool, moist, partly shaded ground, such as between taller crops. August sowings stand well into winter under a cloche.',
  sources: [
    'https://www.rhs.org.uk/herbs/chervil/grow-your-own',
    'https://www.kingsseeds.com/80212-herb-chervil-curled',
  ],
  quality: 'reviewed',
} satisfies Crop;
