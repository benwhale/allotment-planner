import type { Crop } from '../../domain/types';

export default {
  id: 'mint',
  name: 'Mint',
  aliases: ['garden mint', 'spearmint', 'peppermint', 'apple mint', 'moroccan mint'],
  binomial: 'Mentha',
  family: 'lamiaceae',
  rotationGroup: 'perennial',
  category: 'herb',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'herb',
  colour: '#4FA36B',
  methods: [
    {
      id: 'plants',
      label: 'Plant from pots or runners',
      anchor: 'fixed',
      sowDates: ['03-15', '10-15'],
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [60, 90],
  maturityFrom: 'transplant',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 170,
    pickEveryDays: 14,
    keepsDays: 14,
    endsWith: ['frost'],
    readyWhen: 'Shoots are 10 to 15 cm tall. Pick the tips often, to keep new ones coming.',
  },
  spacing: {
    inRowCm: 40,
    betweenRowCm: 45,
  },
  height: {
    cm: 60,
    needsSupport: false,
  },
  spreadCm: 60,
  water: {
    need: 'medium',
    kc: [0.6, 1.1, 1],
    stageDays: [30, 40, 100, 40],
    rootDepthCm: 40,
    depletionP: 0.35,
    criticalStages: ['dry spells in summer'],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'part',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'mint-rust',
      severity: 2,
    },
    {
      problemId: 'powdery-mildew',
      severity: 1,
    },
  ],
  protection: [],
  care: [],
  milestones: [
    {
      key: 'established',
      label: 'New shoots through the soil in spring',
      daysToFirstHarvest: [21, 35],
    },
  ],
  perennial: {
    harvestWindows: [['05-01', '10-31']],
    yearsToFirstHarvest: 0,
    yearlyCare: [
      {
        name: 'Cut back after flowering',
        window: ['07-20', '08-31'],
        note: 'To about 5 cm. Fresh leaves follow until the frosts.',
      },
      {
        name: 'Split or repot',
        window: ['10-01', '11-15'],
        note: 'Every two or three years, before the middle goes bare.',
      },
    ],
  },
  varieties: [
    {
      id: 'garden-mint',
      name: 'Garden mint',
      type: 'Spearmint',
      notes: 'The one for potatoes and mint sauce.',
    },
    {
      id: 'moroccan-mint',
      name: 'Moroccan mint',
      type: 'Spearmint',
      notes: 'The one for tea.',
    },
    {
      id: 'peppermint',
      name: 'Peppermint',
      type: 'Strong',
    },
    {
      id: 'apple-mint',
      name: 'Apple mint',
      type: 'Mild, soft leaves',
    },
  ],
  notes:
    'It spreads by runners and will take over a bed. Plant it in a large pot, or in a bottomless bucket sunk into the soil with the rim showing.',
  sources: [
    'https://www.rhs.org.uk/herbs/mint/grow-your-own',
    'https://www.kingsseeds.com/80231-Herb-Mint-Green-Perennial',
  ],
  quality: 'reviewed',
} satisfies Crop;
