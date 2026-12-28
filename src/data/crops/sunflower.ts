import type { Crop } from '../../domain/types';

export default {
  id: 'sunflower',
  name: 'Sunflower',
  aliases: ['sunflowers', 'giant sunflower', 'cut flowers'],
  binomial: 'Helianthus annuus',
  family: 'asteraceae',
  rotationGroup: 'flexible',
  category: 'flower',
  lifecycle: 'annual',
  hardiness: 'half-hardy',
  glyph: 'flower',
  colour: '#E8B21E',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow in pots, plant out',
      anchor: 'last-frost',
      sowWeeks: [-5, 0],
      depthCm: 1.5,
      germinationDays: [7, 14],
      weeksToTransplant: 4.5,
      hardenOffDays: 10,
      plantOutWeeks: [0.5, 4],
      holdDaysMax: 7,
      frostShift: 'with-frost',
    },
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [0, 4],
      depthCm: 2,
      germinationDays: [10, 21],
      minSoilTempC: 10,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [84, 112],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 35,
    pickEveryDays: 5,
    keepsDays: 7,
    endsWith: ['frost'],
    readyWhen:
      'Petals are just lifting away from the middle. For seed, wait until the back of the head turns brown.',
  },
  spacing: {
    inRowCm: 40,
    betweenRowCm: 45,
  },
  height: {
    cm: 180,
    needsSupport: true,
  },
  supports: ['canes'],
  spreadCm: 45,
  water: {
    need: 'medium',
    kc: [0.4, 1.1, 0.5],
    stageDays: [25, 35, 45, 15],
    rootDepthCm: 100,
    depletionP: 0.45,
    criticalStages: ['while the buds form', 'flowering'],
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
      problemId: 'birds',
      severity: 1,
    },
    {
      problemId: 'grey-mould',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'collar',
      why: 'Slugs can fell a young plant overnight',
      fromStage: 'plantOut',
    },
  ],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 30,
      note: 'To about 45 cm apart. Keep the strongest.',
    },
    {
      name: 'Stake tall kinds',
      afterStage: 'plantOut',
      offsetDays: 0,
      note: 'As tall as the flower will get, for anything over about 1.5 m. Tie the stem to it loosely as it grows.',
      putsUpSupport: true,
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'A green bud in the middle',
      daysToFirstHarvest: [21, 35],
    },
    {
      key: 'first-flower',
      label: 'Bud showing yellow',
      daysToFirstHarvest: [3, 7],
    },
  ],
  seedLifeYears: [3, 4],
  varieties: [
    {
      id: 'giant-single',
      name: 'Giant Single',
      type: 'Tall, single head',
      overrides: {
        height: {
          cm: 250,
          needsSupport: true,
        },
      },
    },
    {
      id: 'russian-giant',
      name: 'Russian Giant',
      type: 'Tall, single head',
      overrides: {
        height: {
          cm: 300,
          needsSupport: true,
        },
      },
      notes: 'The one for a tallest sunflower contest.',
    },
    {
      id: 'velvet-queen',
      name: 'Velvet Queen',
      type: 'Branching, dark red',
      overrides: {
        height: {
          cm: 150,
          needsSupport: true,
        },
      },
    },
    {
      id: 'teddy-bear',
      name: 'Teddy Bear',
      type: 'Dwarf, double',
      overrides: {
        height: {
          cm: 60,
          needsSupport: false,
        },
      },
    },
  ],
  notes:
    'Bees love the flowers, and finches will strip the seed heads if you leave them standing. Branching kinds give many smaller flowers for cutting. Tall kinds cast real shade, so plant them to the north.',
  sources: [
    'https://www.rhs.org.uk/plants/helianthus/growing-guide',
    'https://www.kingsseeds.com/74701-giant-single-sunflower-seeds',
    'https://www.rhs.org.uk/education-learning/children-young-people/family-activities/grow-it/sunflower',
  ],
  quality: 'reviewed',
} satisfies Crop;
