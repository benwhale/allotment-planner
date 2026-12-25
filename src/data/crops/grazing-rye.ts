import type { Crop } from '../../domain/types';

export default {
  id: 'grazing-rye',
  name: 'Grazing rye',
  aliases: ['rye', 'winter rye', 'hungarian rye', 'forage rye'],
  binomial: 'Secale cereale',
  family: 'poaceae',
  rotationGroup: 'green-manure',
  category: 'green-manure',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'green-manure',
  colour: '#9CAF6A',
  methods: [
    {
      id: 'autumn-direct-sow',
      label: 'Sow in autumn',
      anchor: 'fixed',
      sowDates: ['08-15', '11-10'],
      depthCm: 2,
      germinationDays: [7, 18],
      pace: 'calendar',
      frostShift: 'none',
      harvestDates: ['03-01', '04-25'],
    },
  ],
  daysToMaturity: [140, 220],
  maturityFrom: 'sow',
  harvest: {
    style: 'once',
    durationDays: 28,
    readyWhen: 'A thick green sward about 20 to 30 cm tall, before it makes stems and flowers.',
  },
  spacing: {
    inRowCm: 2,
    betweenRowCm: 15,
  },
  height: {
    cm: 45,
    needsSupport: false,
  },
  spreadCm: 10,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.95],
    stageDays: [30, 50, 60, 20],
    rootDepthCm: 60,
    depletionP: 0.55,
    criticalStages: [],
  },
  feed: 'light',
  manure: 'ok',
  ph: [5.5, 7.5],
  sun: 'full',
  goodAfter: ['solanaceae', 'cucurbit', 'legume', 'sweetcorn'],
  goodBefore: ['solanaceae', 'cucurbit', 'legume', 'brassica'],
  problems: [
    {
      problemId: 'wireworm',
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
      name: 'Cut down and cover',
      afterStage: 'firstHarvest',
      offsetDays: 0,
      note: 'It grows back from the root, so leave it under cardboard or black plastic for about two months. It holds back small seeds, so put in young plants after it.',
    },
  ],
  varieties: [],
  notes:
    'The best at saving goodness that winter rain would wash away, and at mending poor soil with its mass of fine roots. It is the slowest to finish off without digging.',
  sources: [
    'https://www.rhs.org.uk/soil-composts-mulches/green-manures',
    'https://www.rhs.org.uk/advice/grow-your-own/in-month/september-jobs',
    'https://www.kingsseeds.com/80520-rye-grazing-pack-seeds-6-sqm',
  ],
  quality: 'reviewed',
} satisfies Crop;
