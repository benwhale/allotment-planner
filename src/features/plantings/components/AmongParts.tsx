/** Crops on the same ground: with whom a crop shares it, and what grows among it from then on. */
import { cropNoun, titleOf } from '@/domain/schedule';
import { noteFor } from '@/domain/sharing';
import type { Crop, ISODate } from '@/domain/types';
import { List, ListRow } from '@/ui/Card';
import { SwitchRow } from '@/ui/Fields';
import { adviceFor, upsetAdvice } from '../model/advice';
import { nameOf } from '../model/grown';
import type { Follower, GuestOption } from '../model/guests';
import type { Sharers } from '../model/mix';
import { adviceAlong, type Site } from '../model/plan';
import type { Proposal } from '../model/propose';
import {
  alongWords,
  capital,
  cropsWords,
  guestWords,
  offerWords,
  sharedWords,
  sharersWords,
  stayWords,
  tooLateWords,
} from '../model/words';
import { AdviceList, AdviceStamp } from './AdviceList';
import { FormPart } from './FormPart';
import type { Sharing } from './use-sharing';

/**
 * Whether a crop shares the ground of others that are there at that time, with what it comes to
 * then. That settles its dates and its number, so the form asks for it before those.
 */
export function SharingSwitch({
  sharing: { sharers, offer, doubts },
  proposal,
  today,
  onShare,
}: {
  sharing: Sharing;
  proposal: Proposal;
  today: ISODate;
  /** With whom it is to share its ground from now on. */
  onShare: (sharers: Sharers) => void;
}) {
  const words = sharersWords(sharers);
  if (!words) return null;
  return (
    <SwitchRow
      label={capital(words)}
      detail={offer ? offerWords(offer, today, doubts) : sharedWords(proposal)}
      checked={!offer}
      disabled={offer?.sowings[0]?.fit.tight}
      onChange={(isOn) => onShare(isOn ? sharers : {})}
    />
  );
}

/**
 * What grows among a crop: what is there already, what goes along with a plan, and what could be
 * planned with it in one go. Nothing at all for one that goes in among others itself.
 */
export function AmongPart({
  sharing,
  proposal: { crop },
  bed,
}: Pick<Site, 'bed'> & { sharing: Sharing; proposal: Proposal }) {
  const { sharers, offer, partners, picked, setPicked, options } = sharing;
  const { along, takenIn, staying, place, records } = sharing;
  const site = { bed, place, records };
  // What it could go in among is settled first.
  const canPick = partners.length > 0 && !(offer && sharers.among);
  if (along.length + takenIn.length + staying.length === 0 && !canPick) return null;
  const noun = cropNoun(crop);
  const pick = (cropId: Crop['id'], isPicked: boolean) => {
    const others = (picked ?? []).filter((id) => id !== cropId);
    setPicked(isPicked ? [...others, cropId] : others);
  };
  return (
    <FormPart title="On the same ground">
      {along.length > 0 && (
        <FollowerRows
          intro={`What is planned among the ${noun} goes along.`}
          label="What goes along"
          followers={along}
          site={site}
        />
      )}
      {takenIn.length > 0 && (
        <FollowerRows
          intro={`In the bed already, and among the ${noun} from then on.`}
          label="What is there already"
          followers={takenIn}
          site={site}
        />
      )}
      {staying.length > 0 && <p>{stayWords(staying.map((g) => g.crop))}</p>}
      {canPick && (
        <SwitchRow
          label={`Grow ${takenIn.length > 0 ? 'more' : 'something'} among the ${noun}`}
          detail={`${capital(cropsWords(partners))} do well there.`}
          checked={picked !== null}
          onChange={(isOn) => setPicked(isOn ? [] : null)}
        />
      )}
      {canPick && picked && (
        <GuestRows
          host={crop}
          isAlone={takenIn.length === 0}
          options={options}
          onPick={pick}
          {...site}
        />
      )}
    </FormPart>
  );
}

function FollowerRows({
  intro,
  label,
  followers,
  site,
}: {
  intro: string;
  label: string;
  followers: readonly Follower[];
  site: Site;
}) {
  return (
    <div>
      <p>{intro}</p>
      <List label={label}>
        {followers.map((follower) => (
          <FollowerRow key={follower.grown.row.id} follower={follower} site={site} />
        ))}
      </List>
    </div>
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
  const advice = isPicked
    ? [...adviceFor(proposal, bed, place, records), ...upsetAdvice(proposal)]
    : [];
  const warnings = advice.filter(({ level }) => level !== 'tip');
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

/** One that grows among the crop, with its dates there and what to look out for. */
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
