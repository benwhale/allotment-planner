import type { Crop } from '../../domain/types';

export default {
  id: 'winter-radish',
  name: 'Winter radish and mooli',
  aliases: [
    'mooli',
    'daikon',
    'black radish',
    'black spanish radish',
    'japanese radish',
    'chinese radish',
  ],
  binomial: 'Raphanus sativus',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'biennial',
  hardiness: 'half-hardy',
  glyph: 'root',
  colour: '#3F3A44',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow where it will grow',
      anchor: 'last-frost',
      sowWeeks: [6, 13],
      depthCm: 2,
      germinationDays: [3, 8],
      minSoilTempC: 10,
      lastSowDate: '08-20',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [60, 100],
  maturityFrom: 'sow',
  harvest: {
    style: 'stand',
    durationDays: 45,
    keepsDays: 30,
    endsWith: ['frost'],
    readyWhen:
      'Round kinds are 5 to 8 cm across, and mooli is as long as a carrot or longer. Lift before hard frost.',
  },
  spacing: {
    inRowCm: 17,
    betweenRowCm: 25,
  },
  height: {
    cm: 35,
    needsSupport: false,
  },
  spreadCm: 25,
  water: {
    need: 'medium',
    kc: [0.7, 1, 0.9],
    stageDays: [12, 25, 40, 20],
    rootDepthCm: 35,
    depletionP: 0.35,
    criticalStages: ['while the roots swell'],
  },
  feed: 'light',
  manure: 'avoid-fresh',
  ph: [6, 7.5],
  sun: 'full',
  goodAfter: ['legume', 'potato-first-early', 'garlic'],
  goodBefore: ['legume', 'solanaceae'],
  problems: [
    {
      problemId: 'flea-beetle',
      severity: 2,
    },
    {
      problemId: 'cabbage-root-fly',
      severity: 2,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 2,
    },
    {
      problemId: 'clubroot',
      severity: 2,
    },
    {
      problemId: 'bolting',
      severity: 2,
    },
  ],
  protection: [
    {
      type: 'mesh',
      why: 'Keeps out flea beetle and root fly',
      fromStage: 'sowDirect',
    },
  ],
  care: [
    {
      name: 'Thin while small',
      afterStage: 'sowDirect',
      offsetDays: 18,
      note: 'To about 15 cm for round kinds and 20 cm for mooli.',
    },
  ],
  milestones: [
    {
      key: 'bulbing',
      label: 'The root shoulders push above the soil',
      daysToFirstHarvest: [20, 35],
    },
  ],
  thermal: {
    baseC: 2,
    gddToMaturity: [840, 1240],
  },
  seedLifeYears: [4, 5],
  varieties: [
    {
      id: 'mooli',
      name: 'Mooli',
      type: 'Long, white',
      daysToMaturity: [56, 85],
    },
    {
      id: 'black-spanish-round',
      name: 'Black Spanish Round',
      type: 'Black skin, hot',
      daysToMaturity: [75, 110],
      overrides: {
        hardiness: 'hardy',
      },
      notes: 'Keeps for months in a box of damp sand.',
    },
    {
      id: 'china-rose',
      name: 'China Rose',
      type: 'Rose pink',
      daysToMaturity: [70, 105],
      overrides: {
        hardiness: 'hardy',
      },
    },
  ],
  notes: 'Sow after midsummer. Earlier sowings run up to flower as the days lengthen.',
  sources: [
    'https://www.rhs.org.uk/vegetables/radishes/grow-your-own',
    'https://www.kingsseeds.com/85007-Radish-Mooli',
    'https://www.kingsseeds.com/13717-Radish-Black-Spanish-Round',
    'https://www.kingsseeds.com/13718-Radish-China-Rose',
  ],
  quality: 'reviewed',
} satisfies Crop;
