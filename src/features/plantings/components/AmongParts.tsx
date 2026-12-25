/** Crops on the same ground: what could go in among one, and what goes along with a plan. */
import { cropNoun, titleOf } from '@/domain/schedule';
import { noteFor } from '@/domain/sharing';
import type { Bed, Crop, ISODate } from '@/domain/types';
import { List, ListRow } from '@/ui/Card';
import { SwitchRow } from '@/ui/Fields';
import { adviceFor, type Records } from '../model/advice';
import { nameOf } from '../model/grown';
import type { Companion, GuestOption } from '../model/guests';
import type { Among } from '../model/mix';
import type { Place, Proposal } from '../model/propose';
import { alongWords, amongWords, capital, cropsWords, guestWords, whyWords } from '../model/words';
import { AdviceList } from './AdviceList';
import { FormPart } from './FormPart';
import type { Sharing } from './use-sharing';

/** What the advice about a crop goes by. */
interface Site {
  bed: Bed;
  place: Place;
  records: Records;
}

/**
 * Whether a crop goes in among another that is there at that time, with what it comes to there. That
 * settles its dates and its number, so the form asks for it before those.
 */
export function AmongSwitch({
  sharing: { among, offer },
  proposal,
  today,
  onShare,
}: {
  sharing: Sharing;
  proposal: Proposal;
  today: ISODate;
  /** With whom it is to share its ground from now on, or nobody. */
  onShare: (among: Among | undefined) => void;
}) {
  if (!among) return null;
  const why = whyWords(proposal) || 'Set out round its plants, on the same ground.';
  return (
    <SwitchRow
      label={capital(amongWords(among))}
      detail={offer ? guestWords(offer, today) : why}
      checked={!offer}
      disabled={offer?.sowings[0]?.fit.tight}
      onChange={(isOn) => onShare(isOn ? among : undefined)}
    />
  );
}

/**
 * What goes in among a crop, or goes along with its plan. Nothing at all for one that has others on
 * its ground itself.
 */
export function AmongPart({
  sharing: { among, partners, picked, setPicked, options, followers },
  proposal: { crop },
  ...site
}: Site & { sharing: Sharing; proposal: Proposal }) {
  if (followers.length > 0) {
    return (
      <FormPart title="On the same ground">
        <p>What is planned among the {cropNoun(crop)} goes along.</p>
        <GoingAlong companions={followers} today={site.place.today} />
      </FormPart>
    );
  }
  if (among || partners.length === 0) return null;
  const pick = (cropId: Crop['id'], isPicked: boolean) => {
    const others = (picked ?? []).filter((id) => id !== cropId);
    setPicked(isPicked ? [...others, cropId] : others);
  };
  return (
    <FormPart title="On the same ground">
      <SwitchRow
        label={`Grow something among the ${cropNoun(crop)}`}
        detail={`${capital(cropsWords(partners))} do well there.`}
        checked={picked !== null}
        onChange={(isOn) => setPicked(isOn ? [] : null)}
      />
      {picked && <GuestRows host={crop} isAlone options={options} onPick={pick} {...site} />}
    </FormPart>
  );
}

/** The crops that do well among one, each with what it comes to there, to be ticked. */
export function GuestRows({
  host,
  isAlone,
  options,
  onPick,
  ...site
}: Site & {
  host: Crop;
  /** Nothing grows among it yet, so there may be something to know before starting. */
  isAlone: boolean;
  options: readonly GuestOption[];
  onPick: (cropId: Crop['id'], isPicked: boolean) => void;
}) {
  const note = isAlone && noteFor(host.id);
  return (
    <>
      {note && <p>{note}</p>}
      <List label={`What does well among the ${cropNoun(host)}`}>
        {options.map((option) => (
          <GuestRow
            key={option.crop.id}
            option={option}
            onPick={(isPicked) => onPick(option.crop.id, isPicked)}
            {...site}
          />
        ))}
      </List>
    </>
  );
}

function GuestRow({
  option,
  bed,
  place,
  records,
  onPick,
}: Site & { option: GuestOption; onPick: (isPicked: boolean) => void }) {
  const { crop, item, isPicked, proposal } = option;
  const warnings = isPicked
    ? adviceFor(proposal, bed, place, records).filter(({ level }) => level !== 'tip')
    : [];
  return (
    <li className="py-1">
      <SwitchRow
        label={titleOf(crop, proposal.variety?.name ?? item?.varietyName)}
        detail={guestWords(proposal, place.today)}
        checked={isPicked}
        // What is ticked already can always be taken off again.
        disabled={!isPicked && proposal.sowings[0]?.fit.tight}
        onChange={onPick}
      />
      {warnings.length > 0 && (
        <div className="pb-2">
          <AdviceList advice={warnings} />
        </div>
      )}
    </li>
  );
}

/** The plans that go where a plan goes, each with its own dates there. */
export function GoingAlong({
  companions,
  today,
}: {
  companions: readonly Companion[];
  today: ISODate;
}) {
  return (
    <List label="What goes along">
      {companions.map((companion) => (
        <ListRow
          key={companion.grown.row.id}
          title={nameOf(companion.grown)}
          detail={alongWords(companion, today)}
        />
      ))}
    </List>
  );
}
