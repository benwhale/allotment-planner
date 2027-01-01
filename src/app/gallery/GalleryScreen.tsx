import {
  Check,
  CircleHelp,
  Clock,
  Layers,
  Leaf,
  Plus,
  Redo2,
  Trash2,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { CropTile, Glyph } from '../../art';
import { builtInCrops } from '../../data/crops';
import { formatRange } from '../../domain/reasons/format';
import { type CropResult, sumOf } from '../../domain/results';
import type { Harvest } from '../../domain/types';
import { resolveWatering, type WateringChoice } from '../../domain/water';
import { type Conditions, conditionLabels } from '../../domain/weather';
import { BalanceBars } from '../../ui/BalanceBars';
import { type SheetSize, ShortSheet } from '../../ui/BottomSheet';
import { Button, IconButton } from '../../ui/Button';
import { Card, List, ListRow } from '../../ui/Card';
import { Chip, ChipRow, Tag } from '../../ui/Chip';
import { ChipChoice } from '../../ui/ChipChoice';
import { DateDots } from '../../ui/DateDots';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { EmptyState, Loading } from '../../ui/EmptyState';
import { SearchField, SelectField, Stepper, SwitchRow, TextField } from '../../ui/Fields';
import { HarvestAmount } from '../../ui/HarvestAmount';
import {
  ConditionIcon,
  FrostIcon,
  JournalIcon,
  LogIcon,
  PlanIcon,
  PlantIcon,
  PlotIcon,
  TodayIcon,
  WaterIcon,
} from '../../ui/icons';
import { LevelChart } from '../../ui/LevelChart';
import { MapKey, MapKeyItem } from '../../ui/MapKey';
import { MonthField } from '../../ui/MonthField';
import { type FrostBand, MonthStrip } from '../../ui/MonthStrip';
import { Notice } from '../../ui/Notice';
import { Paper, PaperRow, PaperSection } from '../../ui/Paper';
import { ResultNote } from '../../ui/ResultNote';
import { Section } from '../../ui/Section';
import { SeedStamp } from '../../ui/SeedStamp';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Stamp } from '../../ui/Stamp';
import { StepBetween } from '../../ui/StepBetween';
import { SunChart } from '../../ui/SunChart';
import { SurenessStamp } from '../../ui/SurenessStamp';
import { TickBox } from '../../ui/TickBox';
import { Tile, TileRow } from '../../ui/Tile';
import { showToast } from '../../ui/Toast';
import { ButtGauge, StateBadge } from '../../ui/Water';
import { WaterAmount } from '../../ui/WaterAmount';
import { WaterChart, type WaterChartDay } from '../../ui/WaterChart';
import { WaterSource } from '../../ui/WaterSource';
import { WeatherIcon } from '../../ui/WeatherIcon';
import { WhenChoice, type WhenOption } from '../../ui/WhenChoice';
import { type YearBar, YearChart } from '../../ui/YearChart';
import { examplesOn, setExamplesOn } from '../registry';
import { Screen } from '../Screen';
import { Mode, ModeButton, ModeSheet, useHideTabBar } from '../shell';
import type { ThemeName } from '../theme';

const themes: { name: ThemeName; label: string }[] = [
  { name: 'light', label: 'Light' },
  { name: 'dark', label: 'Dark' },
  { name: 'sun', label: 'Bright sun' },
];

const [firstCrop] = builtInCrops;
/** One of each outcome. */
const results: CropResult[] = firstCrop
  ? (['failed', 'partly', 'well', 'grown'] as const).map((outcome) => {
      const size = outcome === 'well' ? 'trug' : 'handful';
      const isFailed = outcome === 'failed' || outcome === 'partly';
      const picked =
        outcome === 'failed' ? [] : [{ quantity: { kind: 'rough' as const, size } as const }];
      return {
        ...{ crop: firstCrop, season: 2027, outcome, sowings: 1, cameThrough: [], problems: [] },
        failures: isFailed ? [{ why: { cause: 'disease' }, varietyName: undefined }] : [],
        picked: { times: picked.length, amount: sumOf(picked) },
        failedBefore: [],
      };
    })
  : [];
