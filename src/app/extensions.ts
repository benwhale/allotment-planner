/**
 * How features plug in without touching each other (docs/03-architecture.md §3 rule 3).
 *
 * A feature may export any of these lists from `src/features/<name>/extensions.tsx`:
 *
 *   export const todayCards: TodayCard[] = [{ id: 'water', order: 20, Component: WaterCard }];
 *
 * and its routes from `src/features/<name>/routes.tsx`:
 *
 *   export const routes: AppRoute[] = [{ path: '/crops', Component: CropsScreen }];
 *
 * The shell finds them by file name. `src/features/example` has one working example of each.
 * This file holds types only. Screens read the lists with `useExtensions` from `./shell`.
 */
import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import type { Area, Bed, ISODate, Structure, Tree } from '../domain/types';
import type {
  MapLayer,
  MapSource,
  MapState,
  MapTarget,
  MapTargetKind,
  MapTool,
} from '../map/types';

export type { MapLayer, MapSource, MapTarget, MapTool };

/** A screen. `path` starts with a slash and may hold parameters: '/crops/:id'. */
export interface AppRoute {
  path: string;
  Component: ComponentType;
  /**
   * On a computer the plot stays where it is, and the page stands in the column beside it: always, or
   * only when it is opened from there. For a page that is one narrow column by itself.
   */
  besidePlot?: 'always' | 'from-there';
  /** Something is typed or chosen there, so the plot beside it doesn't offer another day meanwhile. */
  hasForm?: boolean;
}

interface Ordered {
  /** Unique within its list. */
  id: string;
  /** Lower comes first. Leave gaps: 10, 20, 30. */
  order: number;
}

/** A card on Today. Render null when it has nothing to say. */
export interface TodayCard extends Ordered {
  Component: ComponentType;
  /**
   * For what has no day: it is not on Today, but on the page "No hurry" behind the last row
   * of it. This is what the row says about it in one short sentence ("Time for a backup."), or null.
   */
  Line?: ComponentType;
}

/**
 * What stands beside the map on a computer while nothing is selected, as a `StandingPanel`. There is
 * room for one: the first.
 */
export interface PlotPanel extends Ordered {
  Component: ComponentType;
}

export interface SheetProps {
  target: MapTarget;
}

export interface SeveralProps {
  /** Those that were ticked: one or more. */
  beds: readonly Bed[];
  /** Call it once everything has been saved. */
  onDone: () => void;
}

export type TargetRecord = Bed | Tree | Structure | Area;

interface ForTargets extends Ordered {
  appliesTo: MapTargetKind | readonly MapTargetKind[];
  /** Leaves some of those out: `(r) => 'kind' in r && r.kind === 'waterbutt'`. */
  onlyIf?: (record: TargetRecord) => boolean;
  /**
   * The mode of the map in which it shows. 'view' unless set: while the layout is being edited, the
   * sheet holds only what is for that. In 'date' the map shows the plot on another day, `date` in its
   * state, and nothing in the sheet may be about today, or write down something that was done.
   */
  mode?: MapState['mode'] | readonly MapState['mode'][];
}

/** A block in the sheet of a bed, tree, structure or area. */
export interface SheetSection extends ForTargets {
  title: string;
  Component: ComponentType<SheetProps>;
  /** One line that also shows while the sheet is at its lowest height. */
  Peek?: ComponentType<SheetProps>;
}

interface SheetActionBase extends ForTargets {
  /** A verb or a done thing: "Plant", "Watered". */
  label: string;
  icon: LucideIcon;
  /** The one action that is drawn filled in. */
  primary?: boolean;
  /**
   * What it does shows on the map, so the sheet makes room for that: it goes down to half its height
   * for the choices of `Component`, and to its lowest once they are made or `run` is done.
   */
  showsOnMap?: boolean;
  /**
   * It can write down something that was done, so "Log" offers it as well, in these words. `params`
   * go into the address beside `do`, for a `Component` that has to know that it is done already.
   */
  log?: {
    order: number;
    label: string;
    params?: Record<string, string>;
    /** Writes the same down for several beds in one step to undo. "Log" then lets beds be ticked. */
    Several?: ComponentType<SeveralProps>;
  };
  /**
   * Not one of the buttons at the top of the sheet, of which there are three at most. It is in the
   * long-press menu, and in "Log" or else at the end of the sheet.
   */
  isMinor?: boolean;
}

type RunAction = (
  props: SheetProps & {
    /** The date at the plot. */
    today: ISODate;
    /** Opens `Component`, for `otherAction: { label: 'Change amount', run: choose }` in a toast. */
    choose: () => void;
  },
) => void | Promise<void>;
type ActionChoices = ComponentType<SheetProps & { onDone: () => void }>;

/**
 * A large button in the sheet, also listed in the long-press menu. It either acts at once with
 * `run`, or opens `Component` in the sheet for choices. One with both acts at once, and `Component`
 * is where to change what it did: "Watered" logs a good soak, and its toast offers the amounts.
 *
 * When `run` throws or rejects, the shell tells the user that it did not work. Call `onDone` when
 * the work is finished, however long it took: it goes back to the sheet only if the user has not
 * moved on. An action may delete its target, which closes the sheet.
 */
export type SheetAction = SheetActionBase &
  ({ run: RunAction; Component?: ActionChoices } | { Component: ActionChoices; run?: undefined });

/**
 * A block on the page of a planting, under how it is doing. It is a `Card`, or null when there is
 * nothing to say, which is up to the block itself: the page has it for plantings that are over too.
 */
export interface PlantingSection extends Ordered {
  Component: ComponentType<{ plantingId: string }>;
}

/** A block in Settings. */
export interface SettingsSection extends Ordered {
  title: string;
  Component: ComponentType;
}

/** One of the views of Plan, at `#/plan/<id>`: "My year" and "Crops". */
export interface PlanView extends Ordered {
  label: string;
  /**
   * The view that this one belongs to. Under `year` it is a page of its own, behind a row of My year
   * with `detail` as its second line. Under `crops` it is one of the choices on top of Crops.
   */
  under?: 'year' | 'crops';
  detail?: string;
  Component: ComponentType;
}

/**
 * Something that can come up over any page, such as a question about what has just been done. Render
 * null until there is a reason for it, and use a `Dialog` with `isUnasked`.
 */
export interface Overlay extends Ordered {
  Component: ComponentType;
}

export interface Extensions {
  todayCards: TodayCard[];
  plotPanels: PlotPanel[];
  sheetSections: SheetSection[];
  sheetActions: SheetAction[];
  mapSources: MapSource[];
  mapLayers: MapLayer[];
  mapTools: MapTool[];
  plantingSections: PlantingSection[];
  settingsSections: SettingsSection[];
  planViews: PlanView[];
  overlays: Overlay[];
}
