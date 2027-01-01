/**
 * The data model contract (docs/03-architecture.md §4). Field names are normative.
 * Stored and imported data has a Zod schema; values that are only ever computed are plain types.
 * Change this file only in its own small PR, with a migration if a stored shape changes.
 */
import { z } from 'zod';

// ── Primitives ───────────────────────────────────────────────────────────────

/** 'YYYY-MM-DD' in the plot's time zone. */
export type ISODate = string;
export const ISODateSchema = z.iso.date();

/** 'MM-DD', a day in any year. */
export type MonthDay = string;
export const MonthDaySchema = z
  .string()
  .regex(
    /^(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\d|30)|02-(?:0[1-9]|1\d|2[0-9]))$/,
  );

const Id = z.string().min(1);
const Kebab = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
/** World units are integer centimetres. */
const Cm = z.int();
const PositiveCm = z.int().positive();

export const SyncMetaSchema = z.strictObject({
  id: Id, // UUIDv7
  createdAt: z.number(), // epoch ms
  updatedAt: z.number(), // epoch ms, bumped on every write
  deletedAt: z.number().nullable(), // tombstone
  rev: z.int().nonnegative(), // local write counter
});
export type SyncMeta = z.infer<typeof SyncMetaSchema>;

/** A stored row as a feature supplies it, before the repository stamps it. */
export type New<T extends SyncMeta> = Omit<T, keyof SyncMeta>;

const stored = <S extends z.ZodRawShape>(shape: S) =>
  z.strictObject({ ...SyncMetaSchema.shape, ...shape });

// ── Shapes ───────────────────────────────────────────────────────────────────

const Point = z.tuple([Cm, Cm]);

/** x, y is the top-left corner before rotation; rotation is clockwise about the centre. */
export const RectSchema = z.strictObject({
  type: z.literal('rect'),
  x: Cm,
  y: Cm,
  w: PositiveCm,
  h: PositiveCm,
  rotationDeg: z.number().optional(),
});
/** Points are before rotation; rotation is clockwise about the centre of their bounding box. */
export const PolygonSchema = z.strictObject({
  type: z.literal('polygon'),
  points: z.array(Point).min(3),
  rotationDeg: z.number().optional(),
});
export const CircleSchema = z.strictObject({
  type: z.literal('circle'),
  cx: Cm,
  cy: Cm,
  r: PositiveCm,
});
export const ShapeSchema = z.discriminatedUnion('type', [RectSchema, PolygonSchema, CircleSchema]);
export type Rect = z.infer<typeof RectSchema>;
export type Polygon = z.infer<typeof PolygonSchema>;
export type Circle = z.infer<typeof CircleSchema>;
export type Shape = z.infer<typeof ShapeSchema>;

// ── Shared enums ─────────────────────────────────────────────────────────────

export const SoilTypeSchema = z.enum([
  'sand',
  'sandy-loam',
  'loam',
  'clay-loam',
  'clay',
  'silt',
  'compost-mix',
]);
export type SoilType = z.infer<typeof SoilTypeSchema>;

/** 'fabric' is the woven sheet, usually black, that is laid over the ground against weeds. */
export const SurfaceSchema = z.enum(['grass', 'woodchip', 'gravel', 'paving', 'soil', 'fabric']);
export type Surface = z.infer<typeof SurfaceSchema>;

export const CoverSchema = z.enum([
  'open',
  'fleece',
  'mesh',
  'cloche',
  'coldframe',
  'polytunnel',
  'greenhouse',
]);
export type Cover = z.infer<typeof CoverSchema>;

export const MulchSchema = z.enum(['none', 'compost', 'straw', 'woodchip', 'membrane']);
export type Mulch = z.infer<typeof MulchSchema>;

export const WateringMethodSchema = z.enum(['can', 'hose', 'drip']);
export type WateringMethod = z.infer<typeof WateringMethodSchema>;

export const StageKeySchema = z.enum([
  'sowIndoors',
  'prickOut',
  'hardenOff',
  'plantOut',
  'sowDirect',
  'firstHarvest',
  'lastHarvest',
  'clear',
]);
export type StageKey = z.infer<typeof StageKeySchema>;

export const FamilySchema = z.enum([
  'brassicaceae',
  'fabaceae',
  'amaryllidaceae',
  'solanaceae',
  'apiaceae',
  'amaranthaceae',
  'cucurbitaceae',
  'asteraceae',
  'poaceae',
  'rosaceae',
  'lamiaceae',
  'polygonaceae',
  'grossulariaceae',
  'ericaceae',
  'boraginaceae',
  'other',
]);
export type Family = z.infer<typeof FamilySchema>;

export const RotationGroupSchema = z.enum([
  'brassica',
  'legume',
  'allium',
  'solanaceae',
  'umbellifer',
  'chenopod',
  'cucurbit',
  'flexible',
  'perennial',
  'green-manure',
]);
export type RotationGroup = z.infer<typeof RotationGroupSchema>;

export const GlyphKeySchema = z.enum([
  'brassica',
  'allium',
  'leek',
  'legume-bush',
  'legume-climbing',
  'potato',
  'tomato',
  'root',
  'beet',
  'cucurbit',
  'salad',
  'sweetcorn',
  'herb',
  'strawberry',
  'rhubarb',
  'asparagus',
  'artichoke',
  'soft-fruit',
  'cane-fruit',
  'tree',
  'flower',
  'green-manure',
]);
export type GlyphKey = z.infer<typeof GlyphKeySchema>;

/** What holds a crop up. */
export const SupportSchema = z.enum([
  'wigwam', // a ring of canes, tied together at the top
  'double-row', // two rows of canes that lean against a cane along the top
  'canes', // a cane or stake for each plant
  'net', // a net or trellis on posts
  'sticks', // twiggy pea sticks
  'arch', // an arch or A-frame, with plants up both sides
  'strings', // from a wire or bar overhead, one for each plant
  'cage', // a cage or ring round each plant
  'stakes-and-string', // round the outside of the whole planting
  'wires', // posts and wires
  'existing', // something that stays when the crop goes, such as a fence
  'none',
]);
export type Support = z.infer<typeof SupportSchema>;

/** Things a grower can see that say how far along a crop is. */
export const MilestoneKeySchema = z.enum([
  'bud-burst', // the start of a fruit tree's year
  'germinated',
  'true-leaves',
  'established',
  'first-flower',
  'full-flower',
  'fruit-set',
  'june-drop', // a fruit tree has shed the fruit that it cannot carry
  'pods-filling',
  'bulbing',
  'heading',
  'tasselling',
  'silking', // the best sign of when sweetcorn will be ready
  'tops-falling',
  'dying-back',
  'colouring',
  'bolting',
  'cropping-slowing',
]);
export type MilestoneKey = z.infer<typeof MilestoneKeySchema>;

export const FrostSettingsSchema = z.strictObject({
  microclimate: z.enum(['frost-pocket', 'average', 'sheltered']),
  override: z
    .strictObject({
      lastFrost: MonthDaySchema.optional(),
      firstFrost: MonthDaySchema.optional(),
    })
    .optional(),
});
export type FrostSettings = z.infer<typeof FrostSettingsSchema>;

// ── 4.1 Place ────────────────────────────────────────────────────────────────

function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

