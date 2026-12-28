import type { Crop } from '../../domain/types';

export default {
  id: 'rocket',
  name: 'Rocket',
  aliases: ['salad rocket', 'arugula', 'roquette', 'rucola'],
  binomial: 'Eruca vesicaria',
  family: 'brassicaceae',
  rotationGroup: 'brassica',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'salad',
  colour: '#6FA24B',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow where it will grow',
      anchor: 'last-frost',
      sowWeeks: [-6, 16],
      depthCm: 1,
      germinationDays: [4, 8],
      minSoilTempC: 7,
      lastSowDate: '09-10',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [28, 45],
  maturityFrom: 'sow',
  harvest: {
    style: 'cut-and-come-again',
    durationDays: 28,
    pickEveryDays: 7,
    keepsDays: 7,
    endsWith: ['bolting'],
    readyWhen: 'Leaves are as long as your finger. Snip what you need and leave 3 cm to regrow.',
  },
  spacing: {
    inRowCm: 15,
    betweenRowCm: 15,
  },
  height: {
    cm: 25,
    needsSupport: false,
  },
  spreadCm: 15,
  water: {
    need: 'medium',
    kc: [0.7, 1, 0.95],
    stageDays: [8, 12, 20, 12],
    rootDepthCm: 20,
    depletionP: 0.3,
    criticalStages: ['throughout, because dry plants run to flower'],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'part',
  succession: {
    intervalDays: 21,
    maxSowings: 7,
  },
  goodAfter: ['legume', 'solanaceae', 'flexible'],
  goodBefore: ['flexible', 'legume', 'umbellifer'],
  problems: [
    {
      problemId: 'flea-beetle',
      severity: 3,
    },
    {
      problemId: 'bolting',
      severity: 2,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'mesh',
      why: 'Stops flea beetle peppering the leaves with holes',
      fromStage: 'sowDirect',
    },
  ],
  care: [
    {
      name: 'Thin the seedlings',
      afterStage: 'sowDirect',
      offsetDays: 21,
      note: 'To about 15 cm apart, because crowded plants bolt sooner. Eat the thinnings. There is no need if you cut them as baby leaves.',
    },
  ],
  milestones: [
    {
      key: 'bolting',
      label: 'A flower stalk in the middle',
      daysToFirstHarvest: [0, 0],
      note: 'The leaves turn hot. Eat the flowers and sow some more.',
    },
  ],
  thermal: {
    baseC: 4,
    gddToMaturity: [200, 360],
  },
  seedLifeYears: [4, 6],
  varieties: [
    {
      id: 'victoria',
      name: 'Victoria',
      type: 'Salad rocket',
      notes: 'Rounded leaves and a strong flavour.',
    },
    {
      id: 'sky-rocket',
      name: 'Sky Rocket',
      type: 'Salad rocket, upright',
    },
    {
      id: 'runway',
      name: 'Runway',
      type: 'Salad rocket, cut leaves',
    },
    {
      id: 'wild-rocket',
      name: 'Wild Rocket',
      type: 'Perennial, slower',
      daysToMaturity: [50, 75],
      overrides: {
        spacing: {
          inRowCm: 15,
          betweenRowCm: 20,
        },
      },
      notes:
        'A different plant with thin, peppery leaves. Slower to bolt, and often comes back next year.',
    },
  ],
  notes:
    'Best in spring and early autumn. Summer sowings bolt within weeks, so give them light shade and keep them damp.',
  sources: [
    'https://www.rhs.org.uk/vegetables/rocket/grow-your-own',
    'https://www.kingsseeds.com/85262-Rocket-Salad-Eurica-sativa',
    'https://www.kingsseeds.com/15261-Herb-Rocket-Wild-Diplotaxis-tenuifolia',
  ],
  quality: 'reviewed',
} satisfies Crop;
