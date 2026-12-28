import type { Crop } from '../../domain/types';

export default {
  id: 'pumpkin',
  name: 'Pumpkin',
  aliases: ['pumpkins', 'halloween pumpkin', 'giant pumpkin'],
  binomial: 'Cucurbita pepo, C. maxima',
  family: 'cucurbitaceae',
  rotationGroup: 'cucurbit',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'tender',
  glyph: 'cucurbit',
  colour: '#E2711D',
  methods: [
    {
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      anchor: 'last-frost',
      sowWeeks: [-4.5, 0.5],
      depthCm: 2.5,
      germinationDays: [5, 10],
      weeksToTransplant: 4.5,
      hardenOffDays: 10,
      plantOutWeeks: [1.5, 4.5],
      minSoilTempC: 13,
      lastPlantDate: '06-20',
      holdDaysMax: 7,
      frostShift: 'with-frost',
    },
    {
      id: 'direct-sow',
      label: 'Sow in the ground',
      anchor: 'last-frost',
      sowWeeks: [1, 3],
      depthCm: 2.5,
      germinationDays: [6, 14],
      minSoilTempC: 14,
      frostShift: 'with-frost',
      daysToMaturity: [115, 140],
    },
    {
      id: 'plants',
      label: 'Buy young plants',
      anchor: 'last-frost',
      sowWeeks: [1.5, 4.5],
      hardenOffDays: 7,
      minSoilTempC: 13,
      lastPlantDate: '06-20',
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [95, 122],
  maturityFrom: 'transplant',
  harvest: {
    style: 'store',
    durationDays: 21,
    keepsDays: 28,
    endsWith: ['frost', 'mildew'],
    readyWhen:
      'Orange all over and hard to the thumbnail, with a dry stalk. Cut with a good handle of stalk before the first frost.',
  },
  spacing: {
    inRowCm: 150,
    betweenRowCm: 180,
  },
  height: {
    cm: 60,
    needsSupport: false,
  },
  spreadCm: 180,
  water: {
    need: 'medium',
    kc: [0.5, 1, 0.8],
    stageDays: [25, 35, 45, 25],
    rootDepthCm: 80,
    depletionP: 0.35,
    criticalStages: ['while they settle in', 'flowering', 'while the fruit swells'],
  },
  feed: 'heavy',
  manure: 'wants',
  ph: [6, 7],
  sun: 'full',
  goodAfter: ['legume', 'brassica', 'potato-first-early'],
  goodBefore: ['garlic', 'broad-bean', 'legume'],
  problems: [
    {
      problemId: 'slugs-and-snails',
      severity: 3,
    },
    {
      problemId: 'powdery-mildew',
      severity: 2,
    },
    {
      problemId: 'cucumber-mosaic-virus',
      severity: 1,
    },
    {
      problemId: 'poor-pollination',
      severity: 2,
    },
    {
      problemId: 'frost-damage',
      severity: 1,
    },
    { problemId: 'rats', severity: 1 },
  ],
  protection: [
    {
      type: 'fleece',
      why: 'A cold night in early June stops them dead',
      fromStage: 'plantOut',
    },
  ],
  care: [
    {
      name: 'Thin to one at each spot',
      afterStage: 'sowDirect',
      offsetDays: 24,
      note: 'If you sowed two or three seeds together. Keep the strongest and nip the others off, so that its roots stay put.',
    },
    {
      name: 'Guide the stems',
      afterStage: 'plantOut',
      offsetDays: 35,
      note: 'Coil trailing kinds round in a circle, or send them along a path or up a strong frame.',
    },
    {
      name: 'Pinch out the tips',
      afterStage: 'firstHarvest',
      offsetDays: -35,
      note: 'Once three or four fruits have set, so the plant ripens them instead of growing.',
    },
    {
      name: 'Lift the fruit off the soil',
      afterStage: 'firstHarvest',
      offsetDays: -21,
      note: 'A tile or some straw under each one stops rot. Cut away leaves that shade the fruit.',
    },
  ],
  milestones: [
    {
      key: 'first-flower',
      label: 'First flowers open',
      daysToFirstHarvest: [65, 85],
      note: 'Bees do the job, or dab pollen from a male flower into a female one.',
    },
    {
      key: 'fruit-set',
      label: 'First fruit swelling behind a closed flower',
      daysToFirstHarvest: [50, 65],
      note: 'For Halloween it needs to set by early August.',
    },
    {
      key: 'colouring',
      label: 'Skin turning orange',
      daysToFirstHarvest: [10, 28],
    },
  ],
  thermal: {
    baseC: 10,
    gddToMaturity: [560, 660],
  },
  seedLifeYears: [4, 6],
  varieties: [
    {
      id: 'jack-olantern',
      name: "Jack O'Lantern",
      type: 'Carving, trailing',
      notes: 'The standard size for Halloween.',
    },
    {
      id: 'racer',
      name: 'Racer',
      type: 'Carving, semi-bush',
      daysToMaturity: [88, 110],
      overrides: {
        spacing: {
          inRowCm: 120,
          betweenRowCm: 120,
        },
      },
    },
    {
      id: 'jack-be-little',
      name: 'Jack Be Little',
      type: 'Tiny, trailing',
      daysToMaturity: [88, 110],
      overrides: {
        spacing: {
          inRowCm: 90,
          betweenRowCm: 120,
        },
      },
    },
    {
      id: 'hundredweight',
      name: 'Hundredweight',
      type: 'Very large, trailing',
      daysToMaturity: [105, 128],
      overrides: {
        spacing: {
          inRowCm: 180,
          betweenRowCm: 200,
        },
      },
      notes: 'Leave one or two fruits on a plant for a monster.',
    },
    {
      id: 'atlantic-giant',
      name: 'Atlantic Giant',
      type: 'Giant, trailing',
      daysToMaturity: [112, 135],
      overrides: {
        spacing: {
          inRowCm: 240,
          betweenRowCm: 240,
        },
      },
      notes: 'For the show bench. Leave one fruit on each plant.',
    },
  ],
  notes:
    'Needs a lot of room, food and water. Let the stems wander under sweetcorn to save space. Dried in the sun for ten days they keep for three months or more, but most winter squash taste better.',
  sources: [
    'https://www.rhs.org.uk/vegetables/pumpkins/grow-your-own',
    'https://www.kingsseeds.com/12305-Pumpkin-Jack-OLantern',
    'https://www.kingsseeds.com/12356-Pumpkin-Racer-F1',
    'https://www.kingsseeds.com/12304-Pumpkin-Jack-be-Little',
    'https://www.kingsseeds.com/12303-Pumpkin-Hundredweight-Cucubita-maxima',
  ],
  quality: 'reviewed',
} satisfies Crop;