export const PlotLocationSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  elevationM: z.number().optional(),
  label: z.string().optional(),
  timezone: z.string().refine(isTimeZone, 'Not a time zone'), // IANA name
});
export type PlotLocation = z.infer<typeof PlotLocationSchema>;

export const PlotSchema = stored({
  name: z.string().min(1),
  widthCm: PositiveCm,
  heightCm: PositiveCm,
  boundary: PolygonSchema.optional(), // defaults to the rectangle
  northBearingDeg: z.number(), // 0 = north is up
  ground: SurfaceSchema,
  location: PlotLocationSchema.optional(),
  frost: FrostSettingsSchema.optional(),
  household: z.int().min(1).max(12).optional(), // how many people it feeds, absent = 2
  rotationScheme: z
    .strictObject({
      years: z.union([z.literal(3), z.literal(4)]),
      startYear: z.int(),
      groups: z.array(z.array(z.string())),
    })
    .optional(),
  defaults: z.strictObject({
    soil: SoilTypeSchema,
    wateringMethod: WateringMethodSchema,
    canLitres: z.number().positive(),
    hoseLitresPerMin: z.number().positive(),
  }),
});
export type Plot = z.infer<typeof PlotSchema>;

/** Where a bed was before it was moved, turned or given another size. */
export const EarlierPlaceSchema = z.strictObject({
  until: ISODateSchema, // the first day on which it was no longer like this
  shape: ShapeSchema,
  /** The corner that its crops were measured from, measured from the one that they are now. */
  corner: z.strictObject({ x: z.number(), y: z.number() }),
});
export type EarlierPlace = z.infer<typeof EarlierPlaceSchema>;

export const BedSchema = stored({
  plotId: Id,
  name: z.string().min(1),
  shape: ShapeSchema,
  earlier: z.array(EarlierPlaceSchema).optional(), // the oldest first, kept by the repository
  z: z.number(),
  use: z.enum(['annual', 'perennial', 'nursery', 'fallow']),
  noDig: z.boolean().optional(), // absent = as `isNoDig` in domain/beds.ts takes it from the use
  soil: SoilTypeSchema,
  soilDepthCm: PositiveCm.nullable(), // null = open ground
  raised: z.boolean(),
  edging: z.enum(['timber', 'none', 'brick']).optional(),
  rotationSlot: z.int().optional(), // position in the plot's rotation scheme
  cover: CoverSchema,
  mulch: MulchSchema,
  exposure: z.enum(['sheltered', 'normal', 'exposed']),
  slope: z.boolean(),
  needsConfirm: z.boolean().optional(),
  locked: z.boolean().optional(), // stays where it is in Edit layout, as for the three below
  notes: z.string().optional(),
});
export type Bed = z.infer<typeof BedSchema>;

/** Non-growing ground and linear features. */
export const AreaSchema = stored({
  plotId: Id,
  name: z.string().optional(),
  shape: ShapeSchema,
  z: z.number(),
  kind: z.enum(['path', 'grass', 'hedge', 'fence', 'pond', 'other']),
  surface: SurfaceSchema.optional(),
  heightCm: PositiveCm.optional(), // hedges and fences: shade, rain shadow, root strip
  evergreen: z.boolean().optional(),
  needsConfirm: z.boolean().optional(),
  locked: z.boolean().optional(),
});
export type Area = z.infer<typeof AreaSchema>;

/** Trees and large shrubs. */
export const TreeSchema = stored({
  plotId: Id,
  name: z.string().min(1),
  cropId: Kebab.optional(),
  x: Cm,
  y: Cm,
  canopyRadiusCm: PositiveCm,
  heightCm: PositiveCm,
  rootstock: z.string().optional(), // 'M27' | 'M9' | 'M26' | 'MM106' | 'MM111' | 'M25' | free text
  rootFactor: z.number().positive().optional(), // default from data/tables/trees.ts
  evergreen: z.boolean(),
  plantedYear: z.int().optional(),
  needsConfirm: z.boolean().optional(),
  locked: z.boolean().optional(),
});
export type Tree = z.infer<typeof TreeSchema>;

export const StructureSchema = stored({
  plotId: Id,
  name: z.string().min(1),
  shape: ShapeSchema,
  z: z.number(),
  kind: z.enum([
    'shed',
    'greenhouse',
    'polytunnel',
    'coldframe',
    'compost',
    'waterbutt',
    'tap',
    'fruitcage',
    'bench',
    'gate',
    'stump',
    'other',
  ]),
  heightCm: PositiveCm.optional(),
  butt: z
    .strictObject({
      capacityL: z.number().positive(),
      roofStructureId: Id.optional(),
      roofAreaM2: z.number().positive().optional(),
      levelL: z.number().nonnegative(),
      levelAt: ISODateSchema,
      /**
       * The hour at the plot in which the level was seen. Rain from that hour on is added to it.
       * Without it, all the rain of that day is taken to be in it.
       */
      levelHour: z.number().int().min(0).max(23).optional(),
    })
    .optional(),
  needsConfirm: z.boolean().optional(),
  locked: z.boolean().optional(),
});
export type Structure = z.infer<typeof StructureSchema>;

// ── 4.5 Reference data (in the bundle, not the database) ─────────────────────

const Range = z.tuple([z.number(), z.number()]);
/** For harvests set by the season and not by the sowing date. May run over new year. */
const HarvestDates = z.tuple([MonthDaySchema, MonthDaySchema]);

/**
 * The stage each way of growing starts with, whose window is `sowWeeks` or `sowDates`: sowing for
 * seed, and planting for everything else. The autumn methods crop the following year.
 */
export const firstStageOf = {
  'indoor-sow': 'sowIndoors',
  'direct-sow': 'sowDirect',
  sets: 'plantOut',
  tubers: 'plantOut',
  crowns: 'plantOut',
  'bare-root': 'plantOut',
  plants: 'plantOut',
  'autumn-indoor-sow': 'sowIndoors',
  'autumn-direct-sow': 'sowDirect',
  'autumn-sets': 'plantOut',
  'autumn-plants': 'plantOut',
} as const satisfies Record<string, StageKey>;

export const CropMethodSchema = z.strictObject({
  /** Unique within a crop, because a planting points at its method by this id. */
  id: z.enum(Object.keys(firstStageOf) as (keyof typeof firstStageOf)[]),
  label: z.string().min(1),
  anchor: z.enum(['last-frost', 'first-frost', 'fixed']), // FrostDates.lastGrassSafe, firstSafe
  /** Window for the first stage (see firstStageOf), relative to the anchor (negative = before). */
  sowWeeks: Range.optional(),
  sowDates: z.tuple([MonthDaySchema, MonthDaySchema]).optional(), // instead, for 'fixed'
  depthCm: z.number().nonnegative().optional(), // how deep the seed, set, clove or tuber goes
  germinationDays: Range.optional(), // sowing to seedlings showing; later than this, resow
  weeksToTransplant: z.number().optional(),
  hardenOffDays: z.number().optional(),
  plantOutWeeks: Range.optional(), // only when plants are moved, from indoors or from a seedbed
  minSoilTempC: z.number().optional(),
  lastSowWeeks: z.number().optional(), // relative to FIRST autumn frost (negative = before)
  lastSowDate: MonthDaySchema.optional(),
  /** The latest planting out for a worthwhile crop: weeks from the first frost, like the two above. */
  lastPlantWeeks: z.number().optional(),
  lastPlantDate: MonthDaySchema.optional(),
  /** How long a plant can wait in a bigger pot past planting age. 0 = do not hold. */
  holdDaysMax: z.number().nonnegative().optional(),
  /**
   * What sets its timing. Absent = 'warmth'. 'calendar' is for overwintered crops and fruit,
   * 'daylength' for onions, shallots and garlic that bulb up.
   */
  pace: z.enum(['warmth', 'calendar', 'daylength']).optional(),
  /**
   * A label, not an extra shift, because the anchor already does it. A later last frost moves
   * 'last-frost' windows later (with-frost), an earlier first frost moves 'first-frost' windows
   * earlier (against-frost), and 'fixed' windows stay put (none).
   */
  frostShift: z.enum(['with-frost', 'against-frost', 'none']),
  daysToMaturity: Range.optional(), // see the harvest rule on CropSchema
  harvestDates: HarvestDates.optional(),
});
export type CropMethod = z.infer<typeof CropMethodSchema>;

