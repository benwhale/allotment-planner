import type { Crop } from '../../domain/types';

export default {
  id: 'cherry',
  name: 'Cherry',
  aliases: [
    'cherries',
    'cherry tree',
    'sweet cherry',
    'acid cherry',
    'sour cherry',
    'morello cherry',
  ],
  binomial: 'Prunus avium, P. cerasus',
  family: 'rosaceae',
  rotationGroup: 'perennial',
  category: 'fruit',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'tree',
  colour: '#A3142E',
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
      sowDates: ['10-15', '04-15'],
      pace: 'calendar',
      frostShift: 'none',
    },
  ],
  daysToMaturity: [1095, 1825],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 18,
    pickEveryDays: 4,
    keepsDays: 5,
    readyWhen:
      "Fully coloured and sweet to taste. Cut the stalks with scissors, because pulling bruises next year's buds.",
  },
  spacing: {
    inRowCm: 300,
    betweenRowCm: 350,
  },
  height: {
    cm: 300,
    needsSupport: true,
  },
  spreadCm: 300,
  water: {
    need: 'low',
    kc: [0.5, 1, 0.75],
    stageDays: [20, 50, 110, 40],
    rootDepthCm: 100,
    depletionP: 0.5,
    criticalStages: ['the first two summers', 'while the fruit swells'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [6.5, 7],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'birds',
      severity: 3,
    },
    {
      problemId: 'silver-leaf',
      severity: 3,
    },
    {
      problemId: 'bacterial-canker',
      severity: 3,
    },
    {
      problemId: 'blackfly',
      severity: 2,
    },
    {
      problemId: 'brown-rot',
      severity: 2,
    },
    {
      problemId: 'fruit-splitting',
      severity: 2,
    },
    {
      problemId: 'frost-damage',
      severity: 2,
    },
    {
      problemId: 'spotted-wing-drosophila',
      severity: 2,
    },
    { problemId: 'winter-moth', severity: 1 },
    { problemId: 'pear-slugworm', severity: 1 },
  ],
  protection: [
    {
      type: 'netting',
      why: 'Birds strip ripening fruit',
    },
    {
      type: 'fleece',
      why: 'Blossom opens in April and frost kills it',
    },
  ],
  care: [],
  milestones: [
    {
      key: 'bud-burst',
      label: 'Buds swelling and showing white',
      daysToFirstHarvest: [90, 125],
    },
    {
      key: 'full-flower',
      label: 'In full blossom',
      daysToFirstHarvest: [75, 105],
    },
    {
      key: 'colouring',
      label: 'Green fruit turning yellow or pink',
      daysToFirstHarvest: [12, 22],
      note: 'The net needs to be on by now.',
    },
  ],
  perennial: {
    harvestWindows: [['06-28', '08-20']],
    yearsToFirstHarvest: 3.25,
    yearlyCare: [
      {
        name: 'Mulch round the tree',
        window: ['02-15', '04-15'],
        note: 'Compost or rotted manure, clear of the trunk.',
      },
      {
        name: 'Cover blossom on frosty nights',
        window: ['03-25', '05-01'],
        note: 'Take the fleece off by day for the bees.',
      },
      {
        name: 'Put the net on',
        window: ['05-25', '06-20'],
      },
      {
        name: 'Prune, summer only',
        window: ['07-15', '08-31'],
        note: 'After picking. Never in winter: cuts made then let in silver leaf and canker.',
      },
    ],
  },
  varieties: [
    {
      id: 'sunburst',
      name: 'Sunburst',
      type: 'Sweet, self-fertile',
      harvestDates: ['07-05', '07-25'],
    },
    {
      id: 'summer-sun',
      name: 'Summer Sun',
      type: 'Sweet',
      harvestDates: ['07-08', '07-28'],
      agm: true,
      notes: 'Copes with cooler sites, but needs a partner.',
    },
    {
      id: 'stella',
      name: 'Stella',
      type: 'Sweet, self-fertile',
      harvestDates: ['07-12', '08-01'],
      agm: true,
      notes: 'The usual choice for a single tree.',
    },
    {
      id: 'kordia',
      name: 'Kordia',
      type: 'Sweet',
      harvestDates: ['07-15', '08-05'],
      resistances: ['fruit-splitting'],
      agm: true,
      notes: 'Needs a partner.',
    },
    {
      id: 'lapins',
      name: 'Lapins',
      type: 'Sweet, self-fertile',
      harvestDates: ['07-18', '08-08'],
      agm: true,
    },
    {
      id: 'sweetheart',
      name: 'Sweetheart',
      type: 'Sweet, self-fertile, late',
      harvestDates: ['08-01', '08-25'],
      agm: true,
    },
    {
      id: 'morello',
      name: 'Morello',
      type: 'Acid, self-fertile',
      harvestDates: ['07-25', '08-31'],
      agm: true,
      notes: 'For cooking. Happy on a north-facing fence.',
    },
  ],
  notes:
    'Birds will take the lot unless you net it, so choose Gisela 5 rootstock, which stays about 2.5 to 3 m tall. On Colt a tree can reach 6 m.',
  sources: [
    'https://www.rhs.org.uk/fruit/cherries/grow-your-own',
    'https://www.rhs.org.uk/fruit/fruit-trees/rootstocks',
  ],
  quality: 'reviewed',
} satisfies Crop;
