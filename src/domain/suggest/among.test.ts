import { describe, expect, it } from 'vitest';
import {
  at,
  bedsOf,
  drafted,
  inputFor,
  list,
  placements,
  planned,
  plot,
  SEASON,
  starterPlot,
  TODAY,
} from '../../test/drafting';
import { testBed } from '../../test/growing';
import type { GrowItem, Planting, SeedPacket } from '../types';
import { type DraftInput, drafting, plantingsOf, reopened, seedFor, spareIn, withPlaces } from '.';

const oneBed = plot({ beds: [testBed('Bed 1')] });
const find = (input: DraftInput, id: string) =>
  placements(drafted(input)).find(({ item }) => item.id === id);

describe('a quick crop', () => {
  it('goes in round the courgettes, and is out before they need the room', () => {
    // The bed is theirs from May, and other crops have it until then.
    const items = list('courgette', ['radish', { start: undefined }]);
    const plantings = [
      planned('potato-first-early', 'Bed 1', '2027-02-20', {
        actual: { sowDirect: '2027-02-20', clear: '2027-05-20' },
      }),
    ];
    const input = inputFor(items, { ...oneBed, plantings }, { today: '2027-05-21' });
    const radish = find(input, 'radish');
    const courgette = find(input, 'courgette');
    expect(radish?.among).toMatchObject({ itemId: 'courgette', crop: { id: 'courgette' } });
    expect(radish?.place).toMatchObject({ from: courgette?.place.from, to: courgette?.place.to });
    expect(radish?.from.localeCompare(courgette?.from ?? '')).toBeGreaterThanOrEqual(0);
    expect(radish?.pros[0]).toMatchObject({ kind: 'sharing', fact: 'in-time' });
    expect(radish?.sowings[0]?.fit).toMatchObject({ count: 40, tight: false });
  });

  it('never costs a main crop its place, or makes it wait', () => {
    const main = list('potato-maincrop', 'parsnip', 'leek', 'carrot', 'onion');
    const some = list('radish', 'rocket', 'spinach', 'winter-radish', 'lettuce-loose-leaf');
    const when = (input: DraftInput) =>
      placements(drafted(input))
        .filter(({ item }) => main.some(({ id }) => id === item.id))
        .map(({ item, from, until }) => [item.id, from, until])
        .sort();
    const alone = when(inputFor(main, plot()));
    expect(when(inputFor([...some, ...main], plot()))).toEqual(alone);
  });

  it('is planned to be out by the day that the reason says', () => {
    for (const id of ['radish', 'rocket', 'spinach', 'lettuce-loose-leaf']) {
      for (const host of ['courgette', 'parsnip', 'leek', 'brussels-sprouts']) {
        const found = find(inputFor(list(host, id), oneBed), id);
        const inTime = found?.pros.find((r) => r.kind === 'sharing' && r.fact === 'in-time');
        if (!found?.among || inTime?.kind !== 'sharing') continue;
        const until = found.harvest?.to ?? found.until;
        expect([id, host, until <= (inTime.date ?? '')]).toEqual([id, host, true]);
      }
    }
  });

  it('is no more of it than on ground of its own', () => {
    const own = find(inputFor(list('rocket'), oneBed), 'rocket');
    const actual = { sowIndoors: '2027-04-01', plantOut: '2027-06-20' };
    const plantings = [planned('leek', 'Bed 1', '2027-04-01', { actual })];
    const later = { ...oneBed, plantings };
    const among = find(inputFor(list('rocket'), later, { today: '2027-06-26' }), 'rocket');
    expect(among?.among).toBeTruthy();
    const count = (one: typeof own) => one?.sowings[0]?.fit.count ?? 0;
    expect(count(among)).toBeLessThanOrEqual(count(own) * 1.5);
  });

  it('makes way for a main crop that comes onto the list later', () => {
    const quick = list('radish', 'rocket', 'spinach', 'kohlrabi', 'turnip', 'pak-choi');
    const places = drafting(inputFor(quick, oneBed)).propose();
    const potatoes = list(['potato-maincrop', { plants: 60 }]);
    const all = inputFor([...withPlaces(quick, places), ...potatoes], oneBed);
    const only = new Set(['potato-maincrop']);
    const found = drafting(all).propose({ only, overFillers: true });
    expect(found.get('potato-maincrop')).toBeTruthy();
  });

  it('keeps ground of its own when it is sown again and again', () => {
    const items = list('courgette', ['radish', { succession: true }]);
    expect(find(inputFor(items, oneBed), 'radish')?.among ?? null).toBeNull();
  });

  it('grows among what is planned already', () => {
    const plantings = [planned('parsnip', 'Bed 1', '2027-03-15')];
    const spinach = find(inputFor(list('spinach'), { ...oneBed, plantings }), 'spinach');
    expect(spinach?.among).toMatchObject({ plantingId: 'parsnip in Bed 1' });
  });

  it('finds another place when what it grows among moves away', () => {
    const items = list(['parsnip', at('Bed 1', 0, 12)], ['spinach', at('Bed 1', 0, 12)]);
    const draft = drafting(inputFor(items, plot()));
    expect(placements(draft.draft).find(({ item }) => item.id === 'spinach')?.among).toBeTruthy();
    const [move] = draft.movesFor('parsnip');
    expect(move?.place?.bedId).toBe('Bed 2');
    const places = new Map([...(move?.moved ?? []), ['parsnip', move?.place ?? null]]);
    const after = drafting(inputFor(withPlaces(items, places), plot())).draft;
    expect(after.unplaced).toEqual([]);
    expect(placements(after).flatMap(({ cons }) => cons)).toEqual([]);
  });
});

