/** What things on the plot are called, and how to say several of them at once. */
import { plural } from '../reasons/format';
import type { Crop, Task } from '../types';

export interface PlotNames {
  bed: (id: string) => string | undefined;
  tree: (id: string) => string | undefined;
  /** 'to the north', for a tree that shares its name with another. */
  whichTree?: ((id: string) => string | undefined) | undefined;
  /** The crop that a job is for. Undefined for a job that is for none. */
  crop: (owner: Pick<Task, 'plantingId' | 'treeId'>) => Crop | undefined;
}

const list = new Intl.ListFormat('en-GB');

/** 'Beds 2, 3 and 7', 'Bed 1 and Long border', '2 Plum trees'. One name for each thing. */
export function nameList(names: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  const numbered = [...counts.keys()].map((name) => /^(.*\S) (\d+)$/.exec(name));
  const word = numbered[0]?.[1];
  if (numbered.length > 1 && numbered.every((parts) => parts && parts[1] === word)) {
    return `${word}s ${list.format(numbered.map((parts) => parts?.[2] ?? ''))}`;
  }
  return list.format([...counts].map(([name, n]) => (n === 1 ? name : plural(n, name))));
}

/** One tree by its name, and which one that is if there are more of that name. */
export function treeWords(id: string, { tree, whichTree }: PlotNames): string | undefined {
  const name = tree(id);
  return name && [name, whichTree?.(id)].filter(Boolean).join(' ');
}

/** Several facts or things in one sentence: 'a, b and c'. */
export const joined = (parts: readonly string[]): string => list.format(parts);

/** A job's title with other words for its bed: 'Cover 6 beds for the winter'. */
export function titleWith(words: string, task: Task, names: PlotNames): string {
  const name = task.bedId && names.bed(task.bedId);
  const at = name ? task.title.lastIndexOf(` ${name}`) : -1;
  if (!name || at < 0) return task.title;
  return `${task.title.slice(0, at)} ${words}${task.title.slice(at + 1 + name.length)}`;
}
