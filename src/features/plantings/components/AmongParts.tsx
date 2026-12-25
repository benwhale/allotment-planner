/** Crops on the same ground: what could go in among one, and what goes along with a plan. */
import { cropNoun, titleOf } from '@/domain/schedule';
import { noteFor } from '@/domain/sharing';
import type { Crop, ISODate } from '@/domain/types';
import { List, ListRow } from '@/ui/Card';
import { SwitchRow } from '@/ui/Fields';
import { adviceFor } from '../model/advice';
import { nameOf } from '../model/grown';
import type { Follower, GuestOption } from '../model/guests';
import type { Among } from '../model/mix';
import { adviceAlong, type Site } from '../model/plan';
import type { Proposal } from '../model/propose';
import {
  alongWords,
  amongWords,
  capital,
  cropsWords,
  guestWords,
  stayWords,
  tooLateWords,
  whyWords,
} from '../model/words';
import { AdviceList, AdviceStamp } from './AdviceList';
import { FormPart } from './FormPart';
import type { Sharing } from './use-sharing';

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
  sharing: { among, partners, picked, setPicked, options, followers, staying },
  proposal: { crop },
  ...site
}: Site & { sharing: Sharing; proposal: Proposal }) {
  if (followers.length > 0 || staying.length > 0) {
    return (
      <FormPart title="On the same ground">
        {followers.length > 0 && (
          <>
            <p>What is planned among the {cropNoun(crop)} goes along.</p>
            <List label="What goes along">
              {followers.map((follower) => (
                <FollowerRow key={follower.grown.row.id} follower={follower} site={site} />
              ))}
            </List>
          </>
        )}
        {staying.length > 0 && <p>{stayWords(staying.map((g) => g.crop))}</p>}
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
  const cropsOf = (some: readonly GuestOption[]) => some.map(({ crop }) => crop);
  const late = cropsOf(options.filter(({ isTooLate }) => isTooLate));
  const open = options.filter(({ isTooLate }) => !isTooLate);
  const ids = cropsOf(open).map(({ id }) => id);
  const note = isAlone && noteFor(host.id, ids);
  return (
    <>
      {note && <p>{note}</p>}
      {open.length > 0 && (
        <List label={`What does well among the ${cropNoun(host)}`}>
          {open.map((option) => (
            <GuestRow
              key={option.crop.id}
              option={option}
              onPick={(isPicked) => onPick(option.crop.id, isPicked)}
              {...site}
            />
          ))}
        </List>
      )}
      {late.length > 0 && <p>{tooLateWords(late)}</p>}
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

/** One that goes where a plan goes, with its dates there and what to look out for. */
function FollowerRow({ follower, site }: { follower: Follower; site: Site }) {
  return (
    <ListRow
      title={nameOf(follower.grown)}
      detail={
        <>
          {alongWords(follower, site.place.today)}
          {adviceAlong(follower, site).map((advice) => (
            <span key={advice.id} className="block pt-2">
              <AdviceStamp advice={advice} />
            </span>
          ))}
        </>
      }
    />
  );
}
