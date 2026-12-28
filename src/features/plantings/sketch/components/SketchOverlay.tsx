/** What is on the screen around the plot while sketching. */
import { Check, ListOrdered, Plus, Redo2, Undo2 } from 'lucide-react';
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useShallow } from 'zustand/shallow';
import {
  Mode,
  ModeButton,
  reportUndo,
  useBackFirst,
  useIsComputer,
  useUndoKeys,
} from '@/app/shell';
import { repo, useUndoState } from '@/db';
import { dayOf } from '@/domain/grow-list/season-days';
import { seasonAfter } from '@/domain/rotation';
import { useMapStore } from '@/map';
import type { Scene } from '@/map/types';
import { type Now, useNow, useSeason } from '../data';
import { createFlags } from '../flags';
import { bedsForHand, handFrom, lateFor } from '../hand';
import { SKETCH } from '../layer';
import { type Sign, signsFor } from '../signs';
import { show, take, useSketch } from '../store';
import { steps, useHands } from '../use-hands';
import { bestWords, carriedWords, handWords, idleWords, pickedWords, say } from '../words';
import { CropPanel } from './CropPanel';
import { CropStrip } from './CropStrip';
import { Ghost } from './Ghost';
import { SeasonStrip } from './SeasonStrip';
import { SketchSheet } from './SketchSheet';

/** The address says which season is sketched. */
export function SketchOverlay({ scene }: { scene: Scene }) {
  const [params] = useSearchParams();
  const now = useNow();
  if (!now) return null;
  const asked = Number(params.get('season'));
  const season = asked > 2000 && asked < 2100 ? Math.round(asked) : seasonAfter(now.growing.today);
  return <Sketching key={season} scene={scene} now={now} season={season} />;
}

/** The address can name what to begin with: a crop on the grow list, a plan, or any crop. */
function useFirstInHand(): void {
  const [params, setParams] = useSearchParams();
  const kind = (['plan', 'item', 'crop'] as const).find((name) => params.has(name));
  const id = (kind && params.get(kind)) ?? '';
  const varietyId = params.get('variety') ?? undefined;
  useLayoutEffect(() => {
    if (!kind) return;
    take({ kind, id, varietyId });
    // Only to begin with: once it has a bed, a page that is loaded again should not pick it up.
    const rest = (before: URLSearchParams) => {
      for (const name of [kind, 'variety']) before.delete(name);
      return before;
    };
    setParams(rest, { replace: true });
  }, [kind, id, varietyId, setParams]);
}

