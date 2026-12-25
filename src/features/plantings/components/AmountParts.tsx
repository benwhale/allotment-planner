/** How much of a crop goes in, and how often. */
import { useSetting } from '@/db';
import { groupingOf } from '@/domain/spacing';
import { Stepper, SwitchRow } from '@/ui/Fields';
import { formatSize } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import type { Grown } from '../model/grown';
import {
  type Amount,
  LEAST_DAYS,
  mostTimes,
  type Place,
  type Proposal,
  usualRepeat,
} from '../model/propose';
import type { Own } from '../model/when';
import { fitWords } from '../model/words';
import { FormPart } from './FormPart';

// ── How much ─────────────────────────────────────────────────────────────────

/** One at a time while there are few, and in bigger steps for a bed full of leeks. */
const stepFrom = (count: number) => (count < 20 ? 1 : count < 60 ? 5 : count < 300 ? 10 : 50);

export function AmountPart({
  proposal: { wish, support, sowings, mostPlants, company },
  onChange,
}: {
  proposal: Proposal;
  onChange: (part: Own) => void;
}) {
  const unit = useSetting('lengthUnit') ?? 'm';
  const [first] = sowings;
  if (!first) return null;
  const { fit, region } = first;
  const isGrouped = groupingOf(support) !== undefined;
  const setAmount = (amount: Amount) => onChange({ amount });
  const plants = fit.pattern !== 'scatter' && (
    <Stepper
      label={sowings.length > 1 ? 'Plants in each sowing' : 'Plants'}
      value={fit.count}
      min={1}
      max={mostPlants}
      step={stepFrom(fit.count)}
      onChange={(count) => setAmount({ plants: count })}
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
        value={'share' in wish.amount ? String(wish.amount.share) : ''}
        options={[
          { value: '1', label: 'All of it' },
          { value: '0.5', label: 'Half' },
          { value: '0.25', label: 'A quarter' },
        ]}
        onChange={(value) => setAmount({ share: Number(value) })}
      />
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
  const { crop, wish } = proposal;
  // Nothing is sown again and again on ground that is shared.
  if (crop.perennial || wish.started || wish.among || wish.around) return null;
  const usual = usualRepeat(crop);
  const { repeat } = wish;
  const { everyDays, times } = repeat ?? usual;
  const most = mostTimes(proposal, place.frost);
  const set = (part: Partial<typeof usual>) =>
    onChange({ repeat: { everyDays, times: Math.min(times, most), ...part } });
  return (
    <FormPart title="Again later">
      <SwitchRow
        label="Repeat sowings"
        detail={`Sow the same again every ${everyDays} days, for a steady supply.`}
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
            label="Days between them"
            value={everyDays}
            min={LEAST_DAYS}
            max={90}
            onChange={(n) => onChange({ repeat: { times, everyDays: n } })}
          />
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
