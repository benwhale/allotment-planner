import type { Crop } from '../../domain/types';

export default {
  id: 'blackcurrant',
  name: 'Blackcurrant',
  aliases: ['blackcurrants', 'black currant', 'currants'],
  binomial: 'Ribes nigrum',
  family: 'grossulariaceae',
  rotationGroup: 'perennial',
  category: 'fruit',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'soft-fruit',
  colour: '#3B2A4A',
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
    durationDays: 21,
    pickEveryDays: 7,
    keepsDays: 7,
    readyWhen:
      'The currants have been fully black for about a week. Older kinds ripen from the top of each string, newer ones all at once.',
  },
  spacing: {
    inRowCm: 160,
    betweenRowCm: 180,
  },
  height: {
    cm: 150,
    needsSupport: false,
  },
  spreadCm: 150,
  water: {
    need: 'medium',
    kc: [0.4, 1.05, 0.6],
    stageDays: [25, 45, 70, 50],
    rootDepthCm: 60,
    depletionP: 0.5,
    criticalStages: ['while the fruit swells'],
  },
  feed: 'heavy',
  manure: 'wants',
  ph: [6, 7],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'big-bud-mite',
      severity: 3,
    },
    {
      problemId: 'birds',
      severity: 3,
    },
    {
      problemId: 'powdery-mildew',
      severity: 1,
    },
    {
      problemId: 'frost-damage',
      severity: 2,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
    { problemId: 'reversion', severity: 3 },
    { problemId: 'currant-blister-aphid', severity: 1 },
    { problemId: 'spotted-wing-drosophila', severity: 1 },
  ],
  protection: [
    {
      type: 'netting',
      why: 'Birds strip ripening fruit',
    },
    {
      type: 'fleece',
      why: 'Flowers open early and frost kills them',
    },
  ],
  care: [
    {
      name: 'Cut new bushes right down',
      afterStage: 'plantOut',
      offsetDays: 0,
      note: 'To one or two buds above the soil. It makes a strong bush from below, and is only for new ones.',
    },
  ],
  milestones: [
    {
      key: 'bud-burst',
      label: 'Buds breaking',
      daysToFirstHarvest: [105, 130],
      note: 'Fat round buds that do not open mean big bud mite. Pick them off.',
    },
    {
      key: 'full-flower',
      label: 'In full flower',
      daysToFirstHarvest: [70, 85],
    },
    {
      key: 'colouring',
      label: 'Green fruit turning red',
      daysToFirstHarvest: [10, 18],
    },
  ],
  perennial: {
    harvestWindows: [['07-01', '08-10']],
    yearsToFirstHarvest: 1.5,
    yearlyCare: [
      {
        name: 'Cut out a third of the oldest stems',
        window: ['11-15', '02-28'],
        note: 'At the base, from the fourth winter. The best fruit is on young wood.',
      },
      {
        name: 'Feed and mulch',
        window: ['02-15', '03-31'],
        note: 'A nitrogen-rich feed and a thick layer of rotted manure.',
      },
      {
        name: 'Cover flowers on frosty nights',
        window: ['04-05', '05-10'],
      },
      {
        name: 'Put the net on',
        window: ['06-05', '06-30'],
      },
    ],
  },
  varieties: [
    {
      id: 'ben-connan',
      name: 'Ben Connan',
      type: 'Early, compact',
      harvestDates: ['06-28', '07-18'],
      agm: true,
      notes: 'Large fruit on a small bush.',
    },
    {
      id: 'big-ben',
      name: 'Big Ben',
      type: 'Early, very large fruit',
      harvestDates: ['07-01', '07-22'],
      agm: true,
      notes: 'Sweet enough to eat raw.',
    },
    {
      id: 'ebony',
      name: 'Ebony',
      type: 'Mid-season, sweet',
      harvestDates: ['07-05', '07-28'],
    },
    {
      id: 'ben-sarek',
      name: 'Ben Sarek',
      type: 'Mid-season, compact',
      harvestDates: ['07-10', '08-01'],
      overrides: {
        spacing: {
          inRowCm: 120,
          betweenRowCm: 150,
        },
        height: {
          cm: 120,
          needsSupport: false,
        },
      },
    },
    {
      id: 'ben-hope',
      name: 'Ben Hope',
      type: 'Mid to late',
      harvestDates: ['07-15', '08-08'],
      resistances: ['big-bud-mite'],
    },
  ],
  notes:
    'The hungriest of the currants, and it stands heavy, damp soil better than most fruit. Plant about 5 cm deeper than it was in the pot. A good bush gives about 4.5 kg a year.',
  sources: [
    'https://www.rhs.org.uk/fruit/blackcurrants/grow-your-own',
    'https://www.kingsseeds.com/93011-currants-ben-connan-agm-black-1-bush',
    'https://www.kingsseeds.com/93029-currants-ebony-1-bush',
  ],
  quality: 'reviewed',
} satisfies Crop;