describe('the ground that a draft leaves', () => {
  const spare = (items: GrowItem[]) => {
    const input = inputFor(items, plot());
    const all = { ...input, crops: [...library], packets: [] };
    return { draft: drafted(input), found: spareIn(all, drafted(input), SEASON) };
  };
  const library = ['kale', 'chard', 'radish', 'beetroot', 'parsnip', 'onion', 'calabrese'].map(
    (id) => plot().crop(id),
  ) as NonNullable<ReturnType<ReturnType<typeof plot>['crop']>>[];

  it('comes with crops that are not on the list', () => {
    const { draft, found } = spare(list('onion'));
    expect(found.length).toBeGreaterThan(0);
    for (const { fillers, share } of found) {
      expect(share).toBeGreaterThanOrEqual(0.25);
      expect(fillers.length).toBeGreaterThan(0);
      for (const { cropId, season } of fillers) {
        expect(cropId).not.toBe('onion');
        expect(season).toBe(SEASON);
      }
    }
    // What the draft has is in the way, as if it were planned.
    for (const { bed, from, ground } of found) {
      for (const one of placements(draft)) {
        if (one.bed.id !== bed.id || one.from > from || one.until <= from) continue;
        expect(ground.w * ground.h).toBeLessThan(300 * 120);
      }
    }
  });

  it('is only what the drafted crops leave, until the day that they go in', () => {
    const { draft, found } = spare(
      list(['potato-maincrop', { plants: 60 }], ['winter-squash', { plants: 9 }]),
    );
    const squash = placements(draft).find(({ item }) => item.id === 'winter-squash');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ bed: { id: squash?.bed.id }, until: squash?.from });
    expect(found[0]?.fillers.map(({ cropId }) => cropId)).toEqual(['radish']);
  });
});