const watering = {
  soil: 'loam',
  wateringMethod: 'can',
  canLitres: 10,
  hoseLitresPerMin: 12,
} as const;
/** What a bed of 3.6 square metres asks for. */
const thirsty = { needLitres: 45, soakLitres: 45, wateredAreaM2: 3.6 };

/**
 * A dry week with a shower and a can in it, then a forecast, which starts with rain later today. As
 * rain, watering and dryness.
 */
const fortnight = (
  [
    [0, 0, 0.8],
    [0, 0, 1.1],
    [0, 0, 1.6],
    [0, 11, 0.2],
    [1, 0, 0.5],
    [3, 4, 0.1],
    [0, 0, 0.4],
    [2, 0, 0.7],
    [0, 0, 0.8],
    [0, 0, 1.3],
    [8, 0, 0.3],
    [0, 0, 0.6],
    [0, 0, 0.9],
    [0, 0, 1.2],
  ] as const
).map(
  ([rainMm, wateredMm, dryness], i): WaterChartDay => ({
    date: `2026-06-${String(8 + i).padStart(2, '0')}`,
    when: i < 7 ? 'past' : i === 7 ? 'today' : 'forecast',
    state: dryness >= 1 ? 'today' : 'fine',
    rainMm,
    ...(i === 7 ? { rainLaterMm: 3 } : {}),
    wateredMm,
    dryness,
  }),
);

/** Short names, long ones, and one with a variety under it. */
const ON_TILES = [
  'carrot',
  'leek',
  'lettuce-loose-leaf',
  'mangetout',
  'purple-sprouting-broccoli',
  'winter-squash',
];

/** A butt by a shed over the same fortnight: what is in it, and what was taken out. */
const levels = [
  [120, 0],
  [120, 0],
  [90, 30],
  [90, 0],
  [118, 0],
  [160, 0],
  [100, 60],
  [100, 0],
  [94, 6],
  [88, 6],
  [170, 6],
  [164, 6],
  [158, 6],
  [152, 6],
].map(([levelL = 0, drawnL = 0], i) => ({
  date: `2026-06-${String(8 + i).padStart(2, '0')}`,
  when: i < 7 ? ('past' as const) : i === 7 ? ('today' as const) : ('forecast' as const),
  levelL,
  drawnL,
}));

const butts = new Map([
  ['shed', { name: 'Water butt', levelL: 137, capacityL: 200 }],
  ['greenhouse', { name: 'Old butt', levelL: 4, capacityL: 100 }],
]);

/** A bed beside an evergreen hedge to the south of it: hours of sun, and those of an open bed. */
const sunny = [
  [0, 4.5],
  [1.2, 6.5],
  [4.6, 9],
  [8.3, 11.5],
  [11.6, 13.5],
  [12.8, 14],
  [12.4, 14],
  [9.7, 12.5],
  [6, 10],
  [2.5, 7.5],
  [0.3, 5],
  [0, 4],
].map(([hours = 0, openHours = 0]) => ({ hours, openHours }));

/** The last frost of thirty made-up springs. */
const lastFrosts = [
  '2026-03-19',
  '2026-03-24',
  ...['01', '03', '04', '06', '08', '09', '11', '12', '12', '13', '14', '15', '16', '16', '17']
    .concat(['17', '18', '19', '21', '22', '22', '24', '26', '28', '29', '30'])
    .map((day) => `2026-04-${day}`),
  '2026-05-05',
  '2026-05-16',
];

const TODAY = '2026-05-14';
const frosts: FrostBand[] = [
  { window: { from: '2026-10-28', to: '2027-04-21' }, risk: 'usual' },
  { window: { from: '2026-10-08', to: '2026-10-27' }, risk: 'may' },
  { window: { from: '2026-04-22', to: '2026-05-14' }, risk: 'may' },
];

