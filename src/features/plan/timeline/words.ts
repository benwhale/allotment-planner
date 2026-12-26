import type { Bed } from '@/domain/types';

const inWords = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** 'Bed 2, Bed 4 and Bed 5 have nothing planned for 2027.' */
export function emptyWords(beds: readonly Pick<Bed, 'name'>[], year: number, isOver: boolean) {
  const names = inWords.format(beds.map(({ name }) => name));
  const has = beds.length === 1 ? 'has' : 'have';
  return `${names} ${has} nothing ${isOver ? `on record for ${year}` : `planned for ${year}`}.`;
}
