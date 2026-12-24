import type { Problem } from '../../domain/types';

export default {
  id: 'honey-fungus',
  name: 'Honey fungus',
  kind: 'disease',
  affects: [
    'apple',
    'pear',
    'plum',
    'cherry',
    'blackcurrant',
    'redcurrant',
    'gooseberry',
    'summer-raspberry',
    'autumn-raspberry',
    'blackberry',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'Take out old stumps and dead roots, which feed it.',
    'Water and mulch young trees, because weak ones go first.',
  ],
  signs:
    'A tree or bush dies back or fails to leaf up. White growth that smells of mushrooms under the bark at the base, and black cords like bootlaces in the soil.',
  whatToDo:
    'Dig out the plant with all the root you can find, and burn or bin it. Leave the spot free of trees and bushes for a year or more.',
  sources: ['https://www.rhs.org.uk/disease/honey-fungus'],
} satisfies Problem;