const SpacingSchema = z.strictObject({
  inRowCm: z.number().positive(),
  betweenRowCm: z.number().positive(),
  blockCm: z.number().positive().optional(),
  perStation: z.number().positive().optional(),
});
const HardinessSchema = z.enum(['hardy', 'half-hardy', 'tender']);
const HeightSchema = z.strictObject({ cm: z.number().positive(), needsSupport: z.boolean() });

const { id: MethodId, sowWeeks, sowDates, lastSowWeeks, lastSowDate } = CropMethodSchema.shape;
/**
 * One of the crop's ways of growing, as it suits a variety. A window here is the variety's own: it
 * goes by the anchor of the crop's, lies inside it, and stands in for its last day as well.
 */
const VarietyMethodSchema = z.strictObject({
  id: MethodId,
  sowWeeks,
  sowDates,
  lastSowWeeks,
  lastSowDate,
  /** It works, but the variety is not grown for it: beans for autumn that are sown in spring. */
  secondBest: z.boolean().optional(),
});
export type VarietyMethod = z.infer<typeof VarietyMethodSchema>;

export const VarietySchema = z.strictObject({
  id: Kebab,
  name: z.string().min(1),
  type: z.string().optional(),
  /**
   * The ways of growing that suit it, for a crop where that depends on the variety. One that is
   * missing here can still be chosen, with a caution. Absent = all alike, as far as anybody knows.
   */
  methods: z.array(VarietyMethodSchema).min(1).optional(),
  daysToMaturity: Range.optional(), // see the harvest rule on CropSchema
  harvestDates: HarvestDates.optional(),
  overrides: z
    .strictObject({
      spacing: SpacingSchema.optional(),
      hardiness: HardinessSchema.optional(),
      height: HeightSchema.optional(),
    })
    .optional(),
  resistances: z.array(z.string()).optional(),
  agm: z.boolean().optional(),
  notes: z.string().optional(),
});
export type Variety = z.infer<typeof VarietySchema>;

/**
 * The harvest rule. Perennials crop in the variety's `harvestDates`, or else in every one of
 * `perennial.harvestWindows`, once `yearsToFirstHarvest` have passed. For the rest, first match wins:
 * 1. the variety's `harvestDates`, if the method has `harvestDates` too
 * 2. the method's `harvestDates`
 * 3. the method's `daysToMaturity`
 * 4. the variety's `daysToMaturity`
 * 5. the crop's `daysToMaturity`
 * Dates mean the first such window that starts after the planting's first stage. Days count from
 * the stage in `maturityFrom`, or from the first stage when the method has no such stage.
 */
export const CropSchema = z.strictObject({
  id: Kebab, // stable: 'purple-sprouting-broccoli'
  name: z.string().min(1),
  aliases: z.array(z.string()),
  binomial: z.string().optional(),
  family: FamilySchema,
  rotationGroup: RotationGroupSchema,
  category: z.enum(['veg', 'herb', 'fruit', 'green-manure', 'flower']),
  lifecycle: z.enum(['annual', 'biennial', 'perennial']),
  hardiness: HardinessSchema,
  glyph: GlyphKeySchema,
  colour: z.string(), // art accent
  methods: z.array(CropMethodSchema).min(1),
  daysToMaturity: Range,
  maturityFrom: z.enum(['sow', 'transplant']),
  harvest: z.strictObject({
    /** 'stand' = keeps in the ground and is taken as needed, such as leeks, parsnips and kale. */
    style: z.enum(['once', 'pick-over', 'cut-and-come-again', 'store', 'stand']),
    durationDays: z.number().nonnegative(),
    readyWhen: z.string().optional(), // the signs to look for, for the harvest job
    pickEveryDays: z.number().positive().optional(), // the rhythm of picking over
    keepsDays: z.number().nonnegative().optional(), // stays good on the plant once ready
    /** What usually ends the picking before `durationDays` is over. */
    endsWith: z.array(z.enum(['frost', 'bolting', 'blight', 'heat', 'mildew'])).optional(),
  }),
  spacing: SpacingSchema,
  height: HeightSchema,
  /**
   * What suits it, the usual one first. `height.needsSupport` says whether it has to have one. Any
   * crop can go up something that is there already, or do without, so those are not in the list.
   */
  supports: z.array(SupportSchema.exclude(['existing', 'none'])).optional(),
  spreadCm: z.number().positive(),
  water: z.strictObject({
    need: z.enum(['low', 'medium', 'high']),
    kc: z.tuple([z.number(), z.number(), z.number()]),
    stageDays: z.tuple([z.number(), z.number(), z.number(), z.number()]), // initial, development, mid, late
    rootDepthCm: z.number().positive(),
    depletionP: z.number().min(0).max(1),
    criticalStages: z.array(z.string()),
  }),
  perennial: z
    .strictObject({
      harvestWindows: z.array(z.tuple([MonthDaySchema, MonthDaySchema])),
      yearsToFirstHarvest: z.number().nonnegative(),
      yearlyCare: z.array(
        z.strictObject({
          name: z.string(),
          window: z.tuple([MonthDaySchema, MonthDaySchema]),
          note: z.string().optional(),
          putsUpSupport: z.boolean().optional(), // as for `care`
        }),
      ),
    })
    .optional(),
  feed: z.enum(['light', 'moderate', 'heavy']),
  manure: z.enum(['wants', 'ok', 'avoid-fresh']),
  ph: Range.optional(),
  limeBefore: z.boolean().optional(),
  sun: z.enum(['full', 'part']),
  succession: z
    .strictObject({ intervalDays: z.number().positive(), maxSowings: z.int().positive() })
    .optional(),
  goodAfter: z.array(z.string()), // crop ids or rotation groups
  goodBefore: z.array(z.string()),
  problems: z.array(
    z.strictObject({
      problemId: Kebab,
      severity: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    }),
  ),
  protection: z.array(
    z.strictObject({
      type: z.enum(['fleece', 'mesh', 'netting', 'collar', 'cloche']),
      why: z.string(),
      fromStage: StageKeySchema.optional(),
    }),
  ),
  care: z.array(
    z.strictObject({
      name: z.string(),
      afterStage: StageKeySchema,
      offsetDays: z.number(),
      note: z.string().optional(),
      /** The job of putting up what holds the crop up. It makes way when that is another support. */
      putsUpSupport: z.boolean().optional(),
    }),
  ),
  /** What to look for, and how long after it the first harvest usually comes. */
  milestones: z
    .array(
      z.strictObject({
        key: MilestoneKeySchema,
        label: z.string().min(1),
        daysToFirstHarvest: Range,
        /** The same in growing degree days above `thermal.baseC`, where a source gives it. */
        gddToFirstHarvest: Range.optional(),
        note: z.string().optional(),
      }),
    )
    .optional(),
  /** Growing degree days from sowing or transplanting (see maturityFrom) to first harvest. */
  thermal: z
    .strictObject({
      baseC: z.number(),
      capC: z.number().optional(), // warmth above this adds nothing
      gddToMaturity: Range,
    })
    .optional(),
  observeHeight: z.boolean().optional(), // its height says how far along it is, so ask for it
  /** How long the seed usually keeps, cool and dry: [short, typical] in years. */
  seedLifeYears: Range.optional(),
  varieties: z.array(VarietySchema),
  notes: z.string(),
  sources: z.array(z.string()),
  quality: z.enum(['reviewed', 'unreviewed']),
});
export type Crop = z.infer<typeof CropSchema>;
/** What can put an end to a harvest before its time is up. */
export type HarvestEnd = NonNullable<Crop['harvest']['endsWith']>[number];

