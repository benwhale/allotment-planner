import type { Crop } from '../../domain/types';

export default {
  id: 'redcurrant',
  name: 'Redcurrant and whitecurrant',
  aliases: [
    'redcurrants',
    'red currant',
    'whitecurrant',
    'white currant',
    'whitecurrants',
    'currants',
  ],
  binomial: 'Ribes rubrum',
  family: 'grossulariaceae',
  rotationGroup: 'perennial',
  category: 'fruit',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'soft-fruit',
  colour: '#D4242B',
  methods: [
    {
      id: 'bare-root',
      label: 'Plant bare-root bushes',
      anchor: 'fixed',
      sowDates: ['11-01', '03-15'],
      pace: 'calendar',
      frostShift: 'none',
    },
    {
      id: 'plants',
      label: 'Plant from pots',
      anchor: 'fixed',
      sowDates: ['10-01', '04-30'],
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [540, 620],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 24,
    pickEveryDays: 7,
    keepsDays: 14,
    readyWhen:
      'Every currant on the string is bright and juicy. Pick whole strings and strip them with a fork.',
  },
  spacing: {
    inRowCm: 135,
    betweenRowCm: 150,
  },
  height: {
    cm: 130,
    needsSupport: false,
  },
  spreadCm: 130,
  water: {
    need: 'medium',
    kc: [0.4, 1.05, 0.6],
    stageDays: [25, 45, 70, 50],
    rootDepthCm: 60,
    depletionP: 0.5,
    criticalStages: ['while the fruit swells'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [6, 7],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'birds',
      severity: 3,
    },
    {
      problemId: 'gooseberry-sawfly',
      severity: 2,
    },
    {
      problemId: 'aphids',
      severity: 2,
    },
    { problemId: 'currant-blister-aphid', severity: 1 },
    { problemId: 'spotted-wing-drosophila', severity: 1 },
  ],
  protection: [
    {
      type: 'netting',
      why: 'Birds strip ripening fruit',
    },
  ],
  care: [],
  milestones: [
    {
      key: 'bud-burst',
      label: 'Buds breaking',
      daysToFirstHarvest: [105, 130],
    },
    {
      key: 'full-flower',
      label: 'In flower, with small green tassels',
      daysToFirstHarvest: [70, 85],
    },
    {
      key: 'colouring',
      label: 'Green fruit turning colour',
      daysToFirstHarvest: [10, 20],
    },
  ],
  perennial: {
    harvestWindows: [['07-05', '08-15']],
    yearsToFirstHarvest: 1.5,
    yearlyCare: [
      {
        name: 'Prune in late winter',
        window: ['02-01', '03-15'],
        note: "Keep an open cup of eight to ten main stems. Shorten last year's side shoots to one or two buds.",
      },
      {
        name: 'Feed and mulch',
        window: ['02-15', '03-31'],
        note: 'High-potash feed, then compost.',
      },
      {
        name: 'Put the net on',
        window: ['06-01', '06-25'],
        note: 'Birds clear a bush in a morning.',
      },
      {
        name: 'Shorten new side shoots',
        window: ['06-20', '07-15'],
        note: 'To about five leaves, to let the sun in.',
      },
    ],
  },
  varieties: [
    {
      id: 'jonkheer-van-tets',
      name: 'Jonkheer van Tets',
      type: 'Red, early',
      harvestDates: ['06-28', '07-18'],
      agm: true,
    },
    {
      id: 'stanza',
      name: 'Stanza',
      type: 'Red, mid-season',
      harvestDates: ['07-12', '08-05'],
      agm: true,
    },
    {
      id: 'red-lake',
      name: 'Red Lake',
      type: 'Red, mid-season',
      harvestDates: ['07-20', '08-12'],
      agm: true,
    },
    {
      id: 'rovada',
      name: 'Rovada',
      type: 'Red, late',
      harvestDates: ['07-22', '08-22'],
      agm: true,
      notes: 'Long strings of large fruit.',
    },
    {
      id: 'white-grape',
      name: 'White Grape',
      type: 'White',
      harvestDates: ['07-10', '08-05'],
      agm: true,
    },
    {
      id: 'blanka',
      name: 'Blanka',
      type: 'White, late',
      harvestDates: ['07-20', '08-15'],
      agm: true,
    },
  ],
  notes:
    'Fruits on old wood, so prune it like a gooseberry and not like a blackcurrant. It puts up with part shade and makes a neat cordon against a fence, 30 to 40 cm apart.',
  sources: [
    'https://www.rhs.org.uk/fruit/redcurrants/grow-your-own',
    'https://www.kingsseeds.com/93012-currants-rovada-red-1-bush',
    'https://www.kingsseeds.com/93014-currants-blanka-white-1-bush',
  ],
  quality: 'reviewed',
} satisfies Crop;