const year: YearBar[] = [
  {
    label: 'Sow indoors',
    when: 'mid Feb to early Apr',
    look: 'indoors',
    windows: [{ from: '2026-02-15', to: '2026-04-05' }],
  },
  {
    label: 'Plant out',
    when: 'late Apr to mid Jun',
    look: 'outdoors',
    windows: [{ from: '2026-04-25', to: '2026-06-15' }],
  },
  {
    label: 'Pick',
    when: 'mid Nov to late Feb',
    look: 'harvest',
    windows: [{ from: '2026-11-15', to: '2027-02-25' }],
  },
  {
    label: 'Frost',
    when: 'late Oct to early May',
    look: 'frost',
    windows: [{ from: '2026-10-25', to: '2027-05-05' }],
  },
];

/** Every shared component in every theme. */
export function GalleryScreen() {
  const [examples, setExamples] = useState(examplesOn);
  useHideTabBar(true);
  return (
    <Screen title="Gallery" subtitle="Every shared component, in each theme" back="/settings">
      <Card>
        <SwitchRow
          label="Show the example feature"
          detail="Reloads the app with src/features/example switched on"
          checked={examples}
          onChange={(on) => {
            setExamples(on);
            setExamplesOn(on);
            window.location.reload();
          }}
        />
      </Card>
      <Overlays />
      {themes.map(({ name, label }) => (
        <section
          key={name}
          data-theme={name}
          aria-label={label}
          className="-mx-4 flex flex-col gap-5 bg-ground px-4 py-6 text-ink"
        >
          <h2 className="text-title">{label}</h2>
          <Specimens />
        </section>
      ))}
    </Screen>
  );
}

function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-sans text-small font-semibold">{name}</h3>
      {children}
    </div>
  );
}