export const ProblemSchema = z.strictObject({
  id: Kebab,
  name: z.string().min(1),
  kind: z.enum(['pest', 'disease', 'disorder']),
  affects: z.array(z.string()), // rotation groups or crop ids
  activeMonths: z.array(z.int().min(1).max(12)),
  /** When to keep the crop covered. Absent = no dated risk, so go by `activeMonths`. */
  riskWindows: z.array(z.tuple([MonthDaySchema, MonthDaySchema])).optional(),
  trigger: z.enum(['hutton', 'frost', 'heat', 'wet-mild', 'dry-spell', 'wind']).optional(),
  prevention: z.array(z.string()),
  signs: z.string(),
  whatToDo: z.string(),
  soilPersistenceYears: z.number().positive().optional(),
  sources: z.array(z.string()),
});
export type Problem = z.infer<typeof ProblemSchema>;

// ── 4.2 Growing ──────────────────────────────────────────────────────────────

/**
 * A date in a plan that stays as it was set, because the user chose it or because it waits for a
 * bed, or with `shiftDays` how far a harvest is moved by warmth. What it comes to is up to
 * `schedule.expectationOf`.
 */
export const PinSchema = z.strictObject({
  /** Pricking out and hardening off have no date of their own: they follow the other stages. */
  stage: StageKeySchema.exclude(['prickOut', 'hardenOff']),
  /** Days by which the date is sooner than the crop would be ready. It keeps this lead. */
  sooner: z.int().nonnegative(),
  /** For planting out: the days of hardening off to make do with, once that had begun. */
  hardenDays: z.int().nonnegative().optional(),
  /**
   * For the first harvest: it is no date that stays. It is so many days later than the library's days
   * make it, or sooner when negative, because of how warm it is while this sowing grows.
   */
  shiftDays: z.int().optional(),
  /** The first day for starting the crop then. A pin for another season's start does not count. */
  start: ISODateSchema.optional(),
});
export type Pin = z.infer<typeof PinSchema>;

/** Why a crop came to nothing, asked while it is still known. The next plan can learn from it. */
export const FailureSchema = z.strictObject({
  cause: z.enum([
    'no-show', // the seed never came up
    'pest',
    'disease',
    'weather', // frost, wind, or too much rain
    'dry',
    'bolted', // it ran to seed
    'no-time', // nobody got round to it
    'other',
    'unknown', // asked, and the owner does not know
  ]),
  problemId: Kebab.optional(), // which pest or disease, when the library has it
  note: z.string().optional(),
});
export type Failure = z.infer<typeof FailureSchema>;

export const PlantingSchema = stored({
  plotId: Id,
  bedId: Id.nullable(), // null = planned but unplaced, or in pots at home
  cropId: Kebab,
  varietyId: Kebab.optional(),
  varietyName: z.string().optional(),
  seedPacketId: Id.optional(), // which packet it was sown from
  methodId: CropMethodSchema.shape.id,
  /**
   * Part of the bed in BED-LOCAL centimetres: 0,0 is the top-left of the bed's bounding box
   * before rotation (geometry's toBedLocal and toWorld convert). Absent = the whole bed.
   */
  region: ShapeSchema.optional(),
  /**
   * The planting that this one grows among, such as the sweetcorn for beans that climb it. It gets
   * the same bed and region as that one, which has no `hostId` of its own. Ask `growTogether` in
   * domain/spacing whether they still stand together.
   */
  hostId: Id.optional(),
  growItemId: Id.optional(), // the crop on the grow list that it came from, which may be gone since
  layout: z.enum(['rows', 'block', 'single', 'broadcast']),
  spacing: z
    .strictObject({ inRowCm: z.number().positive(), betweenRowCm: z.number().positive() })
    .optional(),
  rowDirectionDeg: z.number().optional(),
  plantCount: z.int().nonnegative().optional(),
  /** Absent = the usual one, which `supportOf` in domain/spacing works out. */
  support: SupportSchema.optional(),
  seasonYear: z.int(), // the harvest year it belongs to for rotation
  successionGroupId: Id.optional(),
  successionIndex: z.int().nonnegative().optional(),
  plan: z.partialRecord(StageKeySchema, z.strictObject({ from: ISODateSchema, to: ISODateSchema })),
  pinned: z.array(PinSchema).optional(), // the dates in plan that stay as set, in the order set, and a shifted harvest
  actual: z.partialRecord(StageKeySchema, ISODateSchema),
  /**
   * The dates in `actual` that are only about right, each written out again. An entry counts while
   * the two are the same day, so a date that is put right is exact whoever changed it. Ask
   * `schedule.isRoughly`.
   */
  about: z.partialRecord(StageKeySchema, ISODateSchema).optional(),
  failed: z.boolean().optional(), // status is derived: schedule.statusOf(planting, today)
  failedWhy: FailureSchema.optional(), // absent for one that failed = nobody has said
  seed: z.int(), // for stable glyph variation
  needsConfirm: z.boolean().optional(), // set when a smaller bed clipped its region
  notes: z.string().optional(),
});
export type Planting = z.infer<typeof PlantingSchema>;

/**
 * A crop on the grow list: what the owner wants to grow in a season, whether or not there is a bed
 * for it yet. A row for each crop, so that undo and merging two devices go crop by crop. What it
 * becomes are plantings, which name it in `growItemId`.
 */
