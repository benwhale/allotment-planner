import type { Crop } from '../../domain/types';

export default {
  id: 'autumn-raspberry',
  name: 'Raspberry, autumn fruiting',
  aliases: ['raspberries', 'autumn raspberry', 'raspberry canes', 'primocane raspberry'],
  binomial: 'Rubus idaeus',
  family: 'rosaceae',
  rotationGroup: 'perennial',
  category: 'fruit',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'cane-fruit',
  colour: '#D13A57',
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
  daysToMaturity: [240, 300],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 60,
    pickEveryDays: 3,
    keepsDays: 2,
    endsWith: ['frost'],
    readyWhen: 'Fully coloured, and the berry slides off its white plug. Pick on a dry day.',
  },
  spacing: {
    inRowCm: 45,
    betweenRowCm: 180,
  },
  height: {
    cm: 140,
    needsSupport: true,
  },
  supports: ['wires', 'stakes-and-string'],
  spreadCm: 60,
  water: {
    need: 'medium',
    kc: [0.4, 1.05, 0.6],
    stageDays: [25, 45, 70, 50],
    rootDepthCm: 40,
    depletionP: 0.45,
    criticalStages: ['flowering', 'while the fruit swells'],
  },
  feed: 'moderate',
  manure: 'ok',
  ph: [5.5, 6.5],
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [
    {
      problemId: 'spotted-wing-drosophila',
      severity: 2,
    },
    {
      problemId: 'birds',
      severity: 1,
    },
    {
      problemId: 'grey-mould',
      severity: 2,
    },
    {
      problemId: 'raspberry-beetle',
      severity: 1,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
    {
      problemId: 'crown-rot',
      severity: 1,
    },
    { problemId: 'cane-blight', severity: 1 },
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
      key: 'first-flower',
      label: 'First flowers open',
      daysToFirstHarvest: [30, 45],
    },
    {
      key: 'colouring',
      label: 'First berry turning pink',
      daysToFirstHarvest: [2, 5],
    },
    {
      key: 'cropping-slowing',
      label: 'Berries small and slow to colour',
      daysToFirstHarvest: [0, 0],
    },
  ],
  perennial: {
    harvestWindows: [['08-10', '10-15']],
    yearsToFirstHarvest: 0.7,
    yearlyCare: [
      {
        name: 'Cut every cane to the ground',
        window: ['02-01', '02-28'],
        note: "Last year's canes have finished. New ones carry this year's fruit.",
      },
      {
        name: 'Feed and mulch the row',
        window: ['03-01', '04-15'],
        note: 'A general feed, then about 5 cm of compost.',
      },
      {
        name: 'Thin the new shoots',
        window: ['05-10', '06-15'],
        note: 'To about 10 cm apart, keeping the strongest.',
      },
    ],
  },
  varieties: [
    {
      id: 'polka',
      name: 'Polka',
      type: 'Early',
      harvestDates: ['08-01', '10-05'],
      agm: true,
      notes: 'Large, tasty berries.',
    },
    {
      id: 'joan-j',
      name: 'Joan J',
      type: 'Early, spine-free',
      harvestDates: ['08-05', '10-10'],
      agm: true,
    },
    {
      id: 'autumn-bliss',
      name: 'Autumn Bliss',
      type: 'Mid-season',
      harvestDates: ['08-10', '10-10'],
      notes: 'The old favourite, and reliable in the north.',
    },
    {
      id: 'himbo-top',
      name: 'Himbo Top',
      type: 'Mid-season',
      harvestDates: ['08-10', '10-15'],
      agm: true,
    },
    {
      id: 'autumn-treasure',
      name: 'Autumn Treasure',
      type: 'Late, spine-free',
      harvestDates: ['08-18', '10-20'],
    },
    {
      id: 'all-gold',
      name: 'All Gold',
      type: 'Yellow',
      harvestDates: ['08-15', '10-20'],
      agm: true,
      notes: 'Birds take less interest in yellow fruit.',
    },
  ],
  notes:
    'The easiest raspberry. It fruits on canes grown the same year, so you cut everything down each February and can pick in the first autumn. Often needs only a string along each side.',
  sources: [
    'https://www.rhs.org.uk/fruit/raspberries/grow-your-own',
    'https://www.kingsseeds.com/93008-raspberries-polka-autumn-fruiting-12-canes',
    'https://www.kingsseeds.com/93064-raspberries-all-gold-12-canes',
    'https://www.kingsseeds.com/93034-raspberries-autumn-treasure-12-canes',
  ],
  quality: 'reviewed',
} satisfies Crop;
