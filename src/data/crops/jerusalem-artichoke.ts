import type { Crop } from '../../domain/types';

export default {
  id: 'jerusalem-artichoke',
  name: 'Jerusalem artichoke',
  aliases: ['jerusalem artichokes', 'sunchoke', 'sunroot', 'fartichoke'],
  binomial: 'Helianthus tuberosus',
  family: 'asteraceae',
  rotationGroup: 'perennial',
  category: 'veg',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'root',
  colour: '#B99B63',
  methods: [
    {
      id: 'tubers',
      label: 'Plant tubers',
      anchor: 'fixed',
      sowDates: ['02-10', '04-30'],
      depthCm: 12,
      germinationDays: [21, 45],
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [200, 260],
  maturityFrom: 'transplant',
  harvest: {
    style: 'stand',
    durationDays: 120,
    pickEveryDays: 10,
    keepsDays: 60,
    readyWhen:
      'The leaves have turned yellow. Cut the stems down and dig tubers as you need them, because they shrivel once lifted.',
  },
  spacing: {
    inRowCm: 30,
    betweenRowCm: 100,
  },
  height: {
    cm: 270,
    needsSupport: true,
  },
  supports: ['stakes-and-string'],
  spreadCm: 45,
  water: {
    need: 'low',
    kc: [0.5, 1.05, 0.75],
    stageDays: [40, 50, 90, 40],
    rootDepthCm: 80,
    depletionP: 0.5,
    criticalStages: ['dry spells in late summer'],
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
      severity: 2,
    },
    {
      problemId: 'wind-damage',
      severity: 2,
    },
  ],
  protection: [],
  care: [],
  perennial: {
    harvestWindows: [['11-01', '03-10']],
    yearsToFirstHarvest: 0.7,
    yearlyCare: [
      {
        name: 'Earth up the stems',
        window: ['05-10', '06-15'],
        note: 'When they are about 30 cm tall, draw up 15 cm of soil to steady them.',
      },
      {
        name: 'Hold up the stems',
        window: ['06-10', '07-10'],
        note: 'Only on a windy plot. Canes round the outside, with string between them.',
        putsUpSupport: true,
      },
      {
        name: 'Shorten the stems',
        window: ['07-20', '08-31'],
        note: 'To about 1.5 m, so autumn wind does not rock them. Take off the flowers.',
      },
      {
        name: 'Cut down to stumps',
        window: ['10-20', '11-30'],
        note: 'To about 8 cm once yellow. Leave the tops over the stumps to keep frost out of the soil.',
      },
      {
        name: 'Dig out every tuber',
        window: ['02-15', '03-31'],
        note: 'Save a few to replant. Any piece left behind grows again.',
      },
    ],
  },
  varieties: [
    {
      id: 'fuseau',
      name: 'Fuseau',
      type: 'Long, smooth',
      notes: 'The easiest to peel.',
    },
    {
      id: 'dwarf-sunray',
      name: 'Dwarf Sunray',
      type: 'Shorter',
      overrides: {
        height: {
          cm: 200,
          needsSupport: true,
        },
      },
    },
  ],
  notes:
    'Very easy and very tall. A row makes a windbreak, so keep it on the north side where it shades nothing. Once planted it is hard to get rid of.',
  sources: [
    'https://www.rhs.org.uk/vegetables/jerusalem-artichokes/grow-your-own',
    'https://www.kingsseeds.com/91023-artichoke-jerusalem-originals-10-tubers',
  ],
  quality: 'reviewed',
} satisfies Crop;