export const GrowItemSchema = stored({
  plotId: Id,
  /**
   * The growing season it is wanted for, as rotation counts them (docs/03 §5.6). Garlic for 2028 is
   * planted in October 2027, and sprouting broccoli for 2027 is picked in 2028.
   */
  seasonYear: z.int(),
  cropId: Kebab,
  varietyId: Kebab.optional(),
  varietyName: z.string().optional(),
  seedPacketId: Id.optional(),
  amount: z.enum(['little', 'some', 'lots']).optional(), // absent = some
  /**
   * How many plants the owner wants in each sowing, where they set a number. It goes before
   * `amount`. Absent = as many as suit the household (docs/03 §4.6).
   */
  plants: z.int().min(1).max(999).optional(),
  /**
   * When the owner wants to start it, in that season: a day, or all of a month for one who only
   * knows that. It is the first stage of the way it is grown: sowing, or planting what is not sown.
   * Absent = at the best time.
   */
  start: z.strictObject({ from: ISODateSchema, to: ISODateSchema }).optional(),
  methodId: CropMethodSchema.shape.id.optional(), // absent = the way that suits the time
  succession: z.boolean().optional(), // sow it again and again, to keep it coming
  mustHave: z.boolean().optional(), // finds a place first when there is too little ground
  leftOut: z.int().optional(), // the season whose draft gives it no place, though it stays on the list
  /**
   * Where the draft of a season has it, and of that one only: a part of a bed (docs/03 §4.6). It is
   * counted in twelfths of the bed's longer side, from its left end, or from the top of a bed that is
   * taller than it is wide. So it follows a bed that is moved or resized.
   */
  place: z
    .strictObject({
      seasonYear: z.int(),
      bedId: Id,
      from: z.int().min(0).max(11),
      to: z.int().min(1).max(12),
      kept: z.boolean().optional(), // the owner put it here, or likes it here
    })
    .refine(({ from, to }) => from < to, { error: 'The end comes before the start' })
    .optional(),
}).refine((item) => !item.start || item.start.from <= item.start.to, {
  error: 'The last day comes before the first',
  path: ['start'],
});
export type GrowItem = z.infer<typeof GrowItemSchema>;

export const CustomCropSchema = stored({ crop: CropSchema });
export type CustomCrop = z.infer<typeof CustomCropSchema>;

export const CustomVarietySchema = stored({ cropId: Kebab, variety: VarietySchema });
export type CustomVariety = z.infer<typeof CustomVarietySchema>;

/** The seed box. How much is left is `amount`, or `count` for those who count. */
export const SeedPacketSchema = stored({
  cropId: Kebab,
  varietyId: Kebab.optional(), // a variety in the catalogue or one of the user's own
  varietyName: z.string(), // always set, and all there is for a variety that has no id
  supplier: z.string().optional(),
  packedYear: z.int().optional(), // on the packet, or the year it was bought
  sowBy: ISODateSchema.optional(),
  quantity: z.string().optional(), // as printed: 'about 300 seeds'
  amount: z.enum(['full', 'most', 'some', 'empty']).optional(),
  count: z.number().nonnegative().optional(),
  unit: z.enum(['seeds', 'g', 'sets', 'tubers', 'cloves', 'plants']).optional(),
  testedOn: ISODateSchema.optional(), // passed a germination test on this day
  finishedOn: ISODateSchema.optional(), // used up
  photoIds: z.array(Id).optional(), // the front and the back of it, say
  notes: z.string().optional(),
}).refine((p) => p.count === undefined || p.unit !== undefined, {
  error: 'Say what is counted',
  path: ['unit'],
});
export type SeedPacket = z.infer<typeof SeedPacketSchema>;
/** What a packet holds. A packet that does not say holds seed, or whatever the crop is grown from. */
export type SeedUnit = NonNullable<SeedPacket['unit']>;

// ── 4.3 Events (append-only facts) ───────────────────────────────────────────

export const WateringEventSchema = stored({
  bedId: Id,
  date: ISODateSchema,
  kind: z.enum(['soak', 'light', 'cans', 'litres', 'minutes']), // what the user tapped
  litres: z.number().nonnegative(), // always stored, resolved at log time
  method: WateringMethodSchema,
  sourceButtId: Id.optional(),
});
export type WateringEvent = z.infer<typeof WateringEventSchema>;

export const SoilCheckSchema = stored({
  bedId: Id,
  date: ISODateSchema,
  state: z.enum(['wet', 'moist', 'dry']),
});
export type SoilCheck = z.infer<typeof SoilCheckSchema>;

/** The user's rain gauge. */
export const RainReadingSchema = stored({
  plotId: Id,
  date: ISODateSchema,
  mm: z.number().nonnegative(),
});
export type RainReading = z.infer<typeof RainReadingSchema>;

/** The lowest that a max-min thermometer on the plot has shown since it was last set back. */
export const ColdReadingSchema = stored({
  plotId: Id,
  date: ISODateSchema, // read, and set back again
  since: ISODateSchema, // set back before that, always an earlier day
  minC: z.number().min(-40).max(40),
  /**
   * The lowest that the weather service had for the same nights when this was saved. Kept, because
   * the service reaches back only three months. Absent when it was not known.
   */
  areaMinC: z.number().optional(),
}).refine(({ since, date }) => since < date, {
  error: 'It was read before it was set back',
  path: ['since'],
});
export type ColdReading = z.infer<typeof ColdReadingSchema>;

/** The bed condition ledger. */
export const AmendmentSchema = stored({
  bedId: Id,
  date: ISODateSchema,
  about: z.boolean().optional(), // the date is only about right
  kind: z.enum([
    'manure',
    'compost',
    'leafmould',
    'lime',
    'fertiliser',
    'mulch',
    'mulch-removed',
    'green-manure-sown',
    'green-manure-dug-in',
    'dug',
    'forked',
    'weeded',
    'covered',
    'uncovered',
    'ph-test',
  ]),
  cover: CoverSchema.exclude(['open']).optional(), // required for 'covered'
  mulch: MulchSchema.exclude(['none']).optional(), // required for 'mulch'
  material: z.string().optional(), // 'well-rotted horse manure', 'Growmore' …
  fresh: z.boolean().optional(),
  amount: z.string().optional(),
  ph: z.number().min(0).max(14).optional(),
  notes: z.string().optional(),
})
  .refine((a) => a.kind !== 'covered' || a.cover !== undefined, {
    error: 'Say what the bed was covered with',
    path: ['cover'],
  })
  .refine((a) => a.kind !== 'mulch' || a.mulch !== undefined, {
    error: 'Say what the bed was mulched with',
    path: ['mulch'],
  });
export type Amendment = z.infer<typeof AmendmentSchema>;

export const HarvestSchema = stored({
  plantingId: Id.optional(), // one of plantingId or treeId
  treeId: Id.optional(),
  bedId: Id.optional(),
  date: ISODateSchema,
  quantity: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('g'), g: z.number().nonnegative() }),
    z.strictObject({ kind: z.literal('count'), n: z.number().nonnegative() }),
    z.strictObject({ kind: z.literal('rough'), size: z.enum(['handful', 'bowl', 'trug']) }),
  ]),
  final: z.boolean().optional(), // "that was the last of it": sets the planting's lastHarvest
  notes: z.string().optional(),
}).refine((h) => (h.plantingId === undefined) !== (h.treeId === undefined), {
  error: 'A harvest belongs to one planting or one tree',
});
export type Harvest = z.infer<typeof HarvestSchema>;

