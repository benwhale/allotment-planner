/** How the app's own icons are made: Lucide icons in everything but their drawing. */
import { createLucideIcon, type LucideIcon } from 'lucide-react';

export type Shape = Parameters<typeof createLucideIcon>[1][number];

export const solid = { fill: 'currentColor' };

/** An icon in a 24 by 24 box, from its shapes. */
export const icon = (name: string, shapes: Shape[]): LucideIcon =>
  createLucideIcon(
    name,
    shapes.map(([tag, attributes], i) => [tag, { ...attributes, key: `${name}-${i}` }]),
  );
