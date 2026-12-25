import type { Crop } from '../../domain/types';

export default {
  id: 'mangetout',
  name: 'Mangetout and sugar snap pea',
  aliases: [
    'mangetout',
    'mange tout',
    'sugar snap',
    'sugar snaps',
    'sugarsnap pea',
    'snap pea',
    'snow pea',
    'sugar pea',
    'edible podded pea',
  ],
  binomial: 'Pisum sativum',
  family: 'fabaceae',
  rotationGroup: 'legume',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'legume-climbing',
  colour: '#A2C76A',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [-8.5, 5],
      depthCm: 5,
      germinationDays: [7, 21],
      minSoilTempC: 8,
      lastSowDate: '07-07',
      frostShift: 'with-frost',
    },
    {
      id: 'indoor-sow',
      label: 'Start in guttering or pots, plant out',
      anchor: 'last-frost',
      sowWeeks: [-13, -7],
      depthCm: 3,
      germinationDays: [6, 12],
      weeksToTransplant: 4,
      hardenOffDays: 7,
      plantOutWeeks: [-8.5, -3],
      holdDaysMax: 10,
      frostShift: 'with-frost',
      daysToMaturity: [98, 116],
    },
  ],
  daysToMaturity: [77, 102],
  maturityFrom: 'sow',
  harvest: {
    style: 'pick-over',
    durationDays: 24,
    pickEveryDays: 3,
    keepsDays: 3,
    endsWith: ['heat', 'mildew'],
    readyWhen:
      'Mangetout: the pods are about 7 cm long and still flat. Sugar snaps: the pods are plump but snap cleanly in two.',
  },
  spacing: {
    inRowCm: 5,
    betweenRowCm: 60,
  },
  height: {
    cm: 90,
    needsSupport: true,
  },
  supports: ['net', 'sticks'],
  spreadCm: 20,
  water: {
    need: 'medium',
    kc: [0.5, 1.15, 1.1],
    stageDays: [25, 30, 35, 15],
    rootDepthCm: 60,
    depletionP: 0.35,
    criticalStages: ['the start of flowering', 'while you are picking'],
  },
  feed: 'light',
  manure: 'ok',
  ph: [6, 7.5],
  sun: 'full',
  succession: {
    intervalDays: 21,
    maxSowings: 5,
  },
  goodAfter: ['brassica', 'cucurbit', 'solanaceae'],
  goodBefore: ['brassica', 'leek', 'spinach'],
  problems: [
    {
      problemId: 'pigeons',
      severity: 3,
    },
    {
      problemId: 'mice',
      severity: 2,
    },
    {
      problemId: 'powdery-mildew',
      severity: 2,
    },
    {
      problemId: 'pea-and-bean-weevil',
      severity: 1,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 2,
    },
    {
      problemId: 'downy-mildew',
      severity: 1,
    },
    { problemId: 'thrips', severity: 1 },
  ],
  protection: [
    {
      type: 'netting',
      why: 'Pigeons and sparrows shred the young shoots',
      fromStage: 'sowDirect',
    },
  ],
  care: [
    {
      name: 'Put in sticks or netting',
      afterStage: 'firstHarvest',
      offsetDays: -52,
      note: 'Before the shoots reach about 8 cm and start to reach out for something to climb.',
      putsUpSupport: true,
    },
  ],
  milestones: [
    {
      key: 'first-flower',
      label: 'First flowers open',
      daysToFirstHarvest: [7, 14],
      note: 'Mangetout follow the flowers by a week or so. Sugar snaps need a few days more to fill out.',
    },
    {
      key: 'cropping-slowing',
      label: 'Lower leaves yellow and few new flowers',
      daysToFirstHarvest: [0, 0],
    },
  ],
  thermal: {
    baseC: 4.4,
    gddToMaturity: [580, 870],
  },
  observeHeight: true,
  seedLifeYears: [2, 3],
  varieties: [
    {
      id: 'oregon-sugar-pod',
      name: 'Oregon Sugar Pod',
      type: 'Mangetout',
      daysToMaturity: [77, 98],
      overrides: {
        height: {
          cm: 100,
          needsSupport: true,
        },
      },
    },
    {
      id: 'delikata',
      name: 'Delikata',
      type: 'Mangetout',
      daysToMaturity: [77, 98],
      overrides: {
        height: {
          cm: 75,
          needsSupport: true,
        },
      },
      agm: true,
    },
    {
      id: 'norli',
      name: 'Norli',
      type: 'Mangetout, dwarf',
      daysToMaturity: [74, 95],
      overrides: {
        height: {
          cm: 60,
          needsSupport: true,
        },
      },
      agm: true,
    },
    {
      id: 'carouby-de-maussane',
      name: 'Carouby de Maussane',
      type: 'Mangetout, tall',
      daysToMaturity: [84, 105],
      overrides: {
        spacing: {
          inRowCm: 7,
          betweenRowCm: 90,
        },
        height: {
          cm: 150,
          needsSupport: true,
        },
      },
      notes: 'Purple flowers and wide pods that are easy to see and pick.',
    },
    {
      id: 'sugar-ann',
      name: 'Sugar Ann',
      type: 'Sugar snap',
      daysToMaturity: [74, 95],
      overrides: {
        height: {
          cm: 75,
          needsSupport: true,
        },
      },
      agm: true,
      notes: 'One of the first to crop.',
    },
    {
      id: 'delikett',
      name: 'Delikett',
      type: 'Sugar snap, dwarf',
      daysToMaturity: [80, 100],
      overrides: {
        height: {
          cm: 70,
          needsSupport: true,
        },
      },
      agm: true,
      notes: 'Leave the pods a little longer and you can shell them.',
    },
    {
      id: 'cascadia',
      name: 'Cascadia',
      type: 'Sugar snap, dwarf',
      daysToMaturity: [78, 98],
      overrides: {
        height: {
          cm: 70,
          needsSupport: true,
        },
      },
      agm: true,
    },
    {
      id: 'nairobi',
      name: 'Nairobi',
      type: 'Sugar snap',
      daysToMaturity: [80, 100],
      overrides: {
        height: {
          cm: 75,
          needsSupport: true,
        },
      },
      resistances: ['powdery-mildew'],
    },
  ],
  notes:
    'You eat the whole pod, so there is no shelling and more to eat from each metre of row than ordinary peas. Missing one picking slows the plants, so go over them at least twice a week.',
  sources: [
    'https://www.rhs.org.uk/vegetables/peas/grow-your-own',
    'https://www.kingsseeds.com/30341-pea-oregon-sugar-pod-mangetout',
    'https://www.kingsseeds.com/30365-Pea-Norli-Dwarf-Sweet-Green',
    'https://www.kingsseeds.com/30337-pea-carouby-de-maussane-mangetout',
    'https://www.kingsseeds.com/30352-Pea-Delikett-PPP-APisum-sativum-BGB40557-Clot-pkt-DGB',
    'https://www.kingsseeds.com/30361-pea-snap-pea-nairobi',
  ],
  quality: 'reviewed',
} satisfies Crop;