/** How a crop was doing on a day: the evidence that harvest forecasts are corrected with. */
export const ObservationSchema = stored({
  plantingId: Id.optional(),
  treeId: Id.optional(),
  bedId: Id.optional(),
  date: ISODateSchema,
  milestone: MilestoneKeySchema.optional(),
  /** Looked for the milestone, and it was not there yet. Do not count such a row as a sighting. */
  notYet: z.boolean().optional(),
  extent: z.enum(['some', 'half', 'most']).optional(), // how much of the crop shows the milestone
  readiness: z.enum(['not-yet', 'nearly', 'ready']).optional(), // the crop's `readyWhen` signs
  heightCm: z.number().nonnegative().optional(),
  vigour: z.enum(['behind', 'on-track', 'ahead']).optional(),
  photoIds: z.array(Id).optional(),
  notes: z.string().optional(),
})
  .refine(
    (o) =>
      o.milestone !== undefined ||
      o.heightCm !== undefined ||
      o.vigour !== undefined ||
      o.readiness !== undefined ||
      Boolean(o.notes),
    { error: 'An observation needs a milestone, a height, a vigour, a readiness or a note' },
  )
  .refine((o) => o.milestone !== undefined || (!o.notYet && o.extent === undefined), {
    error: 'Say which milestone this is about',
    path: ['milestone'],
  })
  .refine((o) => !o.notYet || o.extent === undefined, {
    error: 'A milestone that is not there yet has no extent',
    path: ['extent'],
  })
  .refine((o) => (o.plantingId === undefined) !== (o.treeId === undefined), {
    error: 'An observation belongs to one planting or one tree',
  });
export type Observation = z.infer<typeof ObservationSchema>;

export const ProblemLogSchema = stored({
  bedId: Id.optional(),
  plantingId: Id.optional(),
  treeId: Id.optional(),
  date: ISODateSchema,
  problemId: Kebab.optional(),
  title: z.string().min(1),
  severity: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  photoIds: z.array(Id).optional(),
  notes: z.string().optional(),
  resolvedAt: ISODateSchema.optional(),
});
export type ProblemLog = z.infer<typeof ProblemLogSchema>;

export const NoteSchema = stored({
  date: ISODateSchema,
  text: z.string(),
  bedId: Id.optional(),
  plantingId: Id.optional(),
  treeId: Id.optional(),
  photoIds: z.array(Id).optional(),
});
export type Note = z.infer<typeof NoteSchema>;

/** Resized to at most 1600 px before storage. */
export const PhotoSchema = stored({
  /** The picture itself. Its bytes, because a private window on an iPhone cannot keep a Blob. */
  jpeg: z.instanceof(ArrayBuffer),
  width: z.int().positive(),
  height: z.int().positive(),
  takenAt: z.number(),
});
export type Photo = z.infer<typeof PhotoSchema>;

/** User decisions about generated tasks. */
export const TaskStateSchema = stored({
  taskKey: z.string().min(1), // e.g. `${plantingId}:plantOut` or `alert:frost:2027-04-18`
  state: z.enum(['done', 'snoozed', 'dismissed']),
  until: ISODateSchema.optional(),
  doneAt: ISODateSchema.optional(),
});
export type TaskState = z.infer<typeof TaskStateSchema>;

export const CustomTaskSchema = stored({
  title: z.string().min(1),
  due: ISODateSchema.optional(),
  bedId: Id.optional(),
  doneAt: ISODateSchema.optional(),
  repeat: z.enum(['weekly', 'monthly', 'yearly']).optional(),
  /**
   * The first day that a job with a `repeat` was for. The next ones are counted from it, so that a
   * job for the 31st is back on the 31st after a shorter month. Absent = counted from `due`.
   */
  firstDue: ISODateSchema.optional(),
});
export type CustomTask = z.infer<typeof CustomTaskSchema>;

// ── 4.4 Caches and settings (not synced) ─────────────────────────────────────

export const WeatherDaySchema = z.strictObject({
  key: z.string(), // `${lat2},${lon2}:${date}`
  date: ISODateSchema,
  kind: z.enum(['observed', 'forecast']), // today counts as forecast
  rainMm: z.number(),
  et0Mm: z.number(),
  tMinC: z.number(),
  tMaxC: z.number(),
  rainProb: z.number().optional(), // 0 to 100
  gustKmh: z.number().optional(),
  soilTemp6cmC: z.number().optional(), // at 09:00, as weather stations read it
  humidHours90: z.number().optional(), // hours at 90% humidity or more
  weatherCode: z.int().optional(), // WMO code of the day's most significant weather
  sunHours: z.number().optional(),
  /**
   * Value h is the rain that falls from h:00 to h+1:00. For past days that a forecast request
   * covered, today and the next two days.
   */
  rainByHourMm: z.array(z.number()).length(24).optional(),
  /**
   * The night that ends on this date's morning, 18:00 to 09:00: its lowest temperature, and its
   * mean cloud and wind where known. Frost warnings use this.
   */
  night: z
    .strictObject({
      minC: z.number(),
      cloudPct: z.number().optional(),
      windKmh: z.number().optional(),
    })
    .optional(),
  fetchedAt: z.number(),
});
export type WeatherDay = z.infer<typeof WeatherDaySchema>;

/** One entry per year; null = no frost that year. */
const DayOfYear = z.array(z.number().nullable());
/** One value per month, January first. */
const Monthly = z.array(z.number()).length(12);
export const ClimateStatsSchema = z.strictObject({
  key: z.string(),
  computedAt: z.number(),
  years: z.number(),
  lastFrostDoy: DayOfYear,
  firstFrostDoy: DayOfYear,
  lastGrassFrostDoy: DayOfYear,
  /**
   * Usual weather over the same years: the mean daily minimum and maximum temperature of each
   * month, and its mean total of rain and ET0. `coolC` and `warmC` say what a cool and a warm year
   * add to those temperatures, as in −0.9 and 0.8: one year in four is cooler still in that month,
   * and one in four is warmer. They are missing from what an older version of the app worked out.
   */
  normals: z
    .strictObject({
      tMinC: Monthly,
      tMaxC: Monthly,
      rainMm: Monthly,
      et0Mm: Monthly,
      coolC: Monthly.optional(),
      warmC: Monthly.optional(),
    })
    .optional(),
});
export type ClimateStats = z.infer<typeof ClimateStatsSchema>;

/** Per device, not synced and not exported. Read and written by key through the repository. */
export const SettingsSchema = z.strictObject({
  theme: z.enum(['system', 'light', 'dark', 'sun']),
  pinnedTab: z.enum(['auto', 'today', 'plot', 'plan', 'journal']),
  lengthUnit: z.enum(['m', 'cm', 'ft']),
  /** By itself, because many who measure in metres think of wind in miles an hour. */
  windUnit: z.enum(['mph', 'kmh']),
  textures: z.boolean(),
  calm: z.boolean(),
  keepAwake: z.boolean(),
  lastBackupAt: z.number().nullable(),
  onboardingChecklist: z.record(z.string(), z.boolean()),
  /** Null until this device is paired. The code is the key to the records, so it is in no backup. */
  sync: z
    .strictObject({
      code: z.string().min(1),
      cursor: z.string(), // how far this device has read, in the service's own words
      lastSyncedAt: z.number().nullable(),
    })
    .nullable(),
  /**
   * The frosts that were forecast when Today was last open here, so that it can say when the forecast
   * has changed since. Null before the first look.
   */
  frostSeen: z
    .strictObject({
      /**
       * `updatedAt` of the plot then. A plot that has moved, or sits colder, has another forecast. Any
       * other edit of the plot counts too, so at worst a change of the forecast goes untold.
       */
      plotAt: z.number(),
      /** When that forecast was fetched. An older one, as in another tab, never takes its place. */
      forecastAt: z.number(),
      /** The last night that was looked at, by the morning that it ends on, as for all of these. */
      until: ISODateSchema,
      /** Every night at risk, soonest first. */
      nights: z.array(z.strictObject({ date: ISODateSchema, tMinC: z.number() })),
      /** The night that was warned of before the latest change, how cold it was to be, and the day of the change. */
      shift: z
        .strictObject({ date: ISODateSchema, tMinC: z.number(), on: ISODateSchema })
        .nullable(),
    })
    .nullable(),
  demoMode: z.boolean(),
});
export type Settings = z.infer<typeof SettingsSchema>;
export type SettingKey = keyof Settings;
export type WindUnit = Settings['windUnit'];
export type FrostSeen = NonNullable<Settings['frostSeen']>;

