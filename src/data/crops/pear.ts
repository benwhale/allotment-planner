import type { Crop } from '../../domain/types';

export default {
  id: 'pear',
  name: 'Pear',
  aliases: ['pears', 'pear tree'],
  binomial: 'Pyrus communis',
  family: 'rosaceae',
  rotationGroup: 'perennial',
  category: 'fruit',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'tree',
  colour: '#B8B04A',
  methods: [
    {
      id: 'bare-root',
      label: 'Plant a bare-root tree',
      anchor: 'fixed',
      sowDates: ['11-01', '03-10'],
      pace: 'calendar',
      frostShift: 'none',
    },
    {
      id: 'plants',
      label: 'Plant a tree from a pot',
      anchor: 'fixed',
      sowDates: ['10-01', '04-15'],
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [1095, 1825],
  maturityFrom: 'transplant',
  harvest: {
    style: 'store',
    durationDays: 18,
    keepsDays: 7,
    readyWhen:
      'Lift and twist: it comes away while still hard and green. Bring it indoors to soften, because pears left on the tree rot from the middle.',
  },
  spacing: {
    inRowCm: 350,
    betweenRowCm: 400,
  },
  height: {
    cm: 350,
    needsSupport: true,
  },
  spreadCm: 350,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.75],
    stageDays: [20, 50, 110, 40],
    rootDepthCm: 100,
    depletionP: 0.5,
    criticalStages: ['the first two summers', 'while the fruit swells'],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'pear-rust',
      severity: 2,
    },
    {
      problemId: 'pear-midge',
      severity: 2,
    },
    {
      problemId: 'codling-moth',
      severity: 1,
    },
    {
      problemId: 'apple-scab',
      severity: 2,
    },
    {
      problemId: 'brown-rot',
      severity: 1,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
    {
      problemId: 'frost-damage',
      severity: 2,
    },
    { problemId: 'fireblight', severity: 3 },
    { problemId: 'winter-moth', severity: 1 },
    { problemId: 'pear-slugworm', severity: 1 },
    { problemId: 'apple-canker', severity: 1 },
  ],
  protection: [
    {
      type: 'fleece',
      why: 'Blossom opens in April and frost kills it',
    },
  ],
  care: [],
  milestones: [
    {
      key: 'bud-burst',
      label: 'Buds swelling and showing green',
      daysToFirstHarvest: [150, 185],
    },
    {
      key: 'full-flower',
      label: 'In full blossom',
      daysToFirstHarvest: [125, 165],
    },
    {
      key: 'fruit-set',
      label: 'Small fruits after petals fall',
      daysToFirstHarvest: [110, 150],
      note: 'Fruitlets that swell fast, blacken and drop have pear midge. Pick them up and bin them.',
    },
  ],
  perennial: {
    harvestWindows: [['08-25', '10-20']],
    yearsToFirstHarvest: 3.25,
    yearlyCare: [
      {
        name: 'Winter prune free-standing trees',
        window: ['11-15', '03-01'],
        note: "Shorten last year's growth by a third and keep the middle open.",
      },
      {
        name: 'Mulch round the tree',
        window: ['02-15', '04-15'],
        note: 'At least 5 cm of compost or rotted manure, clear of the trunk.',
      },
      {
        name: 'Cover blossom on frosty nights',
        window: ['04-05', '05-15'],
      },
      {
        name: 'Thin the fruit',
        window: ['06-20', '07-20'],
        note: 'To one or two in each cluster, 10 to 15 cm apart.',
      },
      {
        name: 'Summer prune trained trees',
        window: ['07-25', '08-31'],
        note: 'Cordons and espaliers only.',
      },
    ],
  },
  varieties: [
    {
      id: 'beth',
      name: 'Beth',
      type: 'Eating, early',
      harvestDates: ['08-25', '09-12'],
      agm: true,
      notes: 'Compact, small and sweet.',
    },
    {
      id: 'williams-bon-chretien',
      name: "Williams' Bon Chrétien",
      type: 'Eating and cooking, early',
      harvestDates: ['09-01', '09-18'],
      notes: 'Pick early and eat within a week or two of softening.',
    },
    {
      id: 'beurre-hardy',
      name: 'Beurré Hardy',
      type: 'Eating, mid-season',
      harvestDates: ['09-12', '10-01'],
      agm: true,
    },
    {
      id: 'concorde',
      name: 'Concorde',
      type: 'Eating, mid-season',
      harvestDates: ['09-20', '10-10'],
      agm: true,
      notes: 'Compact and reliable.',
    },
    {
      id: 'conference',
      name: 'Conference',
      type: 'Eating and cooking, mid-season',
      harvestDates: ['09-20', '10-12'],
      agm: true,
      notes: 'The easiest, and sets some fruit without a partner.',
    },
    {
      id: 'doyenne-du-comice',
      name: 'Doyenné du Comice',
      type: 'Eating, late',
      harvestDates: ['10-01', '10-20'],
      agm: true,
      notes: 'The finest flavour, but wants a warm wall and a partner.',
    },
  ],
  notes:
    'Flowers before apples, so it needs a more sheltered spot. Quince C keeps a tree to about 2.5 to 3 m and Quince A to about 3 to 4.5 m. Most pears crop only with a second variety nearby.',
  sources: [
    'https://www.rhs.org.uk/fruit/pears/grow-your-own',
    'https://www.rhs.org.uk/fruit/fruit-trees/rootstocks',
    'https://www.nationalfruitcollection.org.uk/full2.php?id=7207&&fruit=pear',
    'https://www.nationalfruitcollection.org.uk/full2.php?id=7205&&fruit=pear',
    'https://www.nationalfruitcollection.org.uk/full2.php?id=7251&&fruit=pear',
  ],
  quality: 'reviewed',
} satisfies Crop;