function Specimens() {
  const [crop, setCrop] = useState('beans');
  const [tile, setTile] = useState('leek');
  const [span, setSpan] = useState('week');
  const [look, setLook] = useState('');
  const [source, setSource] = useState<string | undefined>('shed');
  const [litres, setLitres] = useState(10);
  const [rows, setRows] = useState(1);
  const [on, setOn] = useState(true);
  const [day, setDay] = useState(TODAY);
  const [season, setSeason] = useState(2027);
  const [text, setText] = useState('');
  const [bed, setBed] = useState('a');
  const [month, setMonth] = useState<number | null>(4);
  const [sown, setSown] = useState(false);
  const [picked, setPicked] = useState<Harvest['quantity']>({ kind: 'rough', size: 'bowl' });
  const [lifted, setLifted] = useState<Harvest['quantity']>({ kind: 'count', n: 3 });
  const [choice, setChoice] = useState<WateringChoice>({ kind: 'cans', cans: 3 });
  return (
    <>
      <Specimen name="Type">
        <div>
          <p className="font-display text-title font-semibold">Title</p>
          <p className="font-display text-heading font-semibold">Heading</p>
          <p className="text-lead">Lead text</p>
          <p className="text-body">Body text</p>
          <p className="text-small text-ink-muted">Small, muted text</p>
          <p className="font-display text-numeral">18 litres</p>
        </div>
      </Specimen>
      <Specimen name="Button">
        <div className="flex flex-wrap gap-3">
          <Button>Save</Button>
          <Button variant="water" icon={WaterIcon}>
            Water
          </Button>
          <Button variant="secondary">Cancel</Button>
          <Button variant="quiet">Skip</Button>
          <Button variant="destructive" icon={Trash2}>
            Delete
          </Button>
          <Button disabled>Not yet</Button>
          <IconButton icon={Plus} label="Add" raised />
          <IconButton icon={Layers} label="View options" word="View" raised />
        </div>
        <div className="grid grid-cols-4 gap-3">
          <Button tall variant="water" icon={WaterIcon}>
            Watered
          </Button>
          <Button tall variant="secondary" icon={PlantIcon}>
            Plant
          </Button>
          <Button tall variant="secondary" icon={LogIcon}>
            Log
          </Button>
          <Button tall variant="secondary" icon={ConditionIcon}>
            Condition
          </Button>
        </div>
      </Specimen>
      <Specimen name="Our own icons">
        <div className="flex flex-wrap gap-4">
          {[
            TodayIcon,
            PlotIcon,
            PlanIcon,
            JournalIcon,
            WaterIcon,
            PlantIcon,
            LogIcon,
            ConditionIcon,
            FrostIcon,
          ].map((Icon) => (
            <Icon key={Icon.displayName} className="size-6" />
          ))}
        </div>
      </Specimen>
      <Specimen name="Weather">
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(conditionLabels) as Conditions[]).map((conditions) => (
            <span key={conditions} className="flex items-center gap-2">
              <WeatherIcon conditions={conditions} className="size-8" />
              {conditionLabels[conditions]}
            </span>
          ))}
        </div>
      </Specimen>
      <Specimen name="Chip and tag">
        <ChipRow label="Crop">
          {['beans', 'peas', 'leeks', 'beetroot', 'potatoes'].map((c) => (
            <Chip key={c} selected={crop === c} onClick={() => setCrop(c)}>
              {c}
            </Chip>
          ))}
          <Chip disabled>garlic</Chip>
        </ChipRow>
        <div className="flex flex-wrap gap-2">
          <Tag>Neutral</Tag>
          <Tag tone="leaf" icon={Leaf}>
            Growing
          </Tag>
          <Tag tone="water" icon={WaterIcon}>
            Watered
          </Tag>
          <Tag tone="amber" icon={CircleHelp}>
            Check me
          </Tag>
          <Tag tone="alert" icon={TriangleAlert}>
            Frost
          </Tag>
        </div>
      </Specimen>
      <Specimen name="Tiles">
        <div className="-mx-4">
          <TileRow label="Crop to put in a bed">
            {builtInCrops
              .filter(({ id }) => ON_TILES.includes(id))
              .map((c) => (
                <Tile
                  key={c.id}
                  picture={<CropTile crop={c} />}
                  name={c.name}
                  detail={c.id === 'leek' ? 'Musselburgh' : undefined}
                  selected={tile === c.id}
                  onClick={() => setTile(c.id)}
                />
              ))}
          </TileRow>
        </div>
      </Specimen>
      <Specimen name="State badge and droplet gauge">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <StateBadge level="wet" />
          <StateBadge level="fine" />
          <StateBadge level="soon" />
          <StateBadge level="today" detail="about 18 litres" />
          <StateBadge level="today" canWait detail="can wait for rain" />
        </div>
      </Specimen>
      <Specimen name="Water chart">
        <WaterChart days={fortnight} label="A bed’s water over a fortnight" />
      </Specimen>
      <Specimen name="Butt gauge, and a strip with a mark over each word">
        <Stamp
          tone="water"
          mark={<ButtGauge fill={0.7} className="size-4" />}
          detail="about 140 of 200 litres"
        >
          Three quarters full
        </Stamp>
        <SegmentedControl
          label="How full does it look?"
          showLabel
          value={look}
          onChange={setLook}
          options={[
            { value: '0', label: 'Empty', mark: <ButtGauge fill={0} /> },
            { value: '0.5', label: '½', mark: <ButtGauge fill={0.5} /> },
            { value: '1', label: 'Full', mark: <ButtGauge fill={1} /> },
          ]}
        />
      </Specimen>
      <Specimen name="Level chart">
        <LevelChart days={levels} capacityL={200} label="How much is in a butt over a fortnight" />
      </Specimen>
      <Specimen name="Sun chart">
        <SunChart label="Sun on a bed beside a hedge in each month" months={sunny} month={12} />
      </Specimen>
      <Specimen name="Water source">
        <WaterSource butts={butts} value={source} onChange={setSource} />
      </Specimen>
      <Specimen name="Balance bars">
        <BalanceBars
          label="Water in the last 7 days"
          unit="mm"
          bars={[
            { label: 'Rain', value: 3, look: 'water' },
            { label: 'Lost to sun and wind', value: 31, look: 'lost' },
            { label: 'Rain in the next two days', value: 9, look: 'ahead' },
          ]}
        />
      </Specimen>
      <Specimen name="Date dots">
        <DateDots
          label="Last frost in spring"
          dates={lastFrosts}
          marks={[
            { date: '2026-04-16', label: 'Usually' },
            { date: '2026-05-05', label: 'Safe from' },
          ]}
        />
      </Specimen>
      <Specimen name="Notice">
        <Notice
          icon={FrostIcon}
          title="Frost tonight"
          urgent
          action={<Button variant="secondary">They’re covered</Button>}
        >
          About −1 °C by morning. Cover the courgettes in Bed 4, or bring them in.
        </Notice>
        <Notice icon={FrostIcon} title="Frost on Saturday">
          About 1 °C on the ground. The French beans in Bed 6 would need a cover.
        </Notice>
      </Specimen>
      <Specimen name="Year chart">
        <YearChart bars={year} today={TODAY} />
      </Specimen>
      <Specimen name="Month strip">
        <MonthStrip
          label="Date shown on the plot"
          date={day}
          today={TODAY}
          flagOn={(on) =>
            `${on < TODAY ? 'Logged' : on > TODAY ? 'Plan' : 'Today'}, ${formatRange({ from: on, to: on })}`
          }
          spoken={day}
          frost={frosts}
          onChange={setDay}
        />
      </Specimen>
      <Specimen name="Key of a layer on the map">
        <MapKey>
          <MapKeyItem fill="var(--rot-legume)" letter="L">
            Peas and beans
          </MapKeyItem>
          <MapKeyItem fill="var(--rot-cucurbit)" letter="C">
            Squash family
          </MapKeyItem>
          <MapKeyItem>Nothing yet</MapKeyItem>
        </MapKey>
      </Specimen>
      <Specimen name="Water amount">
        <WaterAmount
          value={resolveWatering(choice, thirsty, watering)}
          defaults={watering}
          onChange={setChoice}
        />
      </Specimen>
      <Specimen name="Stamp">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <Stamp icon={PlantIcon}>Good</Stamp>
          <Stamp tone="soon" icon={TriangleAlert}>
            Test first
          </Stamp>
          <Stamp tone="today" icon={FrostIcon}>
            Frost tonight
          </Stamp>
        </div>
      </Specimen>
      <Specimen name="Seed stamp">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {(['good', 'use-this-year', 'test-first', 'replace'] as const).map((state) => (
            <SeedStamp key={state} judged={{ state, nextUse: '2026-06-01' }} today={TODAY} />
          ))}
        </div>
      </Specimen>
      <Specimen name="Result note">
        <div className="flex flex-col items-start gap-2">
          {results.map((result) => (
            <ResultNote key={result.outcome} result={result} names={{ cause: () => 'Blight' }} />
          ))}
        </div>
      </Specimen>
      <Specimen name="Sureness stamp">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {(['high', 'medium', 'low'] as const).map((confidence) => (
            <SurenessStamp key={confidence} confidence={confidence} />
          ))}
        </div>
      </Specimen>
      <Specimen name="Segmented control">
        <SegmentedControl
          label="Span"
          value={span}
          onChange={setSpan}
          options={[
            { value: 'day', label: 'Day' },
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
        />
      </Specimen>
      <Specimen name="Chip choice and when choice">
        <EndingChoices />
      </Specimen>
      <Specimen name="Stepper">
        <Stepper label="Water" unit="litres" min={0} max={99} value={litres} onChange={setLitres} />
        <Stepper label="Rows" min={1} max={9} value={rows} onChange={setRows} />
        <div className="grid grid-cols-2 gap-3">
          <Stepper stacked label="Across" unit="m" min={1} value={rows} onChange={setRows} />
          <Stepper stacked label="Down" unit="m" min={0} value={litres} onChange={setLitres} />
        </div>
        <div className="flex">
          <StepBetween
            label="Year"
            less={{
              label: 'Year before',
              onPress: season > 2025 ? () => setSeason(season - 1) : undefined,
            }}
            more={{
              label: 'Year after',
              onPress: season < 2027 ? () => setSeason(season + 1) : undefined,
            }}
          >
            {season}
          </StepBetween>
        </div>
      </Specimen>
      <Specimen name="Harvest amount">
        <HarvestAmount value={picked} onChange={setPicked} />
        <HarvestAmount counted="leeks" value={lifted} onChange={setLifted} />
      </Specimen>
      <Specimen name="Fields">
        <TextField label="Name" hint="What you call it" defaultValue="Bean bed" />
        <TextField label="Length" error="Type a number" defaultValue="long" />
        <SelectField
          label="Bed"
          value={bed}
          onChange={setBed}
          options={[
            { value: 'a', label: 'Bean bed' },
            { value: 'b', label: 'Leek bed' },
          ]}
        />
        <MonthField label="Sow in" value={month} usual={[3, 4]} onChange={setMonth} />
        <SearchField label="Find a crop" value={text} onChange={setText} />
        <SwitchRow label="Frost warnings" detail="From April" checked={on} onChange={setOn} />
        <SwitchRow
          label="Musselburgh"
          detail="2023, some left"
          aside={
            <SeedStamp
              judged={{ state: 'test-first', nextUse: '2026-06-01' }}
              today={TODAY}
              inColumn
            />
          }
          checked={on}
          onChange={setOn}
        />
        <SwitchRow label="A setting that is fixed" checked disabled onChange={() => {}} />
      </Specimen>
      <Specimen name="Paper">
        <Paper title="May 2026" detail="3 jobs, as planned on Fri 1 May 2026.">
          <PaperSection title="Bed 2">
            <PaperRow
              title="Sow carrots"
              aside="4 to 18 May"
              notes={['Depth: 1 cm. Rows: 15, 45 and 75 cm from the north side.']}
            />
            <PaperRow title="Net the peas" />
          </PaperSection>
          <PaperSection title="Around the plot">
            <PaperRow title="Without a line to write on" aside="by 30 May" hasLine={false} />
          </PaperSection>
        </Paper>
      </Specimen>
      <Specimen name="Card and list row">
        <Card title="Card">
          <List label="Jobs">
            <ListRow
              icon={PlantIcon}
              title="Sow broad beans"
              detail="Bean bed, 3 rows"
              onSelect={() => showToast({ title: 'Row pressed' })}
            />
            <ListRow
              picture={<Glyph glyph="leek" size={48} />}
              title="Leek"
              detail="Sow indoors from mid Feb"
              onSelect={() => showToast({ title: 'Row pressed' })}
            />
            <ListRow title="A row that only tells" detail="It has no action" />
            <ListRow
              picture={<Glyph glyph="beet" size={48} />}
              title="Beetroot"
              detail="With a control of its own at the end"
              onSelect={() => showToast({ title: 'Row pressed' })}
              action={
                <IconButton
                  raised
                  icon={sown ? Check : Plus}
                  label="Beetroot on the list"
                  pressed={sown}
                  onClick={() => setSown(!sown)}
                />
              }
            />
            <ListRow
              title="Leek bed"
              aside={<StateBadge level="today" inColumn />}
              onSelect={() => showToast({ title: 'Row pressed' })}
            />
            <ListRow title="Bean bed" aside={<StateBadge level="fine" inColumn />} />
            <ListRow
              lead={<TickBox label="Done: sow radishes" checked={sown} onChange={setSown} />}
              title="Sow radishes"
              detail="Ticking it does not open the row. Swipe it to tick it off or put it off."
              onSelect={() => showToast({ title: 'Row pressed' })}
              swipe={{
                right: { label: 'Done', icon: LogIcon, run: () => setSown(true) },
                left: {
                  label: 'Later',
                  icon: Clock,
                  run: () => showToast({ title: 'Put off until tomorrow' }),
                },
              }}
            />
          </List>
        </Card>
      </Specimen>
      <Specimen name="Tick box">
        <div className="flex items-center gap-1">
          <TickBox label="Done: sow broad beans" checked={sown} onChange={setSown} />
          <span className="font-semibold">Sow broad beans</span>
        </div>
        <div className="flex items-center gap-1">
          <TickBox label="Done: dig the trench" checked disabled onChange={() => {}} />
          <span className="font-semibold">Dig the trench (ticked for good)</span>
        </div>
      </Specimen>
      <Specimen name="Section">
        <Section title="Soil" defaultOpen>
          Manured about 3 weeks ago.
        </Section>
      </Specimen>
      <Specimen name="Empty state and loading">
        <EmptyState
          icon={PlantIcon}
          title="Nothing growing yet"
          action={<Button>Add a crop</Button>}
        >
          Crops you add will show here.
        </EmptyState>
        <Loading />
      </Specimen>
    </>
  );
}

