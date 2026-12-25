import type { Crop } from '../../domain/types';

export default {
  id: 'summer-raspberry',
  name: 'Raspberry, summer fruiting',
  aliases: ['raspberries', 'summer raspberry', 'raspberry canes'],
  binomial: 'Rubus idaeus',
  family: 'rosaceae',
  rotationGroup: 'perennial',
  category: 'fruit',
  lifecycle: 'perennial',
  hardiness: 'hardy',
  glyph: 'cane-fruit',
  colour: '#C22A4B',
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
  daysToMaturity: [540, 600],
  maturityFrom: 'transplant',
  harvest: {
    style: 'pick-over',
    durationDays: 28,
    pickEveryDays: 3,
    keepsDays: 2,
    readyWhen: 'Fully coloured, and the berry slides off its white plug. Pick on a dry day.',
  },
  spacing: {
    inRowCm: 45,
    betweenRowCm: 180,
  },
  height: {
    cm: 180,
    needsSupport: true,
  },
  supports: ['wires'],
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
      problemId: 'raspberry-beetle',
      severity: 3,
    },
    {
      problemId: 'birds',
      severity: 2,
    },
    {
      problemId: 'grey-mould',
      severity: 2,
    },
    {
      problemId: 'spotted-wing-drosophila',
      severity: 2,
    },
    {
      problemId: 'aphids',
      severity: 1,
    },
    {
      problemId: 'crown-rot',
      severity: 1,
    },
    { problemId: 'cane-blight', severity: 2 },
  ],
  protection: [
    {
      type: 'netting',
      why: 'Birds strip ripening fruit',
    },
  ],
  care: [
    {
      name: 'Cut new canes to 25 cm',
      afterStage: 'plantOut',
      offsetDays: 0,
      note: 'For strong new growth. Do it only once: older canes, and plants sold as long canes, would lose their next crop.',
    },
  ],
  milestones: [
    {
      key: 'bud-burst',
      label: "Buds opening on last year's canes",
      daysToFirstHarvest: [85, 110],
    },
    {
      key: 'first-flower',
      label: 'First flowers open',
      daysToFirstHarvest: [30, 45],
      note: 'Time to put the net on, once bees have done their work.',
    },
    {
      key: 'colouring',
      label: 'First berry turning pink',
      daysToFirstHarvest: [2, 5],
    },
  ],
  perennial: {
    harvestWindows: [['06-22', '08-05']],
    yearsToFirstHarvest: 1.5,
    yearlyCare: [
      {
        name: 'Feed and mulch the row',
        window: ['03-01', '04-15'],
        note: 'A general feed, then about 5 cm of compost. Mushroom compost is too limy.',
      },
      {
        name: 'Pull up stray suckers',
        window: ['05-01', '07-31'],
        note: 'Any that come up between the rows.',
      },
      {
        name: 'Put the net on',
        window: ['05-25', '06-20'],
      },
      {
        name: 'Cut out the canes that fruited',
        window: ['07-25', '09-15'],
        note: 'At soil level. Tie in the best six to eight new ones for each plant, 8 to 10 cm apart.',
      },
      {
        name: 'Shorten tall canes',
        window: ['02-10', '03-10'],
        note: 'To about 15 cm above the top wire.',
      },
    ],
  },
  varieties: [
    {
      id: 'malling-minerva',
      name: 'Malling Minerva',
      type: 'Early',
      harvestDates: ['06-15', '07-12'],
      agm: true,
    },
    {
      id: 'glen-ample',
      name: 'Glen Ample',
      type: 'Mid-season, spine-free',
      harvestDates: ['06-28', '07-28'],
      agm: true,
      notes: 'Heavy crops and easy to pick.',
    },
    {
      id: 'malling-jewel',
      name: 'Malling Jewel',
      type: 'Mid-season',
      harvestDates: ['06-25', '07-22'],
      agm: true,
    },
    {
      id: 'tulameen',
      name: 'Tulameen',
      type: 'Late, long season',
      harvestDates: ['07-01', '08-08'],
      agm: true,
      notes: 'Superb flavour.',
    },
    {
      id: 'malling-admiral',
      name: 'Malling Admiral',
      type: 'Late',
      harvestDates: ['07-05', '08-05'],
      agm: true,
    },
    {
      id: 'glen-magna',
      name: 'Glen Magna',
      type: 'Late',
      harvestDates: ['07-08', '08-10'],
      agm: true,
    },
    {
      id: 'octavia',
      name: 'Octavia',
      type: 'Very late',
      harvestDates: ['07-15', '08-15'],
      agm: true,
      notes: 'Fills the gap before autumn kinds.',
    },
    {
      id: 'glen-coe',
      name: 'Glen Coe',
      type: 'Purple, mid-season',
      harvestDates: ['06-25', '07-25'],
    },
  ],
  notes:
    'Fruits on canes that grew the year before, so there is little to pick until the second summer. Plant shallowly, with the roots no deeper than 5 cm. Needs posts and wires.',
  sources: [
    'https://www.rhs.org.uk/fruit/raspberries/grow-your-own',
    'https://www.kingsseeds.com/93006-raspberries-glen-ample-12-canes',
    'https://www.kingsseeds.com/93022-raspberries-tulameen-12-canes',
    'https://www.kingsseeds.com/93074-raspberries-glen-coe',
  ],
  quality: 'reviewed',
} satisfies Crop;
