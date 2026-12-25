/** What is going on in the sketch and is not saved: what is in hand, and what is open. */
import { create } from 'zustand';
import type { Vec } from '@/domain/geometry';
import type { ISODate } from '@/domain/types';
import type { MapTap, MapToolContext } from '@/map/types';
import type { Flags } from './flags';
import type { Held, Landing } from './hand';
import type { Sign } from './signs';
import type { Said } from './words';

/** The sheet that is open: a plan, its form, a bed, the beds for what is in hand, or the crops. */
export type Open =
  { what: 'plan' | 'change' | 'bed'; id: string } | { what: 'beds' } | { what: 'crops' };

/** Where a finger has what is in hand, in pixels from the top left corner of the map. */
export interface Carried {
  /** Where it would land. */
  at: Vec;
  /** Over the strip of crops, which takes a plan out of its bed. */
  isOverStrip: boolean;
  /** How it would stand in the bed that it is over. */
  landing?: Landing | undefined;
}

/** What the overlay does with a touch on the map. It has everything that is stored at hand. */
export interface Hands {
  tap(tap: MapTap, ctx: Pick<MapToolContext, 'zoom'>): void;
  /** The plan whose tile is at a place on the plot, if it can be picked up. */
  planAt(world: Vec): Held | null;
  carry(held: Held, from: Vec, finger: Vec, type: 'touch' | 'mouse' | 'pen'): void;
  drop(): void;
  /** Leaves everything where it was. False when nothing was in hand. */
  letGo(): boolean;
}

interface SketchState {
  held: Held | null;
  carried: Carried | null;
  open: Open | null;
  /** What was done last, until the next thing is begun. */
  said: Said | null;
  /** How well each bed suits what is in hand, by its id. */
  signs: Readonly<Record<string, Sign>> | null;
  /** The plans that are not in a good place. */
  flags: Flags;
  /** The day that was on the map before a step, and the one that the step turned it to. */
  days: Readonly<Record<number, { before: ISODate; after: ISODate }>>;
  hands: Hands | null;
}

export const atRest: SketchState = {
  held: null,
  carried: null,
  open: null,
  said: null,
  signs: null,
  flags: {},
  days: {},
  hands: null,
};

export const useSketch = create<SketchState>(() => atRest);

/** Nothing else is open while a crop is in hand. */
export const take = (held: Held): void => useSketch.setState({ held, open: null, said: null });
export const show = (open: Open | null): void =>
  useSketch.setState({ open, ...(open && { said: null }) });
