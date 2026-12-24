import type { Crop } from '../../domain/types';

export default {
  id: 'globe-artichoke',
  name: 'Globe artichoke',
  aliases: ['artichoke', 'artichokes', 'globe artichokes', 'french artichoke'],
  binomial: 'Cynara cardunculus (Scolymus Group)',
  family: 'asteraceae',
  rotationGroup: 'perennial',
  category: 'veg',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'artichoke',
  colour: '#7E9A6B',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-13, -6],
      depthCm: 2,
      germinationDays: [10, 21],
      weeksToTransplant: 10,
      hardenOffDays: 10,
      plantOutWeeks: [1, 6],
      pace: 'warmth',
      frostShift: 'with-frost',
    },
    {
      id: 'plants',
      label: 'Plant offsets or young plants',
      anchor: 'last-frost',
      sowWeeks: [-5, 5],
      pace: 'calendar',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [365, 480],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 60,
    pickEveryDays: 5,
    keepsDays: 5,
    endsWith: ['heat'],
    readyWhen:
      'The top bud is fat but still tight, about the size of a tennis ball. Cut it with a few centimetres of stalk before the scales open.',
  },
  spacing: {
    inRowCm: 85,
    betweenRowCm: 90,
  },
  height: {
    cm: 150,
    needsSupport: false,
  },
  spreadCm: 90,
  water: {
    need: 'medium',
    kc: [0.5, 1, 0.95],
    stageDays: [40, 40, 100, 30],
    rootDepthCm: 70,
    depletionP: 0.45,
    criticalStages: ['the first summer', 'while the buds form'],
  },
  feed: 'moderate',
  manure: 'wants',
  ph: [6.5, 7.5],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'blackfly',
      severity: 2,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 2,
    },
    {
      problemId: 'frost-damage',
      severity: 2,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'fleece',
      why: 'Wet cold kills the crown in a hard winter',
    },
  ],
  care: [
    {
      name: 'Take off the first buds',
      afterStage: 'plantOut',
      offsetDays: 60,
      note: 'In the first summer only, so the plant builds up its strength.',
    },
  ],
  milestones: [
    {
      key: 'heading',
      label: 'First bud showing in the middle',
      daysToFirstHarvest: [18, 32],
    },
  ],
  seedLifeYears: [2, 3],
  perennial: {
    harvestWindows: [['06-10', '09-05']],
    yearsToFirstHarvest: 1,
    yearlyCare: [
      {
        name: 'Take off the winter cover',
        window: ['03-15', '04-15'],
      },
      {
        name: 'Split old plants',
        window: ['04-01', '04-30'],
        note: 'Every four or five years. Cut off rooted shoots with a spade and replant the best.',
      },
      {
        name: 'Mulch round the plants',
        window: ['04-01', '05-10'],
        note: 'About 5 cm of compost, clear of the crown.',
      },
      {
        name: 'Cut back and cover the crown',
        window: ['11-01', '12-10'],
        note: 'Take off dead stems, then pile straw or bracken over the middle.',
      },
    ],
  },
  varieties: [
    {
      id: 'green-globe',
      name: 'Green Globe',
      type: 'Green',
      notes: 'The usual choice from seed.',
    },
    {
      id: 'purple-globe',
      name: 'Purple Globe',
      type: 'Purple',
      notes: 'Nutty flavour.',
    },
    {
      id: 'gros-vert-de-laon',
      name: 'Gros Vert de Laon',
      type: 'Green, hardy',
      notes: 'A French variety known for flavour.',
    },
  ],
  notes:
    'As handsome as it is good to eat, and bees adore any bud you miss. It needs shelter and good drainage, because winter wet kills more plants than cold.',
  sources: [
    'https://www.rhs.org.uk/vegetables/globe-artichokes/grow-your-own',
    'https://www.kingsseeds.com/10101-Artichoke-Green-Globe',
    'https://www.kingsseeds.com/10102-Artichoke-Purple-Globe-Romanesco',
  ],
  quality: 'reviewed',
} satisfies Crop;
