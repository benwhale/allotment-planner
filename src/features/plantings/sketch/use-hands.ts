/** Everything that a hand does in the sketch: pick up, carry, put down, take out. */
import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { contains, toBedLocal, type Vec } from '@/domain/geometry';
import { dayFor, dayOf } from '@/domain/grow-list/season-days';
import type { Bed } from '@/domain/types';
import { hitTest, useMapStore, useTextMeasure } from '@/map';
import type { MapTap, Scene } from '@/map/types';
import { showToast } from '@/ui/Toast';
import { listedWith } from '../model/known';
import { leavingWith, plannedWith, wayOutOf } from '../model/plan';
import type { Subject } from '../model/subject';
import { previewOf, usePreview } from '../preview';
import { removePlantings, replan, type Saved, type Steps, savePlantings, takeOut } from '../writes';
import type { Now } from './data';
import { type Hand, type Held, handFrom, type Landing, landIn } from './hand';
import { SKETCH } from './layer';
import { carriedTo } from './pull';
import { atRest, type Hands, show, take, useSketch } from './store';
import { type MarkedBed, marksOn, tileAt } from './tiles';
import { landedLabel, landedWords, leftWords, type Said } from './words';

/** The sketch has an undo of its own. */
export const steps = { scope: SKETCH } as const satisfies Steps;

/** What is pointed at only matters by this much, so that a finger does not work all the time. */
const NEAR_CM = 25;

const rounded = ({ x, y }: Vec): Vec => ({
  x: Math.round(x / NEAR_CM) * NEAR_CM,
  y: Math.round(y / NEAR_CM) * NEAR_CM,
});

export interface Doing extends Hands {
  /** Puts something in a bed, at the end of it that is nearest to a place on the plot. */
  put(subject: Subject, bed: Bed, at: Vec | null): Promise<void>;
  /** Takes a plan with all of its sowings out of its bed, and puts the crop back on the list. */
  putBack(plantingId: string): Promise<void>;
  /** Runs a write of the sketch, and says so in the title bar when it is done. */
  keep(
    write: Saved,
    said: Said,
    more?: Partial<ReturnType<typeof useSketch.getState>>,
  ): Promise<boolean>;
}

