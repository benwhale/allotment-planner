/**
 * What is left to set up. It is worked out from what there is, so that a thing counts as done
 * wherever in the app it was done, and an Undo takes it back.
 */
import { plural } from '@/domain/reasons';
import { statusOf } from '@/domain/schedule';
import type { Bed, ISODate, Planting, Plot, Settings, SoilType } from '@/domain/types';

export type StepId = 'location' | 'map' | 'soil' | 'growing' | 'install' | 'backup' | 'plan';

export interface Step {
  id: StepId;
  title: string;
  /** What it is good for, or what to do there. */
  detail: string;
  /** The screen on which it is done. */
  to: string;
  isDone: boolean;
}

export interface Known {
  plot: Plot;
  /** Everything on the map. */
  things: readonly { needsConfirm?: boolean | undefined }[];
  beds: readonly Pick<Bed, 'soil'>[];
  plantings: readonly Planting[];
  /** How many crops are on the grow list. */
  wanted: number;
  /** What a plot has until somebody says what is there. */
  firstSoil: SoilType;
  checklist: Settings['onboardingChecklist'];
  lastBackupAt: number | null;
  isInstalled: boolean;
  today: ISODate;
}

/** In the order in which each is worth most. */
export function stepsFor(known: Known): Step[] {
  const { plot, things, beds, plantings, wanted, checklist, lastBackupAt, isInstalled, today } =
    known;
  const soil = plot.defaults.soil;
  const unsure = things.filter((thing) => thing.needsConfirm).length;
  const statuses = plantings.map((p) => statusOf(p, today));
  const growing = plantings.filter(
    (_, i) => !['planned', 'cleared', 'failed'].includes(statuses[i] ?? ''),
  );
  // One that has lost all its ground stands in no bed, where it could be looked at.
  const guessed = growing.filter((p) => p.needsConfirm && p.bedId !== null).length;
  return [
    {
      id: 'location',
      title: 'Say where your plot is',
      detail: 'Then the app knows its weather, its frosts and when to water.',
      to: '/settings#location',
      isDone: plot.location !== undefined,
    },
    {
      id: 'install',
      title: 'Put it on your home screen',
      detail: 'It opens like any other app, and works without a signal.',
      to: '/install',
      // On Android the browser can tell that later only from the list. On an iPhone it never can.
      isDone: isInstalled || checklist.install === true,
    },
    {
      id: 'map',
      title: 'Check the map',
      detail: `${plural(unsure, 'thing has', 'things have')} a question mark, because nobody has said yet whether ${unsure === 1 ? 'it is' : 'they are'} right.`,
      to: '/plot',
      isDone: unsure === 0,
    },
    {
      id: 'soil',
      title: 'Say what your soil is like',
      detail: 'Clay holds water for longer than sand.',
      to: '/soil',
      isDone:
        checklist.soil === true ||
        soil !== known.firstSoil ||
        beds.some((bed) => bed.soil !== soil),
    },
    guessed > 0
      ? {
          id: 'growing',
          title: 'Check what is growing',
          // In its bed, where a crop that lost ground to a smaller bed says so too.
          detail: `${plural(guessed, 'crop says', 'crops say')} “Check this”, because the dates or the space may be wrong. Tap the bed to see more.`,
          to: '/plot',
          isDone: false,
        }
      : {
          id: 'growing',
          title: 'Add what is growing now',
          detail: 'Tap a bed, and then Plant.',
          to: '/plot',
          isDone: growing.length > 0,
        },
    {
      id: 'plan',
      title: 'Plan what to grow',
      detail: 'The app says when to sow it, and which bed suits it.',
      to: '/plan',
      isDone: wanted > 0 || statuses.includes('planned'),
    },
    {
      id: 'backup',
      title: 'Make a first backup',
      detail: 'What you enter is only on your own devices.',
      to: '/settings#backup',
      isDone: lastBackupAt !== null,
    },
  ];
}
