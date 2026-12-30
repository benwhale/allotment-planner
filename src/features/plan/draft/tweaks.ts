/** What can be done with a draft. Each is on the screen at once, and has an Undo. */
import { saved } from '@/app/shell';
import { db } from '@/db';
import { amountWords } from '@/domain/grow-list/words';
import { capital, listOf, small } from '@/domain/reasons';
import { cropCount, cropNoun } from '@/domain/schedule';
import {
  type Amount,
  alreadyIn,
  type BedSuggestion,
  type DraftInput,
  type Drafting,
  drafting,
  type HelperIdea,
  helperIdeas,
  type ItemId,
  isFiller,
  type Move,
  type Placement,
  type Places,
  type ProposeOptions,
  reopened,
} from '@/domain/suggest';
import type { Crop, GrowItem } from '@/domain/types';
import { plural } from '@/ui/format';
import { showToast } from '@/ui/Toast';
import { listedAs, type Offer } from '../choose/offers';
import {
  type Changes,
  changeItems,
  changesFor,
  listCrops,
  plantDraft,
  plantHelper,
  reopenPlans,
  unlistCrops,
} from './writes';

/** A crop of the draft, or one that it has no place for. */
type Wish = Pick<Placement, 'item' | 'crop'>;

type Asked = Partial<Pick<GrowItem, 'amount' | 'plants' | 'succession' | 'mustHave'>>;

export const AMOUNT_NAMES: Record<Amount, string> = {
  little: 'A little',
  some: 'Some',
  lots: 'A lot',
};

export type Tweaks = ReturnType<typeof tweaksOf>;

const failed = () =>
  showToast({ title: 'That could not be saved', detail: 'Nothing was changed. Try again.' });

let turn: Promise<unknown> = Promise.resolve();
/** One after the other, so that each starts from what the one before it has saved. */
function inTurn<T>(work: () => Promise<T>): Promise<T | false> {
  const done = turn.then(work).catch((): false => {
    failed();
    return false;
  });
  turn = done;
  return done;
}

/** Those of the page, as they are stored now, and in the same order. */
async function storedNow(items: readonly GrowItem[]): Promise<GrowItem[]> {
  const rows = (await db.growItems.toArray()).filter(({ deletedAt }) => deletedAt === null);
  const turns = new Map(items.map(({ id }, i) => [id, i]));
  const turnOf = ({ id }: GrowItem) => turns.get(id) ?? items.length;
  return rows.sort((a, b) => turnOf(a) - turnOf(b));
}

const isSameBed = (one: Move) => (other: Move) => one.bed.id === other.bed.id;

type Page = Drafting & { input: DraftInput };

