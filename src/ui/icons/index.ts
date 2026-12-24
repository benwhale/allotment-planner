/**
 * The app's own icons (docs/02-design.md §5.1): the four tabs, the main actions and frost.
 * Stock icons are thin outlines. These have solid parts, so that they hold in glare. Each one is
 * a Lucide icon in everything but its drawing, and goes wherever a Lucide icon is asked for.
 */
import { createLucideIcon, type LucideIcon } from 'lucide-react';

/**
 * The line of every icon in the app, in px on screen at any size (docs/02-design.md §5.1 and §6).
 * `main.tsx` gives it to stock icons as well, which are otherwise thinner and thin further when
 * drawn small.
 */
export const ICON_STROKE = 2.5;

type Shape = Parameters<typeof createLucideIcon>[1][number];

const solid = { fill: 'currentColor' };

const icon = (name: string, shapes: Shape[]): LucideIcon =>
  createLucideIcon(
    name,
    shapes.map(([tag, attributes], i) => [tag, { ...attributes, key: `${name}-${i}` }]),
  );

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

/** Plot: beds seen from above, with one still empty. */
export const PlotIcon = icon('plot', [
  ['path', { d: 'M3 4h8v7H3zM13 4h8v7h-8zM3 13h8v7H3z', ...solid }],
  ['path', { d: 'M14.2 14.2h5.6v4.6h-5.6z' }],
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
  ['path', { d: 'M5 10h9v10H5z', ...solid }],
  ['path', { d: 'M14 13l6-6M18.5 5.5l3 3M5 12.5c-3.5 0-3.5 5.5 0 5.5' }],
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