function Sketching({ scene, now, season }: { scene: Scene; now: Now; season: number }) {
  const strip = useRef<HTMLElement>(null);
  const { held, open, said } = useSketch(
    useShallow(({ held, open, said }) => ({ held, open, said })),
  );
  const hand = useMemo(() => held && handFrom(held, now), [held, now]);
  const choices = useMemo(() => hand && bedsForHand(hand, now.records, now.growing), [hand, now]);
  const late = useMemo(() => hand && lateFor(hand, season, now.growing), [hand, season, now]);
  const list = useSeason(now, season);
  const isBeside = useIsComputer();
  const Crops = isBeside ? CropPanel : CropStrip;
  const hands = useHands(now, { season, scene, strip, isBeside });
  useFirstInHand();
  useSeasonOnMap(season);
  const signs = useMemo(() => choices && signsFor(choices), [choices]);
  useSignsOnMap(signs);
  useFlagsOnMap(now);

  const { canUndo, canRedo } = useUndoState(SKETCH);
  const step = async (way: 'undo' | 'redo') => {
    hands.letGo();
    const result = await repo[way](steps);
    reportUndo(result);
    if (!result.ok) return;
    const done = way === 'undo' ? 'Undone' : 'Done again';
    useSketch.setState({ open: null, said: say(`${done}: ${result.label}.`, `${done}.`) });
    showDayOf(result.historyId, way);
  };
  useUndoKeys({ undo: () => void step('undo'), redo: () => void step('redo') });
  useBackFirst(hand !== null, () => hands.letGo());
  useEscape(hand !== null && !open, hands.letGo);

  const waiting = list.homeless.length + list.wishes.length;
  const picked = open?.what === 'plan' ? now.all.find(({ row }) => row.id === open.id) : undefined;
  const landing = useSketch((s) => s.carried?.landing);
  const under = landing && choices?.find(({ bed }) => bed.id === landing.bed.id);
  const detail =
    (under && carriedWords(landing, under, signs?.[under.bed.id] ?? under.suits)) ??
    said?.short ??
    (picked && pickedWords(picked, isBeside)) ??
    (choices ? bestWords(choices, late) : idleWords({ waiting, beds: now.beds.length }, isBeside));
  const leave = useLeave();

  return (
    <>
      <Mode title={`Sketch ${season}`} detail={detail}>
        <ModeButton
          small
          icon={Undo2}
          label="Undo"
          disabled={!canUndo}
          onClick={() => void step('undo')}
        />
        <ModeButton
          small
          icon={Redo2}
          label="Redo"
          disabled={!canRedo}
          onClick={() => void step('redo')}
        />
        {hand ? (
          <ModeButton icon={ListOrdered} label="Beds" onClick={() => show({ what: 'beds' })} />
        ) : (
          <ModeButton
            icon={Plus}
            label="Crops"
            // The panel has it there.
            className="computer:hidden"
            onClick={() => show({ what: 'crops' })}
          />
        )}
        <ModeButton variant="primary" icon={Check} label="Done" onClick={leave} />
      </Mode>
      <span role="status" className="sr-only">
        {said?.full ?? (hand && choices ? handWords(hand.name, choices, late) : '')}
      </span>
      <SeasonStrip season={season} signs={signs} />
      <Crops
        strip={strip}
        waiting={list}
        hand={hand}
        hands={hands}
        season={season}
        hasPlans={list.inBeds.some(({ row }) => row.seasonYear === season)}
      />
      <Ghost hand={hand} isBeside={isBeside} />
      <SketchSheet now={now} season={season} hand={hand} choices={choices} hands={hands} />
    </>
  );
}

/** The day that the plot is drawn on: one in the season of the sketch, until that is over. */
function useSeasonOnMap(season: number): void {
  useLayoutEffect(() => {
    const { setDate } = useMapStore.getState();
    setDate(dayOf('summer', season));
    return () => setDate(null);
  }, [season]);
}

/**
 * A step can have turned the map to another day, so taking it back turns it back, unless somebody
 * has gone to look at another part of the season since.
 */
function showDayOf(step: number, way: 'undo' | 'redo'): void {
  const days = useSketch.getState().days[step];
  const { date, setDate } = useMapStore.getState();
  if (!days) return;
  if (way === 'redo') setDate(days.after);
  else if (date === days.after) setDate(days.before);
}

/** Tells the map how well each bed suits what is in hand. */
function useSignsOnMap(signs: Readonly<Record<string, Sign>> | null): void {
  useLayoutEffect(() => useSketch.setState({ signs }), [signs]);
}

/** Marks the plans that are not in a good place. That can wait until all the rest is drawn. */
function useFlagsOnMap(now: Now): void {
  const settled = useDeferredValue(now, null);
  const [flagsOn] = useState(createFlags);
  const flags = useMemo(() => (settled ? flagsOn(settled) : {}), [flagsOn, settled]);
  useLayoutEffect(() => useSketch.setState({ flags }), [flags]);
}

function useEscape(isOn: boolean, letGo: () => void): void {
  const latest = useRef(letGo);
  useLayoutEffect(() => {
    latest.current = letGo;
  });
  useEffect(() => {
    if (!isOn) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) latest.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOn]);
}

/** Back to where the sketch was opened from, such as the grow list, or else to the plot. */
function useLeave(): () => void {
  const navigate = useNavigate();
  return () => {
    // The router numbers the pages that it has shown, from 0.
    const { idx = 0 } = (window.history.state ?? {}) as { idx?: number };
    if (idx > 0) navigate(-1);
    else navigate('/plot', { replace: true });
  };
}