describe('seed that is in the box', () => {
  const packet = {
    ...{ createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1, plotId: 'plot' },
    ...{ id: 'packet', cropId: 'leek', varietyId: 'musselburgh', unit: 'seeds', packedYear: 2026 },
  } as unknown as SeedPacket;

  it('settles the variety, and goes with the plan', () => {
    const input = inputFor(list('leek'), oneBed, { packets: [packet] });
    const leeks = find(input, 'leek');
    expect(leeks?.variety?.id).toBe('musselburgh');
    expect(leeks && plantingsOf(leeks)[0]).toMatchObject({
      varietyId: 'musselburgh',
      seedPacketId: 'packet',
    });
  });

  it('does not stop a crop that can still be planted from a shop', () => {
    const tomato = { ...packet, cropId: 'tomato', varietyId: undefined } as unknown as SeedPacket;
    const late = { packets: [tomato], today: '2027-05-25' };
    expect(find(inputFor(list('tomato'), oneBed, late), 'tomato')).toBeDefined();
  });

  it('is told from what there is to get', () => {
    const draft = drafted(inputFor(list('leek', 'carrot'), plot(), { packets: [packet] }));
    const { frost, today, records } = inputFor([], plot());
    const { fromBox, toGet } = seedFor(draft, SEASON, {
      ...{ packets: [packet], plantings: [], taskStates: [], beds: records.beds },
      ...{ crops: records.crop, frost, today },
    });
    expect(fromBox.map(({ id }) => id)).toEqual(['leek']);
    expect(toGet.map(({ crop, why }) => [crop.id, why])).toEqual([['carrot', 'missing']]);
  });

  it('is left alone when the list names another variety', () => {
    const items = list(['leek', { varietyName: 'My own' }]);
    const leeks = find(inputFor(items, oneBed, { packets: [packet] }), 'leek');
    const [row] = leeks ? plantingsOf(leeks) : [];
    expect(row).toMatchObject({ varietyName: 'My own' });
    expect(row?.seedPacketId).toBeUndefined();
  });
});

describe('a plan that is taken back into the draft', () => {
  const items = list('courgette', 'leek', 'beetroot');
  const draft = drafted(inputFor(items, starterPlot()));
  const rows = placements(draft).flatMap((one) =>
    plantingsOf(one).map((row, i) => ({
      ...{ ...row, id: `${one.item.id}:${i}`, seed: 1 },
      ...{ createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 },
    })),
  );
  const records = { ...starterPlot(), plantings: [...starterPlot().plantings, ...rows] };

  it('has the places that it had', () => {
    const { plans: found } = reopened(inputFor(items, records));
    expect(found.map(({ item }) => item.id)).toEqual(['courgette', 'leek', 'beetroot']);
    const places = new Map(found.map(({ item, place }) => [item.id, place ?? null]));
    const again = drafting(inputFor(withPlaces(items, places), starterPlot())).draft;
    expect(bedsOf(again)).toEqual(bedsOf(draft));
  });

  it('leaves out what has been started', () => {
    const begun = rows.map((row) =>
      row.cropId === 'leek' ? { ...row, actual: { sowIndoors: TODAY } } : row,
    );
    const { plans: found } = reopened(inputFor(items, { ...records, plantings: begun }));
    expect(found.map(({ item }) => item.id)).toEqual(['courgette', 'beetroot']);
  });

  const planOf = (id: string, more: Partial<Planting> = {}) => ({
    ...planned(id, 'Bed 1', '2027-04-15'),
    growItemId: id,
    ...more,
  });
  const openedFrom = (plantings: Planting[], today = TODAY) => {
    const listed = list(...plantings.map(({ cropId }) => cropId));
    return reopened(inputFor(listed, plot({ plantings }), { today }));
  };
  const idsOf = ({ plans }: ReturnType<typeof reopened>) => plans.map(({ item }) => item.id);

  it('leaves in the plan what is too late to start again', () => {
    const found = openedFrom([planOf('carrot'), planOf('leek')], '2027-08-20');
    expect(idsOf(found)).toEqual([]);
    expect(found.stays.map(({ id }) => id)).toEqual(['carrot', 'leek']);
  });

  it('leaves a main crop with what was sown among it, or with what stays among it', () => {
    const leek = planOf('leek');
    const among = { hostId: leek.id };
    const sown = planOf('radish', { ...among, actual: { sowDirect: '2027-04-15' } });
    expect(openedFrom([leek, sown], '2027-04-20').stays.map(({ id }) => id)).toEqual(['leek']);
    const noted = planOf('radish', { ...among, notes: 'For the show' });
    expect(idsOf(openedFrom([leek, noted, planOf('carrot')]))).toEqual(['carrot']);
    expect(idsOf(openedFrom([leek, planOf('radish', among)]))).toEqual(['leek', 'radish']);
  });

  it('keeps the variety and the number that the plan was given', () => {
    const { plans } = openedFrom([planOf('leek', { varietyId: 'musselburgh', plantCount: 12 })]);
    expect(plans[0]?.asked).toMatchObject({ varietyId: 'musselburgh', plants: 12 });
  });
});
