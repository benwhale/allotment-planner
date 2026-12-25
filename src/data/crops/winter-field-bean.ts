import type { Crop } from '../../domain/types';

export default {
  id: 'winter-field-bean',
  name: 'Winter field bean',
  aliases: ['field bean', 'field beans', 'green manure beans'],
  binomial: 'Vicia faba',
  family: 'fabaceae',
  rotationGroup: 'green-manure',
  category: 'green-manure',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'green-manure',
  colour: '#5F8A58',
  methods: [
    {
      id: 'autumn-direct-sow',
      label: 'Sow in autumn',
      anchor: 'fixed',
      sowDates: ['09-10', '11-15'],
      depthCm: 5,
      germinationDays: [7, 18],
      pace: 'calendar',
      frostShift: 'none',
      harvestDates: ['02-20', '04-20'],
    },
  ],
  daysToMaturity: [150, 210],
  maturityFrom: 'sow',
  harvest: {
    style: 'once',
    durationDays: 28,
    readyWhen: 'Knee high and leafy. Cut it down before it flowers.',
  },
  spacing: {
    inRowCm: 12,
    betweenRowCm: 20,
  },
  height: {
    cm: 80,
    needsSupport: false,
  },
  spreadCm: 20,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.95],
    stageDays: [40, 60, 60, 20],
    rootDepthCm: 50,
    depletionP: 0.5,
    criticalStages: [],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: ['solanaceae', 'cucurbit', 'sweetcorn'],
  goodBefore: ['brassica', 'cucurbit', 'sweetcorn'],
  problems: [
    {
      problemId: 'mice',
      severity: 1,
    },
    {
      problemId: 'chocolate-spot',
      severity: 1,
    },
    {
      problemId: 'pigeons',
      severity: 1,
    },
  ],
  protection: [],
  care: [
    {
      name: 'Cut down and cover',
      afterStage: 'firstHarvest',
      offsetDays: 0,
      note: 'Before it flowers. Leave it on the bed under cardboard for six to eight weeks before you plant, or compost the tops and leave the roots in.',
    },
  ],
  varieties: [],
  notes:
    'The one for heavy soil, and for beds cleared too late for anything else. Its strong roots open up clay and feed it with nitrogen. Count it with the peas and beans in your rotation.',
  sources: [
    'https://www.rhs.org.uk/soil-composts-mulches/green-manures',
    'https://www.rhs.org.uk/advice/grow-your-own/in-month/september-jobs',
    'https://www.kingsseeds.com/80504-Field-Beans-Pack-for-6-sqm',
  ],
  quality: 'reviewed',
} satisfies Crop;
