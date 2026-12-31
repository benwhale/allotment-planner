/** How much of a crop goes in, and how often. */
import { useSetting } from '@/db';
import { type Fit, groupingOf } from '@/domain/spacing';
import type { Bed } from '@/domain/types';
import { Stepper, SwitchRow } from '@/ui/Fields';
import { formatSize } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import type { Grown } from '../model/grown';
import {
  type Amount,
  isSpacedByWarmth,
  LEAST_DAYS,
  mostTimes,
  type Place,
  type Proposal,
  usualRepeat,
} from '../model/propose';
import { spaceOf } from '../model/space';
import type { Own } from '../model/when';
import { fitWords, sowingGapWords } from '../model/words';
import { FormPart } from './FormPart';
import { SpaceFields } from './SpaceFields';

// ── How much ─────────────────────────────────────────────────────────────────

/** One at a time while there are few, and in bigger steps for a bed full of leeks. */
const stepFrom = (count: number) => (count < 20 ? 1 : count < 60 ? 5 : count < 300 ? 10 : 50);

/** The number of plants that somebody has set, which another space does not change. */
function settledCount(amount: Amount, { count, capacity }: Fit): number | undefined {
  if ('region' in amount) return amount.count;
  if ('plants' in amount) return amount.plants;
  return 'spots' in amount && count < capacity ? count : undefined;
}

/** The space is marked out by hand. */
const OWN = 'own';

export function AmountPart({
  proposal,
  bed,
  onChange,
}: {
  proposal: Proposal;
  bed: Pick<Bed, 'shape'>;
  onChange: (part: Own) => void;
}) {
  const { wish, support, sowings, mostPlants, company } = proposal;
  const unit = useSetting('lengthUnit') ?? 'm';
  const [first] = sowings;
  if (!first) return null;
  const { fit, region } = first;
  const isGrouped = groupingOf(support) !== undefined;
  const setAmount = (amount: Amount) => onChange({ amount });
  const settled = settledCount(wish.amount, fit);
  const own = 'region' in wish.amount ? wish.amount.region : undefined;
  const plants = fit.pattern !== 'scatter' && (
    <Stepper
      label={sowings.length > 1 ? 'Plants in each sowing' : 'Plants'}
      value={fit.count}
      min={1}
      max={mostPlants}
      step={stepFrom(fit.count)}
      onChange={(count) => setAmount(own ? { region: own, count } : { plants: count })}
    />
  );
  // Among others it stands where they leave room, so there is nothing else to choose.
  if (wish.among) {
    return (
      <FormPart title="How much">
        {plants}
        <p className="text-ink-muted">{fitWords(fit, unit, company?.host.crop)}.</p>
      </FormPart>
    );
  }
  return (
    <FormPart title="How much">
      <SegmentedControl
        label="How much of the free ground"
        value={own ? OWN : 'share' in wish.amount ? String(wish.amount.share) : ''}
        options={[
          { value: '1', label: 'All of it' },
          { value: '0.5', label: 'Half' },
          { value: '0.25', label: 'A quarter' },
          { value: OWN, label: 'My own' },
        ]}
        onChange={(value) =>
          setAmount(
            value === OWN
              ? { region: spaceOf(proposal, bed), count: settled }
              : { share: Number(value) },
          )
        }
      />
      {own?.type === 'rect' && (
        <SpaceFields
          space={own}
          bed={bed}
          onChange={(region) => setAmount({ region, count: settled })}
        />
      )}
      {plants && (
        <>
          {plants}
          {/* Canes that lean on each other settle how the plants stand. */}
          {!isGrouped && (
            <SegmentedControl
              label="Set out in"
              value={wish.layout}
              options={[
                { value: 'rows', label: 'Rows' },
                { value: 'block', label: 'A block' },
              ]}
              onChange={(layout) => onChange({ layout })}
            />
          )}
          {fit.pattern === 'rows' && fit.count > 1 && (
            <SwitchRow
              label="Turn the rows"
              checked={wish.isTurned ?? false}
              onChange={(isTurned) => onChange({ isTurned })}
            />
          )}
        </>
      )}
      <p className="text-ink-muted">
        {region
          ? `${sowings.length > 1 ? 'Each takes' : 'They take'} ${formatSize(region, unit)}. `
          : 'They fill the whole bed. '}
        {fitWords(fit, unit)}.
      </p>
    </FormPart>
  );
}

// ── Again ────────────────────────────────────────────────────────────────────

export function RepeatPart({
  proposal,
  place,
  dropped,
  onChange,
}: {
  proposal: Proposal;
  place: Place;
  /** Sowings of the plan that are left out by now. */
  dropped: readonly Grown[];
  onChange: (part: Own) => void;
}) {
  const { crop, sowings, wish } = proposal;
  // Nothing is sown again and again on ground that is shared.
  if (crop.perennial || wish.started || wish.among || wish.around) return null;
  const usual = usualRepeat(crop);
  const { repeat } = wish;
  const { everyDays, times } = repeat ?? usual;
  const most = mostTimes(proposal, place);
  const byWarmth = isSpacedByWarmth(sowings);
  const set = (part: Partial<typeof usual>) =>
    onChange({ repeat: { everyDays, times: Math.min(times, most), ...part } });
  return (
    <FormPart title="Again later">
      <SwitchRow
        label="Repeat sowings"
        detail="Sow the same again, for a steady supply."
        checked={repeat !== undefined}
        onChange={(isOn) => onChange({ repeat: isOn ? usual : undefined })}
      />
      {repeat && (
        <>
          {most > 1 && (
            <Stepper
              label="Sowings"
              value={Math.min(times, most)}
              min={2}
              max={most}
              onChange={(n) => set({ times: n })}
            />
          )}
          <Stepper
            label={byWarmth ? 'Days between pickings' : 'Days between them'}
            value={everyDays}
            min={LEAST_DAYS}
            max={90}
            onChange={(n) => onChange({ repeat: { times, everyDays: n } })}
          />
          {byWarmth && <p>{sowingGapWords(proposal)}</p>}
          {times >= most && most < MANY_TIMES && (
            <p>
              {most === 1
                ? 'There is time for only one sowing before the season ends.'
                : `There is time for ${most} sowings before the season ends.`}
            </p>
          )}
        </>
      )}
      {dropped.some(({ row }) => row.notes) && (
        <p>A sowing that is left out has a note, which is not kept.</p>
      )}
    </FormPart>
  );
}

/** No more than this are ever offered, however long the season is. */
const MANY_TIMES = 12;