export function tweaksOf(page: Page) {
  const { records, season } = page.input;

  /** The draft of what is stored. The page can be a moment behind it. */
  async function latest(): Promise<Page> {
    const { input, groundwork } = page;
    const items = await storedNow(input.items);
    const isSame =
      items.length === input.items.length &&
      items.every(({ id, rev }, i) => id === input.items[i]?.id && rev === input.items[i]?.rev);
    if (isSame) return page;
    const next = { ...input, items };
    return Object.assign(drafting(next, groundwork), { input: next });
  }
  const act = <T>(work: (now: Page) => Promise<T>) => inTurn(async () => work(await latest()));

  const save = (title: string, changes: Changes, options?: { detail?: string | undefined }) =>
    saved(title, changeItems(changes, title), options);
  /** The places that there would be with some things about the crops changed. */
  const proposeWith = ({ input, groundwork }: Page, changes: Changes, options?: ProposeOptions) => {
    const items = input.items.map((item): GrowItem => ({ ...item, ...changes.get(item.id) }));
    return drafting({ ...input, items }, groundwork).propose(options);
  };
  /** A crop in its bed. A place on the list can be in a bed that is gone, or has another use by now. */
  const placedIn = ({ draft }: Page, id: ItemId) =>
    draft.beds.flatMap(({ placements }) => placements).find(({ item }) => item.id === id);
  const the = (crop: Crop) => `the ${cropNoun(crop)}`;
  /** Its place with these changes, in the bed that it is kept in if it is. The others stay. */
  const sizedAs = (now: Page, changes: Changes, id: ItemId) => {
    const place = placedIn(now, id)?.place;
    const within = place?.kept ? { within: place.bedId } : {};
    return proposeWith(now, changes, { only: new Set([id]), ...within }).get(id);
  };
  /** Those that have a place now, and none among these. */
  const lostIn = (now: Page, places: Places) =>
    [...places].flatMap(([id, place]) => {
      const there = place === null && placedIn(now, id);
      return there ? there : [];
    });
  const lostWords = (now: Page, places: Places): string | undefined => {
    const lost = lostIn(now, places).map((one) => the(one.crop));
    return lost.length > 0 ? `No place now for ${listOf(lost, 'or')}.` : undefined;
  };
  const bedNamed = (id: string) => records.beds.find((bed) => bed.id === id)?.name ?? 'its bed';

  return {
    /** Places for all that nobody has locked, worked out from the start. */
    draftAll: () => act(({ propose }) => save('Drafted again', changesFor(propose()))),

    /** Others for the same crops, wherever that does about as well. */
    tryAnother: () =>
      act(({ propose }) => save('Another draft', changesFor(propose({ isAnother: true })))),

    /** Places for some crops, with all the others where they are. */
    findPlaces: (ids: readonly ItemId[]) =>
      act(async (now) => {
        const places = now.propose({ only: new Set(ids), overFillers: true });
        const found = ids.filter((id) => places.get(id)).length;
        if (found > 0) {
          const title = `${plural(found, 'crop')} added to the draft`;
          return save(title, changesFor(places), { detail: lostWords(now, places) });
        }
        showToast({ title: 'No bed has room for that now' });
        return false;
      }),

    /** It stays there from then on, and what is in its way goes where the choice said. */
    move: ({ item, crop }: Wish, choice: Move) =>
      act(async (now) => {
        const found = now === page ? choice : now.movesFor(item.id).find(isSameBed(choice));
        if (!found?.place) {
          showToast({ title: `No room for it in ${choice.bed.name} now` });
          return false;
        }
        const { place, moved } = found;
        const places = new Map(moved).set(item.id, { ...place, kept: true });
        return save(`${capital(the(crop))} moved to ${bedNamed(place.bedId)}`, changesFor(places));
      }),

    lock: ({ item, crop }: Wish, isLocked: boolean) =>
      act(async (now) => {
        const there = placedIn(now, item.id);
        if (!there) return false;
        const { kept: _, ...free } = there.place;
        const place = isLocked ? { ...free, kept: true } : free;
        const title = isLocked
          ? `${capital(the(crop))} kept in ${there.bed.name}`
          : `${capital(the(crop))} can move again`;
        return save(title, new Map([[item.id, { place }]]));
      }),

    /** A place of the new size, in its bed if there is room. The others stay. */
    resize: ({ item, crop }: Wish, asked: Pick<GrowItem, 'amount' | 'plants'>) =>
      act(async (now) => {
        const changes: Changes = new Map([[item.id, asked]]);
        const there = placedIn(now, item.id);
        const next = sizedAs(now, changes, item.id);
        const isLocked = there?.place.kept === true;
        if (there && (!next || (isLocked && next.bedId !== there.bed.id))) {
          const where = isLocked ? ` in ${there.bed.name}` : '';
          showToast({ title: `No room for that much${where}`, detail: 'Nothing was changed.' });
          return false;
        }
        const words = amountWords(crop, { ...item, ...asked }, records.plot.household);
        const title = `${crop.name}: ${small(words.replace(/[,.].*$/, ''))}`;
        const place = next && isLocked ? { ...next, kept: true } : next;
        return save(title, changesFor(new Map([[item.id, place ?? null]]), changes));
      }),

    /** One that has no place gets one before the others, which can cost another crop its own. */
    setMustHave: ({ item, crop }: Wish, mustHave: boolean) =>
      act(async (now) => {
        const changes: Changes = new Map([[item.id, { mustHave: mustHave || undefined }]]);
        const title = `${crop.name}: ${mustHave ? 'a must' : 'no longer a must'}`;
        if (!mustHave) {
          const bed = alreadyIn(now.input)({ ...item, mustHave: undefined });
          const detail = bed && `${bed.name} has it already, so it is out of the draft.`;
          return save(title, changes, { detail });
        }
        if (placedIn(now, item.id)) return save(title, changes);
        const places = proposeWith(now, changes);
        return save(title, changesFor(places, changes), { detail: lostWords(now, places) });
      }),

    /** Out of the draft for this season. It stays on the list. */
    leaveOut: ({ item, crop }: Wish) =>
      act(() => {
        const fields = { leftOut: season, place: undefined };
        const title = `${capital(the(crop))} left out for ${season}`;
        return save(title, new Map([[item.id, fields]]));
      }),

    putBack: ({ item, crop }: Wish) =>
      act((now) => {
        const changes: Changes = new Map([[item.id, { leftOut: undefined }]]);
        const places = proposeWith(now, changes, { only: new Set([item.id]), overFillers: true });
        const title = `${capital(the(crop))} back in the draft`;
        return save(title, changesFor(places, changes), { detail: lostWords(now, places) });
      }),

    /** A second lot of what is in a bed already. That makes it a must, or it would not be drafted. */
    draftMore: ({ item, crop }: Wish) =>
      act((now) => {
        // Where it was before the others were planted counts no more, even if it was kept there.
        const changes: Changes = new Map([[item.id, { mustHave: true, place: undefined }]]);
        const places = proposeWith(now, changes, { only: new Set([item.id]), overFillers: true });
        const title = places.get(item.id)
          ? `More ${cropNoun(crop)} in the draft`
          : `No room for more ${cropNoun(crop)}`;
        const detail = ['It is a must-have now.', lostWords(now, places)].filter(Boolean).join(' ');
        return save(title, changesFor(places, changes), { detail });
      }),

    /** Plans that nobody has started, back in the draft at the places that they have. */
    reopen: () =>
      act(async ({ input }) => {
        // Another phone may have sown something since the page was opened.
        const rows = await db.plantings.toArray();
        const plantings = rows.filter(({ deletedAt }) => deletedAt === null);
        const { plans, stays } = reopened({ ...input, records: { ...records, plantings } });
        if (plans.length === 0) {
          showToast({ title: 'There is nothing to rearrange now' });
          return false;
        }
        const title = `${plural(plans.length, 'crop')} back in the draft`;
        const detail =
          stays.length > 0 ? `Still in your plan: ${listOf(stays.map(the), 'and')}.` : undefined;
        return saved(title, reopenPlans(plans, title), { detail });
      }),

    /** One that is not on the list, for ground that the draft leaves in a bed. */
    addTo: ({
      crop,
      bedId,
      window,
      methodId,
    }: Pick<BedSuggestion, 'crop' | 'bedId' | 'window' | 'methodId'>) =>
      act(async ({ input, groundwork }) => {
        const plotId = input.records.beds.find(({ id }) => id === bedId)?.plotId;
        if (!plotId) return false;
        const base = { plotId, cropId: crop.id, seasonYear: season, start: window, methodId };
        const saves = { id: 'new', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0 };
        for (const size of [{}, { amount: 'little' }] as const) {
          const item: GrowItem = { ...base, ...size, ...saves };
          const next = drafting({ ...input, items: [...input.items, item] }, groundwork);
          const place = next.propose({ only: new Set([item.id]), within: bedId }).get(item.id);
          if (!place) continue;
          const title = `${capital(the(crop))} added to ${bedNamed(bedId)}`;
          return saved(title, listCrops([{ ...base, ...size, place }], title));
        }
        showToast({ title: `No room for ${the(crop)} in ${bedNamed(bedId)} now` });
        return false;
      }),

    /** A few flowers for the sake of a crop: into the draft with that one, or into the plan. */
    addHelper: ({ key }: Pick<HelperIdea, 'key'>) =>
      act(async (now) => {
        const { input, draft, groundwork } = now;
        const idea = helperIdeas(input, draft).find((one) => one.key === key);
        const gone = () => {
          showToast({ title: 'There is no room for them now' });
          return false;
        };
        if (!idea) return gone();
        const { crop, bed, plants, place, planting, instead } = idea;
        const title = `${cropCount(crop, plants)} added to ${bed.name}`;
        if (planting) return saved(title, plantHelper(planting, title));
        const base = { plotId: bed.plotId, cropId: crop.id, seasonYear: season, plants, place };
        const saves = { id: 'new', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0 };
        // As a must it is drafted even where another bed has some already.
        for (const must of [{}, { mustHave: true }]) {
          const added = { ...base, ...must, ...saves };
          // What is there by tradition only finds another place.
          const others = input.items.map((item) =>
            instead.includes(item.id) ? { ...item, place: undefined } : item,
          );
          const places: Places =
            instead.length > 0
              ? drafting({ ...input, items: [...others, added] }, groundwork).propose({
                  only: new Set(instead),
                })
              : new Map<ItemId, null>();
          const items = [
            ...others.map((item) => ({ ...item, ...changesFor(places).get(item.id) })),
            added,
          ];
          const next = Object.assign(drafting({ ...input, items }, groundwork), { input });
          if (placedIn(next, saves.id)?.among) {
            const save = listCrops([{ ...base, ...must }], title, changesFor(places));
            return saved(title, save, { detail: lostWords(now, places) });
          }
        }
        return gone();
      }),

    /** Turns them into plans, with their dates and jobs, where they are by now. */
    use: (placements: readonly Placement[], title: string) =>
      act((now) => {
        const there = placements.flatMap(({ item }) => placedIn(now, item.id) ?? []);
        // What is to grow among another crop needs that one there.
        const hosts = there.flatMap(({ among }) =>
          among?.itemId && !there.some(({ item }) => item.id === among.itemId)
            ? (placedIn(now, among.itemId) ?? [])
            : [],
        );
        return saved(title, plantDraft([...new Set([...hosts, ...there])], title));
      }),

    /**
     * Changes how much of a crop is asked for, or how much it matters. More than there is room for
     * can be asked for, so a crop that does not fit any more has no place until there is one again.
     * What its owner keeps in a bed never goes anywhere else. The others stay where they are.
     */
    ask: ({ item, crop }: Wish, fields: Asked) =>
      act(async (now) => {
        const changes: Changes = new Map([[item.id, fields]]);
        const there = placedIn(now, item.id);
        const title = `${capital(the(crop))} changed`;
        const isSize = 'amount' in fields || 'plants' in fields || 'succession' in fields;
        if (!there || !isSize) return changeItems(changes, title).then(() => true);
        const next = sizedAs(now, changes, item.id);
        if (there.place.kept && !next) {
          const detail = `You keep ${the(crop)} there, so nothing was changed.`;
          showToast({ title: `No room for that much in ${there.bed.name}`, detail });
          return false;
        }
        const all = changesFor(new Map([[item.id, next ?? null]]), changes);
        if (next) return changeItems(all, title).then(() => true);
        return save(title, all, { detail: 'No bed in the draft has room for that much.' });
      }),

    /**
     * Finds places for what came onto the list after the others got theirs. A must-have that is left
     * without one gets it before the others, if that helps, which can cost another crop its own.
     */
    placeNew: () =>
      act(async (now) => {
        const { unplaced } = now.draft;
        // A main crop that found no room can have it from the quick ones.
        const fresh = unplaced
          .filter((one) => one.why === 'untried' || (one.why === 'room' && !isFiller(one)))
          .map(({ item }) => item.id);
        const beside: Places =
          fresh.length > 0
            ? now.propose({ only: new Set(fresh), overFillers: true })
            : new Map<ItemId, null>();
        const musts = unplaced.filter(({ item }) => item.mustHave && !beside.get(item.id));
        if (musts.length > 0) {
          const places = now.propose();
          const lost = lostIn(now, places);
          // One must-have does not make way for another.
          const isBetter =
            musts.some(({ item }) => places.get(item.id)) &&
            !lost.some(({ item }) => item.mustHave);
          if (isBetter) {
            const title = 'Must-haves put before the others';
            return save(title, changesFor(places), { detail: lostWords(now, places) });
          }
        }
        const found = fresh.filter((id) => beside.get(id)).length;
        const title = `${plural(found, 'crop')} added to the draft`;
        return found > 0 && save(title, changesFor(beside), { detail: lostWords(now, beside) });
      }),

    /** Puts crops on the list, but for those that are on it by now. Says so where it is several. */
    list: (offers: readonly Offer[], plotId: string) =>
      act(async ({ input }) => {
        const isListed = (offer: Offer) => listedAs(offer, input).length > 0;
        const items = offers
          .filter((offer) => !isListed(offer))
          .map(({ crop, varietyId, varietyName }) => ({
            plotId,
            cropId: crop.id,
            seasonYear: season,
            ...(varietyId && { varietyId }),
            ...(varietyName && { varietyName }),
          }));
        if (items.length === 0) return false;
        const title = `${plural(items.length, 'crop')} on your list for ${season}`;
        const save = listCrops(items, title);
        return items.length > 1 ? saved(title, save) : save.then(() => true);
      }),

    unlist: (crop: Crop, items: readonly GrowItem[]) => {
      const { length } = items;
      const title =
        length > 1
          ? `All ${length} entries of ${cropNoun(crop)} off your list`
          : `${capital(the(crop))} off your list`;
      const ids = items.map(({ id }) => id);
      return inTurn(() => saved(title, unlistCrops(ids, title)));
    },

    /** For a list that was never drafted. The draft on the screen says it all, if there is one. */
    begin: () =>
      act(async ({ propose }) => {
        const places = propose();
        await changeItems(changesFor(places), 'Draft my plan');
        return [...places.values()].some(Boolean);
      }),
  };
}
