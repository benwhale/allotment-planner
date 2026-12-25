/**
 * The app's own icons (docs/02-design.md §5.1): the four tabs, the main actions and frost.
 * Stock icons are thin outlines. These have solid parts, so that they hold in glare. Each one is
 * a Lucide icon in everything but its drawing, and goes wherever a Lucide icon is asked for.
 */
import { icon, solid } from './draw';

/**
 * The line of every icon in the app, in px on screen at any size (docs/02-design.md §5.1 and §6).
 * `main.tsx` gives it to stock icons as well, which are otherwise thinner and thin further when
 * drawn small.
 */
export const ICON_STROKE = 2.5;

/** Today: the sun. */
export const TodayIcon = icon('today', [
  ['circle', { cx: 12, cy: 12, r: 4.5, ...solid }],
  [
    'path',
    {
      d: 'M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7',
    },
  ],
]);

/** Plot: beds seen from above, with one still empty. No line round the solid ones: it closes the gaps. */
export const PlotIcon = icon('plot', [
  ['path', { d: 'M2 3h12v8H2zM16 3h6v8h-6zM2 13h6v8H2z', ...solid, stroke: 'none' }],
  ['path', { d: 'M11.25 14.25h9.5v5.5h-9.5z' }],
]);

/** Plan: bars along a year. */
export const PlanIcon = icon('plan', [
  ['path', { d: 'M3 4v16M3 7h9M3 12h17M3 17h12', strokeWidth: 3.4 }],
]);

/** Journal: a notebook. Its two lines are cut out, so they show on any ground. */
export const JournalIcon = icon('journal', [
  [
    'path',
    {
      d: 'M6.5 2h11A2.5 2.5 0 0 1 20 4.5V22H7.5A3.5 3.5 0 0 1 4 18.5v-14A2.5 2.5 0 0 1 6.5 2zM9 7.3h6a1.2 1.2 0 0 1 0 2.4H9a1.2 1.2 0 0 1 0-2.4zM9 11.3h6a1.2 1.2 0 0 1 0 2.4H9a1.2 1.2 0 0 1 0-2.4z',
      fillRule: 'evenodd',
      stroke: 'none',
      ...solid,
    },
  ],
]);

/** Water: a watering can. */
export const WaterIcon = icon('water', [
  ['path', { d: 'M6 11h9l1 10H5z', ...solid, stroke: 'none' }],
  ['path', { d: 'M15 18.5l5-10M17.7 6.9l4.6 2.3M13 11C13 3.5 2.2 3 2.2 10.5c0 3 1.5 5 4 5.5' }],
]);

/** Plant: a seedling. */
export const PlantIcon = icon('plant', [
  ['path', { d: 'M12 21v-9' }],
  [
    'path',
    {
      d: 'M12 12C12 7.5 9 5 4.5 5c0 4.5 3 7 7.5 7zM12 15c0-3.5 2.5-5.5 7-5.5 0 3.5-2.5 5.5-7 5.5z',
      ...solid,
    },
  ],
]);

/** Sketch: a bed that is only planned, with a seedling in it. Not yet real is dashed. */
export const SketchIcon = icon('sketch', [
  ['path', { d: 'M3 3h18v18H3z', strokeDasharray: '3.6 3.6', strokeDashoffset: 1.8 }],
  ['path', { d: 'M12 18v-6' }],
  [
    'path',
    {
      d: 'M12 12.5C12 9.5 10 7.5 6.5 7.5c0 3 2 5 5.5 5zM12 14.5c0-2.5 1.8-4 5-4 0 2.5-1.8 4-5 4z',
      ...solid,
    },
  ],
]);

/** Log: a tick, heavier than the stock one. */
export const LogIcon = icon('log', [['path', { d: 'M4 12.5l5 5L20 6.5', strokeWidth: 3 }]]);

/** Condition: a spade in the soil. */
export const ConditionIcon = icon('condition', [
  ['path', { d: 'M12 3v9M7 12v5a5 5 0 0 0 10 0v-5M7 12h10M12 12v9' }],
]);

/** Frost: a snow crystal. */
export const FrostIcon = icon('frost', [
  [
    'path',
    { d: 'M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5' },
  ],
]);
