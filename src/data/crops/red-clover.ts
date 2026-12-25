import type { Crop } from '../../domain/types';

export default {
  id: 'red-clover',
  name: 'Red clover',
  aliases: ['clover'],
  binomial: 'Trifolium pratense',
  family: 'fabaceae',
  rotationGroup: 'green-manure',
  category: 'green-manure',
  lifecycle: 'biennial',
  hardiness: 'hardy',
  glyph: 'green-manure',
  colour: '#C2577A',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in a gap',
      anchor: 'last-frost',
      sowWeeks: [-8, 13],
      depthCm: 1,
      germinationDays: [5, 14],
      lastSowDate: '08-20',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [84, 120],
  maturityFrom: 'sow',
  harvest: {
    style: 'stand',
    durationDays: 300,
    readyWhen:
      'Knee high and leafy. It can be cut and left to grow again, for a few months or up to two years.',
  },
  spacing: {
    inRowCm: 3,
    betweenRowCm: 15,
  },
  height: {
    cm: 40,
    needsSupport: false,
  },
  spreadCm: 20,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.95],
    stageDays: [25, 30, 200, 40],
    rootDepthCm: 60,
    depletionP: 0.5,
    criticalStages: [],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: ['brassica', 'solanaceae'],
  goodBefore: ['brassica', 'cucurbit', 'sweetcorn'],
  problems: [
    {
      problemId: 'pea-and-bean-weevil',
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
      name: 'Cut back and leave the clippings',
      afterStage: 'firstHarvest',
      offsetDays: 0,
      note: 'It grows back and keeps weeds down. To end it, cut it to the ground and leave it under cardboard for six to eight weeks before you plant.',
    },
  ],
  varieties: [],
  notes:
    'For a bed you want to rest for a season or more. It feeds the soil with nitrogen and keeps bumblebees busy. Count it with the peas and beans in your rotation.',
  sources: [
    'https://www.rhs.org.uk/soil-composts-mulches/green-manures',
    'https://www.rhs.org.uk/advice/grow-your-own/in-month/september-jobs',
  ],
  quality: 'reviewed',
} satisfies Crop;
