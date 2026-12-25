import type { Crop } from '../../domain/types';

export default {
  id: 'mustard',
  name: 'White mustard',
  aliases: ['mustard green manure', 'agricultural mustard', 'caliente mustard'],
  binomial: 'Sinapis alba',
  family: 'brassicaceae',
  rotationGroup: 'green-manure',
  category: 'green-manure',
  lifecycle: 'annual',
  hardiness: 'half-hardy',
  glyph: 'green-manure',
  colour: '#D9C83A',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in a gap',
      anchor: 'last-frost',
      sowWeeks: [0, 17],
      depthCm: 1,
      germinationDays: [5, 14],
      lastSowDate: '09-15',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [30, 60],
  maturityFrom: 'sow',
  harvest: {
    style: 'once',
    durationDays: 21,
    endsWith: ['frost'],
    readyWhen:
      'Knee high and still leafy, before the flowers open. Older stems are woody and slow to rot.',
  },
  spacing: {
    inRowCm: 3,
    betweenRowCm: 15,
  },
  height: {
    cm: 70,
    needsSupport: false,
  },
  spreadCm: 10,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.9],
    stageDays: [12, 15, 20, 5],
    rootDepthCm: 40,
    depletionP: 0.5,
    criticalStages: [],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: [],
  goodBefore: ['solanaceae', 'legume', 'cucurbit'],
  problems: [
    {
      problemId: 'clubroot',
      severity: 2,
    },
    {
      problemId: 'flea-beetle',
      severity: 1,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Cut down and cover',
      afterStage: 'firstHarvest',
      offsetDays: 0,
      note: 'Before it flowers. Leave it on the bed under cardboard for six to eight weeks before you plant. What frost has killed can stay on top as a mulch.',
    },
  ],
  thermal: {
    baseC: 4,
    gddToMaturity: [330, 710],
  },
  seedLifeYears: [4, 4],
  varieties: [],
  notes:
    'The fastest green manure. It belongs to the cabbage family, so count it as a brassica and keep it out of beds with clubroot. It dies in the first hard frost and can be left on top as a mulch.',
  sources: [
    'https://www.rhs.org.uk/soil-composts-mulches/green-manures',
    'https://www.rhs.org.uk/advice/grow-your-own/in-month/september-jobs',
    'https://www.kingsseeds.com/80516-mustard-agricultural-white',
  ],
  quality: 'reviewed',
} satisfies Crop;
