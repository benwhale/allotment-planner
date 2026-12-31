/**
 * The upkeep of an allotment that no crop, tree or bed asks for by itself, such as cleaning the
 * tools. Each job is in our own words and was checked against the pages in its `sources` in
 * December 2026. docs/research/09-the-allotment-year.md §14 has what they say and what was left
 * out. The plot is not dug (docs/01-product-scope.md §2), so no job asks for that.
 */
import type { MonthDay } from '../../domain/types';

/** What has to be there, or to be so, for a job to make sense on a plot. */
export type JobNeed =
  | 'annual-bed'
  | 'bare-bed' // a no-dig one that has had no compost or manure since the summer
  | 'building'
  | 'butt'
  | 'compost'
  | 'empty-seed-box'
  | 'grass'
  | 'greenhouse' // or a polytunnel
  | 'hedge' // one that loses its leaves, because the others are cut while they grow
  | 'hose' // or drip lines
  | 'pond'
  | 'stored-crop'
  | 'support' // of a crop that is over
  | 'timber-bed'
  | 'under-cover' // a greenhouse, a polytunnel or a cold frame
  | 'winter-net'
  | 'woodchip';

export interface JobSource {
  name: string;
  page: string;
}

/** A step that makes sense only where the plot has what it is about. */
export interface JobStep {
  needs: JobNeed;
  step: string;
}

export const stepText = (step: string | JobStep): string =>
  typeof step === 'string' ? step : step.step;

export interface GeneralJob {
  /** What the user decides about a job is saved with this, so it never changes. */
  id: string;
  /**
   * What stands in braces gives way to what the plot has: 'Clean the {greenhouse}' becomes 'Clean
   * the polytunnel and cold frames'.
   */
  title: string;
  /** One sentence or two. */
  why: string;
  /** A few short steps. */
  how: readonly (string | JobStep)[];
  /** When it is worth doing. May run over new year. */
  season: readonly [MonthDay, MonthDay];
  /** Worth doing in each month of its season, and not only once. */
  isMonthly?: true;
  needs?: JobNeed;
  /** Something that the app can add to `why` from what it knows. */
  fact?: 'compost' | 'dry-day' | 'first-frost';
  sources: readonly JobSource[];
}

const rhs = (about: string, path: string): JobSource => ({
  name: `RHS: ${about}`,
  page: `https://www.rhs.org.uk/${path}`,
});
/** The RHS's jobs for the kitchen garden in a month. */
const rhsJobs = (month: string) =>
  rhs(`${month} jobs`, `advice/grow-your-own/in-month/${month.toLowerCase()}-jobs`);
const rhsStructures = (month: string) =>
  rhs(`structures and tools in ${month}`, `advice/in-month/${month.toLowerCase()}/structures`);
const rhsPonds = (month: string) =>
  rhs(`ponds in ${month}`, `advice/in-month/${month.toLowerCase()}/ponds`);
const allotmentSociety = (month: string): JobSource => ({
  name: `National Allotment Society: ${month}`,
  page: `https://thenas.org.uk/monthlyjobs${month.slice(0, 3).toLowerCase()}`,
});
const dowding = (about: string, path: string): JobSource => ({
  name: `Charles Dowding: ${about}`,
  page: `https://charlesdowding.co.uk/${path}`,
});

const rhsNoDig = rhs('no-dig gardening', 'soil-composts-mulches/no-dig-gardening');
const rhsComposting = rhs('composting', 'soil-composts-mulches/composting');
const rhsSlugs = rhs('slugs and snails', 'biodiversity/slugs-and-snails');
const rhsWater = rhs(
  'collecting and storing water',
  'garden-jobs/water-collecting-storing-and-using',
);
const dowdingOnPaths = dowding(
  'November 2022',
  'blogs/homeacres/november-2022-make-and-spread-compost-prevent-pests-deal-with-weeds-new-no-dig-books-amazing-autumn-growth',
);
const dowdingOnWeeds = dowding(
  'June 2023',
  'blogs/homeacres/june-advice-for-no-dig-vegetables-2023-with-pest-and-weeds-stories',
);

const dowdingOnSlugs = dowding('slug reduction', 'blogs/no-dig-resources/slug-reduction');
const dowdingOnNoDig = dowding('questions about no-dig', 'blogs/no-dig-resources/faqs');

