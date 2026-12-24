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
    'Do not carry it over on autumn sets if this year was bad.',
  ],
  signs:
    'Leaves yellow and die back from the tips, with a white and then purplish mould in damp weather.',
  whatToDo:
    'Pull up the worst plants and pick affected leaves off the rest. Eat those bulbs first, because they store badly.',
  soilPersistenceYears: 5,
  sources: ['https://www.rhs.org.uk/disease/onion-downy-mildew'],
} satisfies Problem;
