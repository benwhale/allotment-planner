import type { Crop } from '../../domain/types';

export default {
  id: 'phacelia',
  name: 'Phacelia',
  aliases: ['tansy phacelia', 'scorpion weed', 'bee plant'],
  binomial: 'Phacelia tanacetifolia',
  family: 'boraginaceae',
  rotationGroup: 'green-manure',
  category: 'green-manure',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'green-manure',
  colour: '#8C86C9',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in a gap',
      anchor: 'last-frost',
      sowWeeks: [-6, 17],
      depthCm: 1,
      germinationDays: [5, 14],
      lastSowDate: '09-15',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [60, 90],
  maturityFrom: 'sow',
  harvest: {
    style: 'once',
    durationDays: 21,
    endsWith: ['frost'],
    readyWhen:
      'The first purple flowers are opening. For the bees, leave some to flower for a few weeks before you cut it down.',
  },
  spacing: {
    inRowCm: 5,
    betweenRowCm: 15,
  },
  height: {
    cm: 70,
    needsSupport: false,
  },
  spreadCm: 15,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.9],
    stageDays: [20, 25, 25, 5],
    rootDepthCm: 50,
    depletionP: 0.5,
    criticalStages: [],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: [],
  goodBefore: ['brassica', 'solanaceae', 'cucurbit'],
  problems: [],
  protection: [],
  care: [
    {
      name: 'Cut down and cover',
      afterStage: 'firstHarvest',
      offsetDays: 0,
      note: 'While the stems are soft. Leave it on the bed under cardboard for six to eight weeks before you plant. What frost has killed can stay on top as a mulch.',
    },
  ],
  thermal: {
    baseC: 4,
    gddToMaturity: [520, 890],
  },
  varieties: [],
  notes:
    'No relation to any vegetable, so it fits anywhere in a rotation. Quick to smother weeds, and one of the best plants there is for bees. Hard frost kills it.',
  sources: [
    'https://www.rhs.org.uk/soil-composts-mulches/green-manures',
    'https://www.rhs.org.uk/advice/grow-your-own/in-month/september-jobs',
    'https://www.kingsseeds.com/80518-Phacelia-tanacetefolia-pack-for-25-sqm',
  ],
  quality: 'reviewed',
} satisfies Crop;