export const defaultSettings: Settings = {
  theme: 'system',
  pinnedTab: 'auto',
  lengthUnit: 'm',
  windUnit: 'mph',
  textures: true,
  calm: false,
  keepAwake: false,
  lastBackupAt: null,
  onboardingChecklist: {},
  sync: null,
  frostSeen: null,
  demoMode: false,
};

// ── 4.7 Computed values (never stored) ───────────────────────────────────────

export interface FrostDates {
  lastMedian: ISODate;
  lastSafe: ISODate;
  /** Nine springs in ten have no frost on the ground after it. Crops count from this one. */
  lastGrassSafe: ISODate;
  /** Nine autumns in ten have no frost on the ground before it. Crops count from this one. */
  firstSafe: ISODate;
  firstMedian: ISODate;
  source: 'computed' | 'override' | 'default'; // 'default' = UK-wide fallback until history loads
  years?: number;
}

export type PlantingStatus =
  | 'planned'
  | 'sown'
  | 'pricked-out'
  | 'hardening'
  | 'planted-out'
  | 'harvesting'
  | 'cleared'
  | 'failed';

/** How a crop gets on among the plants of another, its host, whose ground it shares. */
export type SharingFact =
  | 'climbs' // up the host's stems, so it needs no canes
  | 'covers' // the soil below a tall host, with big leaves
  | 'undersown' // scattered below a host that is up, and still there after it
  | 'in-time' // picked before the host needs the room
  | 'cooler' // does well in the shade that the host gives in summer
  | 'too-soon' // the host has to be further on first
  | 'crowded' // the host needs the room while it is still there
  | 'shaded' // by the host
  | 'swamps'; // too strong for the host

/** Structured facts; the UI writes the sentence. */
export type Reason =
  | { kind: 'rain'; mm: number; days: number }
  | { kind: 'et'; mm: number; days: number }
  | { kind: 'watered'; litres: number; date: ISODate }
  | { kind: 'forecast-rain'; mm: number; date: ISODate; probPct: number }
  | { kind: 'tree'; treeId: string; sharePct: number }
  | { kind: 'hedge'; areaId: string; sharePct: number }
  | { kind: 'cover'; cover: Cover }
  | { kind: 'mulch' }
  | { kind: 'soil-check'; state: SoilCheck['state']; date: ISODate }
  | { kind: 'critical-stage'; cropId: string; stage: string }
  | { kind: 'model-reset' }
  | { kind: 'rotation'; group: string; lastYear: number; minGapYears: number }
  | { kind: 'soil-disease'; problemId: string; untilYear: number }
  | { kind: 'amendment'; amendment: Amendment['kind']; date: ISODate }
  | { kind: 'season'; note: string }
  | { kind: 'soil-temp'; c: number; needC: number }
  | { kind: 'frost-risk'; date: ISODate; tMinC: number }
  /** `notYet`: somebody looked for it on that day, and it was not there. */
  | { kind: 'observation'; milestone: MilestoneKey; date: ISODate; notYet?: boolean }
  | { kind: 'height'; cm: number; expectedCm: number; date: ISODate }
  | { kind: 'thermal-time'; pct: number }
  | { kind: 'drift'; days: number; plantingId: string }
  | { kind: 'harvest-rate'; lastDate: ISODate; trend: 'rising' | 'steady' | 'falling' }
  /**
   * What a forecast counts from. `days` is how long after it the first harvest usually comes, as
   * [soonest, latest]. `planned`: it has yet to happen.
   */
  | {
      kind: 'counted-since';
      event: StageKey | MilestoneKey;
      date: ISODate;
      days?: [number, number];
      planned?: boolean;
      about?: boolean; // the date is only about right
    }
  /** Days that the weather has put on (+) or taken off, against a usual year on this plot. */
  | { kind: 'weather-pace'; days: number }
  /**
   * The same for how the crop has done on this plot in the seasons before. `general`: it goes by the
   * other crops here, because this one has no record yet.
   */
  | { kind: 'own-record'; days: number; seasons: number; general?: boolean }
  | { kind: 'readiness'; answer: NonNullable<Observation['readiness']>; date: ISODate }
  | { kind: 'vigour'; vigour: NonNullable<Observation['vigour']>; date: ISODate }
  /** Nobody has checked what the library says about this crop, so the forecast is wider. */
  | { kind: 'rough-figures' }
  /** What is likely to end the picking, and about when. */
  | { kind: 'ends-with'; what: HarvestEnd; date: ISODate }
  /** Why a crop runs late or early: the weather of so many days against a usual year. */
  | { kind: 'temperature'; diffC: number; days: number }
  | { kind: 'dry-bed'; days: number; since: ISODate }
  /** The share of the sun's energy that shade takes from the bed. */
  | { kind: 'shade'; sharePct: number }
  /** A check from being moved. `heldDays`: how much longer than is good they waited in their pots. */
  | { kind: 'transplant'; date: ISODate; heldDays?: number }
  | { kind: 'day-length' }
  | { kind: 'problem'; title: string; date: ISODate }
  /** What was to go in next, and on which day. */
  | { kind: 'follow-on'; cropId: string; date: ISODate }
  /** How long a young plant can wait in a bigger pot. 0 = it does not stand it. */
  | { kind: 'hold-limit'; cropId: string; days: number }
  /** The last day on which it is worth sowing, or planting out. */
  | { kind: 'latest-date'; cropId: string; date: ISODate; stage: 'sow' | 'plant' }
  /** Seed that should have come up: when it was sown, and the days that it takes as a rule. */
  | { kind: 'no-show'; sown: ISODate; days: [number, number] }
  /** Ground with nothing on it. Without `to`, nothing is planned after it. */
  | { kind: 'free-ground'; from: ISODate; to?: ISODate }
  | { kind: 'first-picking'; cropId: string; window: DateWindow }
  /**
   * About a planting with a `hostId`. `cropId` is the host's crop. `date` is the day from which the
   * host can take company, needs the room or shades the ground, but for `in-time` the day by which
   * this one is picked. `cm` is how tall the host has to be first.
   */
  | { kind: 'sharing'; fact: SharingFact; cropId: string; date?: ISODate; cm?: number }
  /** `ageYears` at its next sowing, when the packet has a year. `keepsYears` is [short, typical]. */
  | {
      kind: 'seed-age';
      cropId: string;
      ageYears?: number;
      keepsYears: [number, number];
      general?: boolean; // the crop has no figure of its own, so this is what most seed does
    }
  /** Sets, tubers, cloves and plants do not keep as seed does. They are for one planting season. */
  | {
      kind: 'seed-season';
      cropId: string;
      unit: Exclude<SeedUnit, 'seeds' | 'g'>;
      plantBy?: ISODate;
      over?: boolean; // whether that season has gone by, when the packet has a year to tell it by
    }
  /** 'soon': it is still to come, but before the next sowing. */
  | { kind: 'seed-sow-by'; date: ISODate; when: 'past' | 'soon' | 'ahead' }
  | { kind: 'seed-stock'; unit: SeedUnit; left: NonNullable<SeedPacket['amount']> | number }
  /** What the plan still sows or plants. `count` only when it can be worked out. */
  | { kind: 'seed-need'; unit: SeedUnit; sowings: number; count?: number; inBox: boolean }
  | { kind: 'seed-test'; date: ISODate } // the user found it still fine
  // Why the draft of a season puts a crop in a bed (docs/03 §5.8). `rotation` and `amendment` too.
  /** Its family is not on record in the bed, which goes back to `since`. */
  | { kind: 'rotation-clear'; group: string; since: number }
  | { kind: 'no-history' } // nobody knows what grew in the bed
  | { kind: 'follows'; cropId: string } // that one does the ground good for it
  | { kind: 'family-together'; group: string } // others of its group, which has a gap to keep
  | { kind: 'spreads'; problemId: string; cropId: string } // between it and what stands beside it
  /** Direct sun on a clear day in June, against what the crop needs. */
  | { kind: 'sun'; hours: number; need: Crop['sun'] }
  | { kind: 'near-water'; structureId: string }
  /** What its height means there. 'clear': no other bed is in its shade. */
  | { kind: 'tall-crop'; effect: 'clear' | 'shades' | 'windy' }
  /** Something else has the ground. `until` null = for years. */
  | { kind: 'taken'; cropId: string; until: ISODate | null }
  | { kind: 'no-room'; from: ISODate; until: ISODate } // in any bed, for as long as it needs it
  // Why there is an alert (docs/03 §5.7). `rain` and `forecast-rain` too.
  /** Days in a row that suit blight. Each was at least so warm, and damp for at least so long. */
  | { kind: 'blight-weather'; from: ISODate; to: ISODate; minC: number; humidHours: number }
  | { kind: 'gusts'; kmh: number; date: ISODate }
  | { kind: 'hot'; tMaxC: number; date: ISODate }
  /** When a pest is about that a cover keeps off. */
  | { kind: 'pest-season'; problemId: string; window: DateWindow }
  | { kind: 'text'; text: string }; // escape hatch; prefer a structured kind