/** These open over the page, so they take the theme from Settings. */
function Overlays() {
  const [open, setOpen] = useState<'dialog' | 'confirm' | 'sheet' | 'short' | null>(null);
  const [isTicked, setIsTicked] = useState(true);
  const [inMode, setInMode] = useState(false);
  const [size, setSize] = useState<SheetSize>('half');
  const [asking, setAsking] = useState(false);
  const close = () => setOpen(null);
  return (
    <Card title="Opens over the page">
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => setOpen('dialog')}>
          Dialog
        </Button>
        <Button variant="secondary" onClick={() => setOpen('confirm')}>
          Confirm
        </Button>
        <Button variant="secondary" onClick={() => setOpen('sheet')}>
          Sheet
        </Button>
        <Button variant="secondary" onClick={() => setOpen('short')}>
          Short sheet
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            showToast({ title: 'Watered 3 beds', action: { label: 'Undo', run: () => {} } })
          }
        >
          Toast
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            showToast({
              title: 'Watered 3 beds',
              detail: 'About 90 litres',
              action: { label: 'Undo', run: () => {} },
              otherAction: { label: 'Change amount', run: () => {} },
            })
          }
        >
          Toast with two actions
        </Button>
        <Button variant="secondary" onClick={() => setInMode(true)}>
          Mode
        </Button>
      </div>
      {inMode && (
        <Mode
          title="A mode"
          detail="It names itself, and has its own buttons."
          aside={<Button variant="secondary">More</Button>}
        >
          <ModeButton small icon={Undo2} label="Undo" />
          <ModeButton small icon={Redo2} label="Redo" disabled />
          <ModeButton icon={Plus} label="Add" onClick={() => setOpen('sheet')} />
          <ModeButton
            variant="primary"
            icon={Check}
            label="Done"
            onClick={() => {
              close();
              setInMode(false);
            }}
          />
        </Mode>
      )}
      <Dialog
        open={open === 'dialog'}
        onClose={close}
        title="A dialog"
        actions={<Button onClick={close}>Done</Button>}
      >
        For a short choice that needs an answer.
      </Dialog>
      <ConfirmDialog
        open={open === 'confirm'}
        onClose={close}
        onConfirm={close}
        title="Delete this bed?"
        confirmLabel="Delete bed"
      >
        For things that can’t be undone.
      </ConfirmDialog>
      <ShortSheet open={open === 'short'} onClose={close} title="A short sheet">
        <SwitchRow
          label="A choice about the page"
          detail="Which stays in view, and shows what it does."
          checked={isTicked}
          onChange={setIsTicked}
        />
      </ShortSheet>
      <ModeSheet
        open={open === 'sheet'}
        onClose={close}
        title="A sheet"
        size={size}
        onSizeChange={setSize}
        peek={<p className="text-small text-ink-muted">This line shows at every height.</p>}
      >
        <div className="flex flex-col items-start gap-3">
          <p>Drag it, or press its handle.</p>
          <Button variant="secondary" onClick={() => setAsking(true)}>
            Dialog on top
          </Button>
          <Dialog open={asking} onClose={() => setAsking(false)} title="A dialog over a sheet">
            The page and the sheet are dimmed. Closing this leaves the sheet as it was.
          </Dialog>
        </div>
      </ModeSheet>
    </Card>
  );
}

/** What is asked about a crop that failed, or of a job that was done some time ago. */
function EndingChoices() {
  const [cause, setCause] = useState<string>();
  const [when, setWhen] = useState<WhenOption>();
  return (
    <div className="flex flex-col gap-4">
      <ChipChoice
        label="What went wrong?"
        options={[
          { id: 'blight', label: 'Blight' },
          { id: 'dry', label: 'Dried out' },
          { id: 'unknown', label: 'Not sure' },
        ]}
        value={cause}
        onChange={setCause}
      />
      <WhenChoice
        label="Roughly when?"
        options={[
          { id: 'mid', label: 'Mid May', date: '2027-05-15', isRough: true },
          { id: 'late', label: 'Late May', date: '2027-05-25', isRough: true },
          { id: 'forgotten', label: 'Can’t remember', date: '2027-05-20', isRough: true },
        ]}
        value={when}
        today="2027-06-10"
        onChange={setWhen}
      />
    </div>
  );
}
