/** What holds a crop up: a choice on its form, and what it is on its own page. */
import { type ReactNode, type Ref, useState } from 'react';
import { saved } from '@/app/shell';
import { withVariety } from '@/domain/schedule';
import { companyFor, fitOf } from '@/domain/sharing';
import {
  canHaveSupport,
  supportName,
  supportNeeds,
  supportOf,
  supportsFor,
} from '@/domain/spacing';
import type { Bed, Crop, Support } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { SelectField } from '@/ui/Fields';
import { type Grown, nameOf } from '../model/grown';
import { heldUpBy, type Proposal } from '../model/propose';
import type { Own } from '../model/when';
import { placesWords, uncapital } from '../model/words';
import { setSupport } from '../writes';
import { FormPart } from './FormPart';
import { usePlantingLinks } from './use-planting-links';

/** The kinds that there are, the usual one for the crop first. */
function SupportField({
  crop,
  value,
  hint,
  isAmong = false,
  onPick,
}: {
  /** With what its variety changes: a bush tomato stands by itself. */
  crop: Crop;
  value: Support;
  hint: ReactNode;
  /** In the rows of another crop there is no room for a ring of canes. */
  isAmong?: boolean;
  /** Undefined for the usual one, so that it goes along with the variety. */
  onPick: (support: Support | undefined) => void;
}) {
  const [usual, ...others] = supportsFor(crop) as [Support, ...Support[]];
  const options = [
    { value: usual, label: `${supportName(usual)} (usual)` },
    ...others
      .filter((kind) => !isAmong || kind !== 'wigwam' || kind === value)
      .map((kind) => ({ value: kind, label: supportName(kind) })),
  ];
  return (
    <SelectField
      label="Held up by"
      hint={hint}
      value={value}
      options={options}
      onChange={(kind) => onPick(kind === usual ? undefined : kind)}
    />
  );
}

/**
 * The question on the form. It comes before the number of plants, because that and the ground that
 * they take follow from it. Not for a crop that stands by itself, or that climbs another one.
 */
export function SupportPart({
  proposal: { crop, variety, wish, support, company, sowings },
  bed,
  onChange,
  ref,
}: {
  proposal: Proposal;
  bed: Pick<Bed, 'shape'>;
  onChange: (part: Own) => void;
  ref?: Ref<HTMLElement>;
}) {
  const itself = withVariety(crop, variety);
  const [first] = sowings;
  if (!first || !canHaveSupport(itself) || company?.way === 'climbs') return null;
  const { amount } = wish;
  const needs = supportNeeds(support, first.fit, itself);
  const asked = 'plants' in amount ? amount.plants : 0;
  const isShort = asked > first.fit.count;
  return (
    <FormPart title="Support" ref={ref}>
      <SupportField
        crop={itself}
        value={support}
        hint={needs && sowings.length > 1 ? `For each sowing: ${uncapital(needs)}` : needs}
        isAmong={company !== undefined}
        onPick={(picked) => onChange(heldUpBy(picked, { wish, company }, bed))}
      />
      {isShort && (
        <p>
          {placesWords(first.fit.count, asked)} plants
          {sowings.length > 1 ? ' of each sowing.' : '.'}
        </p>
      )}
    </FormPart>
  );
}

interface CardProps {
  grown: Grown;
  bed: Bed | null;
  all: readonly Grown[];
}

/** What holds it up now, and what that takes. */
export function SupportCard({ grown, bed, all }: CardProps) {
  const [isOpen, setOpen] = useState(false);
  const { changePlan } = usePlantingLinks();
  const { row, crop, variety, status } = grown;
  const itself = withVariety(crop, variety);
  const isGone = status === 'cleared' || status === 'failed';
  const isClimbing = companyFor(grown, all)?.way === 'climbs';
  if (isGone || isClimbing || !(canHaveSupport(itself) || row.support)) return null;
  const support = supportOf(row, itself, isClimbing);
  const needs = bed ? supportNeeds(support, fitOf(grown, bed, all), itself) : '';
  const isPlan = status === 'planned';
  return (
    <Card title="Support">
      <p>
        {supportName(support)}. {needs}
      </p>
      {(!isPlan || bed) && (
        // The ground of a plan follows from what holds it up, so that is settled on its form.
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => (isPlan ? changePlan(grown, 'support') : setOpen(true))}
        >
          Change the support
        </Button>
      )}
      {isOpen && <SupportDialog grown={grown} bed={bed} all={all} onClose={() => setOpen(false)} />}
    </Card>
  );
}

/** For what has been started, which stays on the ground that it has. */
function SupportDialog({ grown, bed, all, onClose }: CardProps & { onClose: () => void }) {
  const { row, crop, variety } = grown;
  const itself = withVariety(crop, variety);
  const [picked, setPicked] = useState(row.support);
  const support = supportOf({ support: picked }, itself, false);
  const there = { ...grown, planting: { ...grown.planting, support: picked } };
  const fit = bed && fitOf(there, bed, all);
  const isShort = fit && fit.count > fit.capacity;
  const save = async () => {
    const title = `${nameOf(grown)}: ${uncapital(supportName(support))}`;
    if (await saved(title, setSupport(grown, picked, title))) onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={nameOf(grown)}
      actions={<Button onClick={() => void save()}>Save</Button>}
    >
      <div className="flex flex-col gap-3">
        <SupportField
          crop={itself}
          value={support}
          hint={fit && supportNeeds(support, fit, itself)}
          isAmong={companyFor(grown, all) !== undefined}
          onPick={setPicked}
        />
        {isShort && <p>{placesWords(fit.capacity, fit.count)} plants on the ground that it has.</p>}
      </div>
    </Dialog>
  );
}
