import type { Crop } from '../../domain/types';

export default {
  id: 'potato-second-early',
  name: 'Potato, second early',
  aliases: ['potatoes', 'second earlies', 'new potatoes', 'salad potatoes', 'spuds'],
  binomial: 'Solanum tuberosum',
  family: 'solanaceae',
  rotationGroup: 'solanaceae',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'half-hardy',
  glyph: 'potato',
  colour: '#E0C68F',
  methods: [
    {
      id: 'tubers',
      label: 'Plant seed potatoes',
      anchor: 'last-frost',
      sowWeeks: [-6.5, -3],
      depthCm: 15,
      germinationDays: [18, 32],
      minSoilTempC: 7,
      frostShift: 'with-frost',
    },
  ],
  daysToMaturity: [91, 112],
  maturityFrom: 'transplant',
  harvest: {
    style: 'once',
    durationDays: 35,
    keepsDays: 28,
    endsWith: ['blight'],
    readyWhen:
      'The flowers have opened or dropped. Scrape back some soil: the tubers should be bigger than an egg.',
  },
  spacing: {
    inRowCm: 35,
    betweenRowCm: 65,
  },
  height: {
    cm: 65,
    needsSupport: false,
  },
  spreadCm: 55,
  water: {
    need: 'medium',
    kc: [0.5, 1.15, 0.75],
    stageDays: [25, 30, 40, 15],
    rootDepthCm: 45,
    depletionP: 0.35,
    criticalStages: ['tubers forming, just before flowering'],
  },
  feed: 'heavy',
  manure: 'wants',
  ph: [5, 6.5],
  sun: 'full',
  goodAfter: ['brassica', 'legume'],
  goodBefore: [
    'leek',
    'kale',
    'purple-sprouting-broccoli',
    'lettuce-loose-leaf',
    'florence-fennel',
  ],
  problems: [
    {
      problemId: 'late-blight',
      severity: 2,
    },
    {
      problemId: 'slugs-and-snails',
      severity: 2,
    },
    {
      problemId: 'frost-damage',
      severity: 2,
    },
    {
      problemId: 'potato-cyst-nematode',
      severity: 2,
    },
    {
      problemId: 'common-scab',
      severity: 1,
    },
    {
      problemId: 'wireworm',
      severity: 1,
    },
    {
      problemId: 'blackleg',
      severity: 1,
    },
  ],
  protection: [
    {
      type: 'fleece',
      why: 'Frost blackens the young shoots',
      fromStage: 'plantOut',
    },
  ],
  care: [
    {
      name: 'Set tubers out to chit',
      afterStage: 'plantOut',
      offsetDays: -35,
      note: 'In egg boxes, eyes up, somewhere light and frost-free for four to six weeks.',
    },
    {
      name: 'Earth up',
      afterStage: 'plantOut',
      offsetDays: 38,
      note: 'When shoots are about 23 cm tall, leaving the top 10 cm showing. Earlier if frost is forecast.',
    },
    {
      name: 'Earth up again',
      afterStage: 'plantOut',
      offsetDays: 58,
      note: 'Aim for a ridge 20 to 30 cm high, so no tuber sees the light and turns green.',
    },
  ],
  milestones: [
    {
      key: 'germinated',
      label: 'Shoots through the soil',
      daysToFirstHarvest: [63, 84],
    },
    {
      key: 'first-flower',
      label: 'First flowers open',
      daysToFirstHarvest: [7, 21],
      note: 'Tubers are swelling now, so give a good soak in dry spells. Some varieties hardly flower.',
    },
  ],
  thermal: {
    baseC: 5,
    gddToMaturity: [720, 970],
  },
  varieties: [
    {
      id: 'charlotte',
      name: 'Charlotte',
      type: 'Salad, waxy',
      agm: true,
      notes: 'The most popular salad potato. Good hot or cold.',
    },
    {
      id: 'jazzy',
      name: 'Jazzy',
      type: 'Small, waxy',
      agm: true,
      notes: 'Lots of small tubers.',
    },
    {
      id: 'nadine',
      name: 'Nadine',
      type: 'White, waxy',
      resistances: ['potato-cyst-nematode', 'common-scab'],
      agm: true,
    },
    {
      id: 'marfona',
      name: 'Marfona',
      type: 'Large, soft',
      agm: true,
      notes: 'A good early baker.',
    },
    {
      id: 'lady-christl',
      name: 'Lady Christl',
      type: 'White, waxy',
      daysToMaturity: [84, 105],
      resistances: ['potato-cyst-nematode'],
      agm: true,
      notes: 'Quick for a second early.',
    },
    {
      id: 'kestrel',
      name: 'Kestrel',
      type: 'Purple eyes, floury',
      resistances: ['potato-cyst-nematode'],
      notes: 'Said to be less troubled by slugs than most.',
    },
    {
      id: 'acoustic',
      name: 'Acoustic',
      type: 'White, all-rounder',
      resistances: ['late-blight'],
    },
  ],
  notes:
    'Bigger crops than first earlies, and most years they are up before blight takes hold. Lift only what you need for a week or so, because they do not store like maincrops. Throw away any that have turned green, because they are poisonous.',
  sources: [
    'https://www.rhs.org.uk/vegetables/potatoes/grow-your-own',
    'https://www.kingsseeds.com/35006-potatoes-charlotte-salad-2-5kg',
    'https://www.kingsseeds.com/35026-potatoes-nadine-second-early',
    'https://www.kingsseeds.com/35019-potatoes-kestrel-second-early',
    'https://www.kingsseeds.com/35180-acoustic-seed-potatoes',
    'https://www.rhs.org.uk/disease/potato-blight',
    'https://www.rhs.org.uk/biodiversity/potato-cyst-nematodes',
  ],
  quality: 'reviewed',
} satisfies Crop;
