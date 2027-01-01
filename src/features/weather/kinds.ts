/** The kinds of plot, in the words of the choice in Settings. */
import type { Microclimate } from '@/domain/frost';

export const kinds: { value: Microclimate; label: string; where: string }[] = [
  {
    value: 'frost-pocket',
    label: 'Frost pocket',
    where: 'Low ground, or a hedge or wall that stops cold air from draining away.',
  },
  { value: 'average', label: 'Average', where: 'Open and fairly level, like most plots.' },
  { value: 'sheltered', label: 'Sheltered', where: 'In a town, or warmed by walls and buildings.' },
];

export const kindLabel = (kind: Microclimate) => kinds.find(({ value }) => value === kind)?.label;