export interface DateWindow {
  from: ISODate;
  to: ISODate;
}

export interface Task {
  key: string; // stable; matches TaskState.taskKey
  kind:
    | 'sow-indoors'
    | 'prick-out'
    | 'harden-off'
    | 'plant-out'
    | 'sow-direct'
    | 'harvest'
    | 'clear'
    | 'care'
    | 'water'
    | 'protect'
    | 'condition'
    | 'tree-care'
    | 'custom'
    | 'observe' // "Are the broad beans flowering yet?"
    | 'wait';
  title: string;
  window: DateWindow;
  /** The last day on which it is still worth doing. After that the crop has missed its season. */
  lastChance?: ISODate;
  bedId?: string;
  plantingId?: string;
  treeId?: string;
  reasons: Reason[];
  action?:
    | { stage: StageKey }
    | { amendment: Amendment['kind'] }
    | { cover: Exclude<Cover, 'open'> } // the bed counts as covered once it is done
    | { observe: MilestoneKey }
    | { readiness: true } // to be answered with not yet, nearly or ready
    | { water: true };
}

export interface Alert {
  key: string;
  kind: 'frost' | 'blight' | 'pest-window' | 'wind' | 'heat' | 'dry-spell';
  severity: 1 | 2 | 3;
  title: string;
  problemId?: string;
  affects: { plantingId: string }[];
  from: ISODate;
  to: ISODate;
  whatToDo: string;
  reasons: Reason[];
}

export interface Suggestion {
  key: string;
  cropId: string;
  methodId: CropMethod['id'];
  bedId: string;
  window: DateWindow;
  score: number;
  reasons: Reason[];
  cautions: Reason[];
}

/**
 * When a planting or a tree should crop, corrected by what was observed. `Planting.plan` stays the
 * user's. Just one of `plantingId` and `treeId` is set.
 */
export interface HarvestForecast {
  plantingId?: string;
  treeId?: string;
  firstHarvest: DateWindow;
  /** The likeliest day for it. It is no more exact than 'most likely the week of'. */
  likelyFirst: ISODate;
  lastHarvest: DateWindow;
  driftDays: number; // against the plan; positive = later
  /** 'check': something should have shown by now, and nobody has said so. Ask, and do not guess. */
  status: 'on-track' | 'late' | 'early' | 'check';
  confidence: 'low' | 'medium' | 'high';
  /** What to look for next, and when it is due. Saying so makes the forecast firmer. */
  nextMilestone?: { key: MilestoneKey; window: DateWindow };
  basis: Reason[];
}

/**
 * A suggested change to the plan. Nothing changes until it is accepted, and then all of it at once.
 * Dismissing it stores a TaskState whose taskKey is this key.
 */
export interface PlanAdjustment {
  key: string;
  kind:
    | 'shift-follow-on'
    | 'hold-and-pot-on'
    | 'interplant'
    | 'part-clear'
    | 'move-bed'
    | 'swap-crop'
    | 'green-manure'
    | 'bring-forward'
    | 'catch-crop'
    | 'delay-sowing'
    | 'resow'
    | 'clear-early';
  title: string;
  /** The planting that it is about: the one that runs late or early, failed, or is over. */
  about: string;
  bedId: string;
  /** The key of the proposal that this is another way out for. */
  alternativeTo?: string;
  /** New dates. `schedule.editWindow` turns each into what to store. */
  changes: { plantingId: string; stage: StageKey; from: ISODate; to: ISODate }[];
  /** Plantings that go to other ground, or in among another crop. */
  moves?: { plantingId: string; bedId: string; region?: Shape; hostId?: string }[];
  /** Plantings to give up, because something else takes their place. */
  drops?: string[];
  /**
   * More than one are the repeat sowings of a crop, the first of them first.
   * `like` is the planting to copy the variety, the layout and the ground from.
   */
  create?: {
    cropId: string;
    methodId: CropMethod['id'];
    bedId: string;
    region?: Shape;
    window?: DateWindow;
    like?: string;
    /** Plants in it. Absent = as many as its ground has room for. */
    plants?: number;
    /** The way that its rows run for them. Absent = the way that suits the ground best. */
    rowDirectionDeg?: number;
    /** For what was suggested: the entry on the grow list that it is, and which variety and packet. */
    growItemId?: string;
    varietyId?: string;
    varietyName?: string;
    seedPacketId?: string;
  }[];
  /** What to do besides, such as potting on. */
  jobs?: { title: string; due: ISODate }[];
  reasons: Reason[];
}
