import type { Crop } from '../../domain/types';

export default {
  id: 'radish',
  name: 'Radish',
  aliases: ['radishes', 'salad radish', 'summer radish', 'french breakfast'],
  binomial: 'Raphanus sativus',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'root',
  colour: '#C9364F',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow where it will grow',
      anchor: 'last-frost',
      sowWeeks: [-10, 16],
      depthCm: 1,
      germinationDays: [3, 8],
      minSoilTempC: 5,
      lastSowDate: '09-05',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [25, 40],
  maturityFrom: 'sow',
  harvest: {
    style: 'once',
    durationDays: 10,
    keepsDays: 7,
    endsWith: ['bolting'],
    readyWhen:
      'Roots are 2 to 3 cm across. Pull them straight away, because they soon turn hot and woolly.',
  },
  spacing: {
    inRowCm: 3,
    betweenRowCm: 15,
  },
  height: {
    cm: 15,
    needsSupport: false,
  },
  spreadCm: 8,
  water: {
    need: 'medium',
    kc: [0.7, 0.9, 0.85],
    stageDays: [7, 10, 12, 5],
    rootDepthCm: 20,
    depletionP: 0.3,
    criticalStages: ['throughout, because dry roots go hot or split'],
  },
  feed: 'light',
  manure: 'avoid-fresh',
  ph: [6, 7.5],
  sun: 'full',
  succession: {
    intervalDays: 14,
    maxSowings: 10,
  },
  goodAfter: ['legume', 'solanaceae', 'flexible'],
  goodBefore: ['flexible', 'umbellifer', 'legume'],
  problems: [
    {
      problemId: 'flea-beetle',
      severity: 3,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 1,
    },
    {
      problemId: 'cabbage-root-fly',
      severity: 1,
    },
    {
      problemId: 'bolting',
      severity: 2,
    },
    {
      problemId: 'clubroot',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'mesh',
      why: 'Keeps flea beetle off the seedlings',
      fromStage: 'sowDirect',
    },
  ],
  care: [
    {
      name: 'Thin to 3 cm apart',
      afterStage: 'sowDirect',
      offsetDays: 12,
      note: 'Crowded radishes make leaves and no roots.',
    },
  ],
  milestones: [
    {
      key: 'bulbing',
      label: 'The top of the root shows red at soil level',
      daysToFirstHarvest: [5, 10],
    },
  ],
  thermal: {
    baseC: 2,
    gddToMaturity: [160, 290],
  },
  seedLifeYears: [4, 5],
  varieties: [
    {
      id: 'french-breakfast',
      name: 'French Breakfast',
      type: 'Long, red and white',
    },
    {
      id: 'cherry-belle',
      name: 'Cherry Belle',
      type: 'Round, red',
    },
    {
      id: 'scarlet-globe',
      name: 'Scarlet Globe',
      type: 'Round, red',
      agm: true,
    },
    {
      id: 'sparkler',
      name: 'Sparkler',
      type: 'Round, red and white',
      agm: true,
    },
    {
      id: 'amethyst',
      name: 'Amethyst',
      type: 'Purple',
      agm: true,
    },
    {
      id: 'rudolf',
      name: 'Rudolf',
      type: 'Round, red',
      agm: true,
    },
  ],
  notes:
    'About a month from seed to plate, and two for the first cold sowings. Sow a pinch every fortnight, or between slow crops such as parsnips to mark the row.',
  sources: [
    'https://www.rhs.org.uk/vegetables/radishes/grow-your-own',
    'https://www.kingsseeds.com/13702-Radish-French-Breakfast-3',
    'https://www.kingsseeds.com/13701-Radish-Cherry-Belle',
    'https://www.kingsseeds.com/13711-Radish-Sparkler',
  ],
  quality: 'reviewed',
} satisfies Crop;
