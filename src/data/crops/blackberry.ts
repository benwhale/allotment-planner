import type { Crop } from '../../domain/types';

export default {
  id: 'blackberry',
  name: 'Blackberry and hybrids',
  aliases: ['blackberries', 'bramble', 'brambles', 'hybrid berry', 'thornless blackberry'],
  binomial: 'Rubus fruticosus',
  family: 'rosaceae',
  rotationGroup: 'perennial',
  category: 'fruit',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'cane-fruit',
  colour: '#3A2142',
  methods: [
    {
      id: 'bare-root',
      label: 'Plant bare-root canes',
      anchor: 'fixed',
      sowDates: ['11-01', '03-20'],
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
  daysToMaturity: [560, 640],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 42,
    pickEveryDays: 4,
    keepsDays: 4,
    endsWith: ['frost'],
    readyWhen:
      'Fully coloured, and the berry comes away with the lightest pull. Blackberries keep their plug, unlike raspberries.',
  },
  spacing: {
    inRowCm: 250,
    betweenRowCm: 250,
  },
  height: {
    cm: 180,
    needsSupport: true,
  },
  supports: ['wires'],
  spreadCm: 250,
  water: {
    need: 'medium',
    kc: [0.4, 1.05, 0.6],
    stageDays: [25, 45, 80, 50],
    rootDepthCm: 60,
    depletionP: 0.5,
    criticalStages: ['while the fruit swells'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [5.5, 7],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'raspberry-beetle',
      severity: 2,
    },
    {
      problemId: 'spotted-wing-drosophila',
      severity: 2,
    },
    {
      problemId: 'birds',
      severity: 2,
    },
    {
      problemId: 'grey-mould',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'netting',
      why: 'Birds strip ripening fruit',
    },
  ],
  care: [
    {
      name: 'Cut new plants to 25 cm',
      afterStage: 'plantOut',
      offsetDays: 0,
      note: 'For strong new growth. Do it only once: older canes would lose their next crop.',
    },
  ],
  milestones: [
    {
      key: 'full-flower',
      label: 'In flower',
      daysToFirstHarvest: [45, 60],
    },
    {
      key: 'colouring',
      label: 'Green fruit turning red',
      daysToFirstHarvest: [7, 16],
    },
  ],
  perennial: {
    harvestWindows: [['07-20', '09-20']],
    yearsToFirstHarvest: 1.6,
    yearlyCare: [
      {
        name: 'Feed and mulch',
        window: ['03-01', '04-15'],
      },
      {
        name: 'Tie in the new canes',
        window: ['06-01', '09-15'],
        note: 'To one side of the wires, away from the canes that are fruiting.',
      },
      {
        name: 'Cut out the canes that fruited',
        window: ['09-10', '11-15'],
        note: 'At soil level, then spread the new ones along the wires.',
      },
    ],
  },
  varieties: [
    {
      id: 'loch-tay',
      name: 'Loch Tay',
      type: 'Early, thornless',
      harvestDates: ['07-12', '08-20'],
      agm: true,
    },
    {
      id: 'karaka-black',
      name: 'Karaka Black',
      type: 'Early, thorny, long fruit',
      harvestDates: ['07-12', '08-31'],
    },
    {
      id: 'loch-ness',
      name: 'Loch Ness',
      type: 'Mid-season, thornless',
      harvestDates: ['08-05', '09-25'],
      overrides: {
        spacing: {
          inRowCm: 180,
          betweenRowCm: 200,
        },
      },
      agm: true,
      notes: 'Upright and compact, so it suits a small plot.',
    },
    {
      id: 'oregon-thornless',
      name: 'Oregon Thornless',
      type: 'Late, thornless',
      harvestDates: ['08-20', '10-05'],
      notes: 'Pretty cut leaves.',
    },
    {
      id: 'loganberry',
      name: 'Loganberry',
      type: 'Hybrid, sharp',
      harvestDates: ['07-05', '08-20'],
      agm: true,
      notes: 'Look for the thornless form. Best cooked.',
    },
    {
      id: 'tayberry',
      name: 'Tayberry',
      type: 'Hybrid, sweet',
      harvestDates: ['06-30', '08-10'],
      agm: true,
      notes: 'A cross with raspberry, with long sweet fruit.',
    },
  ],
  notes:
    'Huge crops along a fence, but give it wires about 45 cm apart and be firm with it. Fruits on canes that grew the year before. Keep tips off the ground, because they root.',
  sources: [
    'https://www.rhs.org.uk/fruit/blackberries-and-hybrid-berries/grow-your-own',
    'https://www.kingsseeds.com/93026-blackberries-loch-ness-2lt-pot',
    'https://www.kingsseeds.com/93032-Blackberry-Loch-Tay',
    'https://www.kingsseeds.com/93066-blackberry-karaka-black-3l-pot',
  ],
  quality: 'reviewed',
} satisfies Crop;
