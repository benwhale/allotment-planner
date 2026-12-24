import type { Problem } from '../../domain/types';

export default {
  id: 'onion-downy-mildew',
  name: 'Onion downy mildew',
  kind: 'disease',
  affects: ['allium'],
  activeMonths: [5, 6, 7, 8, 9],
  trigger: 'wet-mild',
  prevention: [
    'Space plants well and keep down weeds, so that air moves through.',
    'Water the soil early in the day and keep the leaves dry.',
    'Never leave onions in the ground from one year to the next, or plant soft sets.',
    'After a bad year, do not sow onions in late summer to stand the winter. Autumn sets carry less risk.',
  ],
  signs:
    'Leaves yellow and die back from the tips, with a white and then purplish mould in damp weather.',
  whatToDo:
    'Pull up the worst plants, pick affected leaves off the rest, and do not compost them. Eat those bulbs first, because they store badly.',
  soilPersistenceYears: 5,
  sources: ['https://www.rhs.org.uk/disease/onion-downy-mildew'],
} satisfies Problem;