export function useHands(
  now: Now,
  {
    season,
    scene,
    strip,
    isBeside,
  }: {
    season: number;
    scene: Scene;
    strip: RefObject<HTMLElement | null>;
    /** The crops without a bed are in a panel beside the map, and not in a strip over its foot. */
    isBeside: boolean;
  },
): Doing {
  const measure = useTextMeasure();
  const isSaving = useRef(false);
  /** The plantings before the last step, for as long as they are what the map draws. */
  const settling = useRef<Now['all'] | null>(null);
  /** Until the map draws what was put down, the second tap of a double one does nothing. */
  const isBusy = () => isSaving.current || settling.current !== null;
  /** What the preview shows, so that it is worked out only when that changes. */
  const shown = useRef('');

  const preview = (landing: Landing | null) => {
    shown.current = '';
    const { show: showPreview } = usePreview.getState();
    if (!landing) {
      showPreview(null);
      return;
    }
    const { proposal, bed, instead, followers } = landing;
    showPreview(previewOf(proposal, bed, { instead, companions: followers }));
  };

  const marks = (): MarkedBed[] => {
    const { camera, turn } = useMapStore.getState();
    const { signs } = useSketch.getState();
    return marksOn(scene, now.all, { zoom: camera.zoom, turn, measure, hasSigns: signs !== null });
  };

  const bedAt = (world: Vec): Bed | undefined => {
    const [hit] = hitTest(scene.layout, world, useMapStore.getState().camera.zoom, ['bed']);
    return now.beds.find(({ id }) => id === hit?.id);
  };

  const doing: Doing = {
    async keep(write, said, more = {}) {
      isSaving.current = true;
      try {
        await write;
        useSketch.setState({ held: null, carried: null, open: null, said, ...more });
        return true;
      } catch {
        settling.current = null;
        preview(null);
        useSketch.setState({ carried: null });
        showToast({ title: 'That could not be saved', detail: 'Nothing was changed. Try again.' });
        return false;
      } finally {
        isSaving.current = false;
      }
    },

    async put(subject, bed, at) {
      if (isBusy()) return;
      const landing = landIn(subject, bed, at, now, season);
      const { proposal, variety, instead, isSame } = landing;
      if (isSame) {
        doing.letGo();
        return;
      }
      const { plan, item } = subject;
      const label = landedLabel(landing, plan);
      const { followers } = landing;
      const chosen = { proposal, bed, variety, asked: {} };
      const rows = now.all.map(({ row }) => row);
      const listed =
        item?.id ?? listedWith(proposal, variety, now.items, rows, now.growing.today)?.id;
      // It stands in for what is not stored yet.
      preview(landing);
      settling.current = now.all;
      const write = plan
        ? replan(instead, chosen, label, { ...steps, followers })
        : savePlantings({ ...chosen, growItemId: listed }, label, { ...steps, followers });
      if (!(await doing.keep(write, landedWords(landing, plan)))) return;
      // A crop that is not in the ground on the day that is drawn would seem to have gone nowhere.
      const [first] = proposal.sowings;
      if (!first) return;
      const { date, setDate } = useMapStore.getState();
      const before = date ?? dayOf('summer', season);
      const after = dayFor(first, season, before);
      setDate(after);
      const step = await write;
      if (step === null) return;
      useSketch.setState(({ days }) => ({ days: { ...days, [step]: { before, after } } }));
    },

    async putBack(plantingId) {
      const planting = now.all.find(({ row }) => row.id === plantingId);
      const plan = planting ? plannedWith(planting, now.all) : [];
      const bed = now.beds.find(({ id }) => id === planting?.row.bedId);
      if (isBusy() || !planting || !bed) return;
      const way = wayOutOf(plan, now.all, now.items);
      const along = leavingWith(plan, now.all, now.items);
      const { label, ...said } = leftWords(planting.crop, plan, bed, { ...way, along });
      const write = way.isOpen
        ? takeOut(plan, way.wanted, bed, label, { ...steps, along })
        : removePlantings(plan, label, undefined, { ...steps, along });
      await doing.keep(write, said);
      preview(null);
    },

    letGo() {
      const { held, carried } = useSketch.getState();
      if (!held) return false;
      useSketch.setState({ held: null, carried: null });
      if (carried || shown.current) preview(null);
      return true;
    },

    planAt(world) {
      if (isBusy()) return null;
      const id = tileAt(marks(), world, useMapStore.getState().camera.zoom);
      const held: Held | null = id ? { kind: 'plan', id } : null;
      const hand = held && handFrom(held, now);
      const { held: before } = useSketch.getState();
      if (!hand) return null;
      // While something is in hand, a finger on any other crop moves the map as usual.
      return !before || isIn(hand, before) ? held : null;
    },

    carry(held, from, finger, type) {
      if (isBusy()) return;
      const before = useSketch.getState();
      if (!isSame(before.held, held)) take(held);
      const at = carriedTo(from, finger, type);
      const { viewport, toWorld, insetsByOwner } = useMapStore.getState();
      const isOverStrip = isBeside
        ? finger.x > viewport.width
        : finger.y > viewport.height - (strip.current?.offsetHeight ?? 0);
      // The strip of seasons and the title bar hide the beds that are below them.
      const isOverPlot = !isOverStrip && at.y >= (insetsByOwner['sketch-top']?.top ?? 0);
      const world = toWorld(at);
      const bed = isOverPlot ? bedAt(world) : undefined;
      const place = rounded(world);
      const key = bed ? `${bed.id} ${place.x} ${place.y}` : '';
      if (key === shown.current) {
        useSketch.setState({ carried: { ...before.carried, at, isOverStrip }, said: null });
        return;
      }
      const hand = handFrom(held, now);
      const landing = hand && bed ? landIn(hand.subject, bed, world, now, season) : undefined;
      useSketch.setState({ carried: { at, isOverStrip, landing }, said: null });
      preview(landing ?? null);
      shown.current = key;
    },

    drop() {
      const { held, carried } = useSketch.getState();
      const hand = held && handFrom(held, now);
      if (!hand || !carried) {
        doing.letGo();
        return;
      }
      const { at, isOverStrip, landing } = carried;
      useSketch.setState({ carried: null });
      if (landing) {
        void doing.put(hand.subject, landing.bed, useMapStore.getState().toWorld(at));
      } else if (isOverStrip && hand.way) void doing.putBack(hand.held.id);
      else doing.letGo();
    },

    tap(tap) {
      if (isBusy()) return;
      const { held, open } = useSketch.getState();
      const hand = held && handFrom(held, now);
      const [target] = tap.hits.filter(({ kind }) => kind === 'bed');
      const bed = now.beds.find(({ id }) => id === target?.id);
      if (hand) {
        if (bed) void doing.put(hand.subject, bed, tap.world);
        else doing.letGo();
        return;
      }
      const bedMarks = marks();
      if (tap.isByKey) {
        // Without a place to point at, each press goes on to the next crop, and then to the bed.
        const ids = bedMarks.find((m) => m.bed.id === bed?.id)?.tiles.map(({ id }) => id) ?? [];
        const last = open?.what === 'plan' ? ids.indexOf(open.id) : -1;
        const next = ids[last + 1];
        if (next) show({ what: 'plan', id: next });
        else show(bed ? { what: 'bed', id: bed.id } : null);
        return;
      }
      const id =
        tileAt(bedMarks, tap.world, useMapStore.getState().camera.zoom) ??
        (bed && cropAt(bed, tap, bedMarks));
      if (id) show({ what: 'plan', id });
      else show(bed ? { what: 'bed', id: bed.id } : null);
    },
  };

  // What the map draws has the new planting in it by now, so nothing has to stand in for it.
  const { all } = now;
  useLayoutEffect(() => {
    if (!settling.current || settling.current === all) return;
    settling.current = null;
    if (!isSaving.current) shown.current = '';
    usePreview.getState().show(null);
  }, [all]);

  useLayoutEffect(() => useSketch.setState({ hands: doing }));
  useEffect(
    () => () => {
      useSketch.setState(atRest);
      usePreview.getState().show(null);
    },
    [],
  );
  return doing;
}

const isSame = (a: Held | null, b: Held) => a?.kind === b.kind && a.id === b.id;

/** Whether a plan is, or goes with, what is in hand already: another sowing of the same crop. */
const isIn = ({ subject }: Hand, held: Held): boolean =>
  held.kind === 'plan' && Boolean(subject.plan?.plantings.some(({ row }) => row.id === held.id));

/** The crop whose ground was tapped, for whoever taps the plants and not their tile. */
function cropAt(bed: Bed, { world }: MapTap, marks: readonly MarkedBed[]): string | undefined {
  const here = marks.find((m) => m.bed.id === bed.id);
  if (!here) return undefined;
  const local = toBedLocal(bed.shape, world);
  // One without a ground of its own has all of the bed.
  return [...here.looks].find(([, { region }]) => !region || contains(region, local))?.[0];
}