/** Of those that end on the same day, the first here comes first on Today. */
export const generalJobs: readonly GeneralJob[] = [
  // ── Winter ─────────────────────────────────────────────────────────────────
  {
    id: 'order-seed',
    title: 'Order seed for the year ahead',
    why: 'The first sowings are only weeks away, and it is a job for a wet day.',
    how: [
      'See what is left from last year before you buy more.',
      'Get seed potatoes from a supplier you trust. They are set out to sprout in late winter.',
      'Add the packets to your seed box, under Plan. The app then says when to sow each of them.',
    ],
    season: ['11-15', '01-31'],
    needs: 'empty-seed-box',
    sources: [rhsJobs('November'), rhsJobs('January'), allotmentSociety('January')],
  },
  {
    id: 'check-stores',
    title: 'Check the {crops} in store',
    why: 'Rot spreads from one to the next.',
    how: [
      'Take out any that are soft or mouldy.',
      'Eat the marked and bruised ones first, because rot starts there.',
      'Keep them cool and airy, safe from frost and mice, and potatoes in the dark.',
    ],
    season: ['10-01', '03-31'],
    isMonthly: true,
    needs: 'stored-crop',
    sources: [
      rhs('storing fruit', 'fruit/fruit-trees/storing'),
      allotmentSociety('September'),
      allotmentSociety('December'),
    ],
  },
  {
    id: 'clean-greenhouse',
    title: 'Clean the {greenhouse}',
    why: 'Plants get more light in a clean one, and pests and diseases have fewer places to hide.',
    how: [
      'Choose a mild, dry day, and take everything out.',
      'Sweep it, then wash it inside and out with warm water and a soft cloth. A scourer scratches the glass.',
      'Clear the gutters, replace broken panes, and oil the vents and latches.',
    ],
    season: ['10-01', '02-29'],
    needs: 'under-cover',
    sources: [
      rhs('cleaning a greenhouse', 'garden-features/cleaning-greenhouses'),
      allotmentSociety('December'),
      dowding('January 2023', 'post/mid-january-2023-be-ready-for-the-season'),
    ],
  },
  {
    id: 'clean-tools',
    title: 'Clean and sharpen the tools',
    why: 'Clean tools last longer, and sharp ones are safer and less work.',
    how: [
      'Scrub the soil off with a stiff brush, and dry them well.',
      'Use a file on hoes and spades. On secateurs, sharpen only the sloping side of the blade.',
      'Wipe a little oil over the metal, and rub linseed oil into wooden handles.',
    ],
    season: ['11-15', '02-29'],
    sources: [
      rhs('cleaning tools', 'garden-jobs/cleaning-tools'),
      rhs('sharpening tools', 'garden-jobs/sharpening-tools'),
      allotmentSociety('January'),
    ],
  },
  {
    id: 'wash-pots',
    title: 'Wash the pots and seed trays',
    why: 'Old compost on them can carry the disease that kills seedlings.',
    how: [
      'Brush off the old compost, then wash them in hot soapy water.',
      'Let them dry before you stack them.',
      'Do not sow again in any where seedlings have flopped over and died.',
    ],
    season: ['01-01', '02-29'],
    sources: [
      rhsStructures('January'),
      rhs('damping off', 'disease/damping-off'),
      allotmentSociety('January'),
    ],
  },
  {
    id: 'cut-hedge',
    title: 'Cut the {hedge}',
    why: 'Birds nest from about March to August, so now is the time.',
    how: [
      'Look for nests first. It is an offence to damage one that a bird is using or building.',
      'Cut back nearly all the growth of the past year.',
      'Leave evergreens until they are growing again. Conifers cut after August can stay bare in patches.',
    ],
    season: ['09-01', '02-29'],
    needs: 'hedge',
    sources: [rhs('trimming hedges', 'plants/types/hedges/pruning-hedges')],
  },
  {
    id: 'check-bed-boards',
    title: 'Look behind the boards of the beds',
    why: 'Slugs shelter behind boards that have begun to rot.',
    how: [
      'Take out the rotten ones, and move the slugs you find to the compost heap.',
      'Put in new boards, or none. A no-dig bed does without them, except on heavy, wet ground.',
    ],
    season: ['01-01', '02-29'],
    needs: 'timber-bed',
    sources: [
      dowding('January 2023', 'post/mid-january-2023-be-ready-for-the-season'),
      dowdingOnNoDig,
      rhsNoDig,
      rhsSlugs,
    ],
  },
  {
    id: 'warm-soil',
    title: 'Warm a bed for the first sowings',
    why: 'Seed comes up sooner where the soil has been covered for a few weeks.',
    how: [
      'Choose a bed for early peas, beetroot, carrots or lettuce.',
      'Clear the weeds, then put cloches, a cold frame or old fleece over it.',
      'Sow after a few weeks, and put the cover back over the seedlings.',
    ],
    season: ['02-01', '03-10'],
    needs: 'annual-bed',
    sources: [rhsJobs('January'), allotmentSociety('February'), rhsJobs('March')],
  },
  {
    id: 'check-nets',
    title: 'Check the nets over the {brassicas}',
    why: 'Birds go for leaves and buds in winter, and get caught in a net that hangs loose.',
    how: [
      'Pull each net tight, and fasten it all the way round.',
      'Mend or replace any that are torn.',
    ],
    season: ['01-15', '03-15'],
    needs: 'winter-net',
    sources: [rhsJobs('January'), rhsJobs('February'), allotmentSociety('January')],
  },
  {
    id: 'top-up-paths',
    title: 'Top up the woodchip on the paths',
    why: 'It keeps weeds down, and the soil under the paths in good shape.',
    how: [
      'Pull out the weeds first. Where there are many, lay cardboard.',
      'Spread it 2 to 3 cm deep. Small chips are best, and any kind of tree will do.',
    ],
    season: ['11-01', '03-15'],
    needs: 'woodchip',
    sources: [dowdingOnPaths, dowdingOnWeeds, rhsStructures('March')],
  },

  // ── Spring ─────────────────────────────────────────────────────────────────
  {
    id: 'rake-beds',
    title: 'Rake the beds ready for sowing',
    why: 'Frost has softened the lumps in the compost, so a light raking is enough.',
    how: [
      'Pull out the weeds that have come through the winter.',
      'Rake no deeper than 3 to 4 cm. That breaks the lumps, and the smallest weeds die.',
      'Stand on a plank if the soil is wet.',
    ],
    season: ['03-01', '04-15'],
    needs: 'annual-bed',
    sources: [
      dowding(
        'March 2021',
        'blogs/homeacres/march-2021-update-new-seedlings-and-sowings-new-land-no-dig-bed-prep-cool-spring',
      ),
      dowding('February 2024', 'blogs/homeacres/mid-february-transition-2024'),
      rhsJobs('March'),
    ],
  },
  {
    id: 'ready-to-water',
    title: 'Get everything ready for watering',
    why: 'Dirty cans and stale water can pass diseases on to young plants.',
    how: [
      'Scrub out the watering cans.',
      {
        needs: 'butt',
        step: 'Clear the gutter that feeds the butt, and see that its lid fits and its tap works.',
      },
      { needs: 'hose', step: 'Put the hose back on, and look for leaks.' },
      'Find out when your site turns its water on. It is often off from November to March.',
    ],
    season: ['03-15', '04-30'],
    sources: [
      rhsStructures('March'),
      rhsWater,
      {
        name: 'Norwich City Council: water on allotments',
        page: 'https://www.norwich.gov.uk/allotments/allotment-guidelines/water-use',
      },
    ],
  },
  {
    id: 'turn-compost',
    title: 'Turn the compost',
    why: 'That lets in air, and it rots fastest in warm weather.',
    how: [
      'Look for animals that live in it before you start.',
      'Move it into the next bay, or lift and loosen it where it is.',
      'Water it if it is dry. If it is wet and slimy, mix in torn cardboard.',
      'Wear gloves, and a mask if it is dusty.',
    ],
    season: ['04-15', '06-15'],
    needs: 'compost',
    sources: [rhsComposting],
  },
  {
    id: 'cool-greenhouse',
    title: 'Get the {greenhouse} ready for hot days',
    why: 'Plants under cover can come to harm above about 27 °C.',
    how: [
      'Open the doors and vents on sunny days, and shut them before a cold night.',
      'Wet the floor on hot days, because that cools the air.',
      'Put up shading only if it still gets too hot. The crops need the light.',
      'Take the shading off again in September.',
    ],
    season: ['04-15', '06-30'],
    needs: 'greenhouse',
    sources: [
      rhs('ventilation and shading', 'garden-features/ventilation-and-shading-greenhouses'),
      allotmentSociety('May'),
    ],
  },
  {
    id: 'look-for-slugs',
    title: 'Look for slugs after dark',
    why: 'They come out on mild, damp evenings, and they like seedlings best.',
    how: [
      'Take a torch and a tub. What you find can live on the compost heap.',
      'Clear away boards, plastic sheets and weeds near seedlings, where they hide by day.',
      'Water in the morning instead of the evening.',
      'Do without slug pellets, even organic ones, because they harm wildlife.',
    ],
    season: ['04-01', '06-30'],
    isMonthly: true,
    sources: [rhsSlugs, dowdingOnSlugs, dowdingOnNoDig],
  },
  {
    id: 'hoe-weeds',
    title: 'Hoe off the small weeds',
    why: 'On a dry day they wither where they fall.',
    how: [
      'Slide the blade just under the surface, and leave the soil below as it is.',
      'Weed by hand close to young plants.',
      'Pull out new shoots of bindweed and couch whenever you see them.',
    ],
    season: ['03-15', '09-30'],
    isMonthly: true,
    fact: 'dry-day',
    sources: [rhsNoDig, rhsJobs('July'), dowdingOnWeeds],
  },
  {
    id: 'cut-grass',
    title: 'Cut the grass and its edges',
    why: 'Grass creeps into the beds, and slugs shelter in untidy edges.',
    how: [
      'Cut the edges every three to four weeks, with long-handled shears or a half-moon edger.',
      'Mix the cuttings with torn cardboard in the compost. On their own they turn to slime.',
    ],
    season: ['04-01', '09-30'],
    isMonthly: true,
    needs: 'grass',
    sources: [rhsNoDig, dowdingOnNoDig, rhsComposting],
  },

  // ── Summer ─────────────────────────────────────────────────────────────────
  {
    id: 'holiday-watering',
    title: 'Find somebody to water while you are away',
    why: 'In warm weather, pots and young plants dry out within days.',
    how: [
      'Ask somebody for anything longer than a few days, and show them what dries out first.',
      'Soak the beds on the morning you leave, close to the roots.',
      'Pick everything that is ripe or nearly ripe.',
      'Stand the pots close together in the shade.',
    ],
    season: ['06-15', '08-31'],
    sources: [
      rhs(
        'your garden while you are on holiday',
        'garden-inspiration/get-gardening/how-to-look-after-your-garden-on-holiday',
      ),
    ],
  },
  {
    id: 'make-feed',
    title: 'Make a feed from comfrey or nettles',
    why: 'It costs nothing, and suits tomatoes, strawberries and anything in a pot.',
    how: [
      'Press fresh leaves into a bucket with a lid. They need no water.',
      'Look at it every week. Once there is dark liquid, drain it off.',
      'Mix 1 part with 20 parts of water, and use it up within about three months.',
      'Wear gloves, because it smells strongly.',
    ],
    season: ['05-15', '08-31'],
    sources: [rhs('homemade feeds', 'garden-jobs/homemade-fertilisers'), allotmentSociety('July')],
  },

  // ── Autumn ─────────────────────────────────────────────────────────────────
  {
    id: 'before-winter',
    title: 'Check the {buildings} before winter',
    why: 'Leaks and broken panes are easier to put right before the autumn rain.',
    how: [
      'Look for holes in a roof, broken panes, and clips that have come off.',
      'Clear the gutters.',
      'Treat bare wood in a dry spell, with a preservative that is still allowed. Creosote is not.',
    ],
    season: ['08-15', '10-31'],
    needs: 'building',
    sources: [rhsStructures('August'), rhsStructures('September'), rhsStructures('January')],
  },
  {
    id: 'cover-compost',
    title: 'Turn the compost, then cover it for winter',
    why: 'Wet and cold slow it down, and a cover keeps out some of both.',
    how: [
      'Look for hedgehogs, toads and other animals as you go.',
      'Let this be the last turn until spring, because turning it lets the warmth out.',
      'Lay cardboard or a sheet on top, and pack straw or bags of dry leaves round the sides.',
    ],
    season: ['09-01', '10-31'],
    needs: 'compost',
    sources: [
      rhsStructures('October'),
      rhs(
        'composting through the winter',
        'advice/grow-your-own/features/composting-through-the-winter',
      ),
    ],
  },
  {
    id: 'ready-for-frost',
    title: 'Get the fleece and cloches ready',
    why: 'They have to be at hand on the first cold evening.',
    how: [
      'Mend small holes, and replace what has worn thin.',
      'Keep them where you can reach them, with something to hold them down.',
      'Heavy fleece keeps off about 2 °C of frost.',
    ],
    season: ['09-15', '11-15'],
    fact: 'first-frost',
    sources: [
      {
        name: 'Redditch Borough Council: October',
        page: 'https://www.redditchbc.gov.uk/things-to-do/parks-and-outdoors/allotments/monthly-planner/october/',
      },
      rhsJobs('October'),
    ],
  },
  {
    id: 'net-pond',
    title: 'Put a net over the {pond}',
    why: 'It keeps out the autumn leaves, which would rot in the water.',
    how: [
      'Stretch it tight, and shake off the leaves now and then.',
      'Take it off in March, when frogs, toads and newts come to spawn.',
      'Keep it indoors after that, because hedgehogs get caught in it.',
    ],
    season: ['10-01', '11-15'],
    needs: 'pond',
    sources: [rhsPonds('October'), rhsPonds('November'), rhsPonds('March')],
  },
  {
    id: 'drain-hose',
    title: 'Drain the hose and put it away',
    why: 'Water that freezes inside splits hoses, pipes and taps.',
    how: [
      'Let the hose run empty, and coil it up under cover.',
      'Drain drip lines and standpipes as well.',
      'Wrap up a tap that you use all winter.',
    ],
    season: ['10-15', '11-30'],
    needs: 'hose',
    sources: [rhsStructures('October'), rhsStructures('November'), rhsStructures('December')],
  },
  {
    id: 'get-compost',
    title: 'Get in compost for the beds',
    why: 'A no-dig bed gets 2.5 to 5 cm on top each year.',
    how: [
      'Spread it when a bed is clear, from autumn to early spring. Worms take it into the soil.',
      'Give a bed that is new to no-dig 10 to 15 cm the first time.',
      'Test bought manure on a few broad beans in a pot first, because it can hold weedkiller.',
    ],
    season: ['09-01', '11-30'],
    needs: 'bare-bed',
    fact: 'compost',
    sources: [
      dowdingOnPaths,
      rhsNoDig,
      rhs('weedkiller in manure', 'soil-composts-mulches/weedkiller-in-manure'),
    ],
  },
  {
    id: 'make-leaf-mould',
    title: 'Collect leaves for leaf mould',
    why: 'In about two years they turn into a fine mulch that costs nothing.',
    how: [
      'Gather them on a dry, still day, and not beside a busy road.',
      'Fill bin bags, wet the leaves if they are dry, stab holes in the bags and tie them loosely.',
      'Or heap them up inside a ring of chicken wire.',
      'Leave out evergreens, and shred thick leaves such as sycamore first.',
    ],
    season: ['10-15', '12-15'],
    sources: [rhs('leaf mould', 'soil-composts-mulches/leaf-mould'), dowdingOnPaths],
  },
  {
    id: 'store-canes',
    title: 'Clean the {canes} and put them away',
    why: 'They last for years if they spend the winter in the dry.',
    how: [
      'Cut off the old stems, and brush off the soil.',
      'Shorten any that are broken or rotten at the end, and use those again.',
      'Keep them in a shed or another dry place.',
    ],
    season: ['10-15', '12-15'],
    needs: 'support',
    sources: [rhsJobs('November'), rhsJobs('December')],
  },
  {
    id: 'clean-butt',
    title: 'Clean out the {water butt}',
    why: 'What settles in it breeds disease and smells. The winter rain soon fills it again.',
    how: [
      'Empty it, and scrub it with warm water and a little washing-up liquid.',
      'Rinse it, and clear the gutter that feeds it.',
      'Put the lid back tight, to keep out leaves and light.',
    ],
    season: ['10-01', '12-31'],
    needs: 'butt',
    sources: [rhsWater, rhsStructures('October')],
  },
];
