import type { Problem } from '../../domain/types';

export default {
  id: 'leek-rust',
  name: 'Leek rust',
  kind: 'disease',
  affects: ['chives', 'garlic', 'leek', 'onion', 'shallot', 'spring-onion'],
  activeMonths: [7, 8, 9, 10, 11],
  trigger: 'wet-mild',
  prevention: [
    'Space plants well.',
    'Go easy on nitrogen, and add potash if the soil is short of it.',
    'Choose a variety that resists it, such as Oarsman.',
    'Clear old plants before new ones go in.',
  ],
  signs: 'Bright orange dusty spots and streaks on the leaves.',
  whatToDo:
    'Take off the worst leaves. New growth in cooler weather is usually clean, and the stems are fine to eat.',
  sources: [
    'https://www.rhs.org.uk/disease/leek-rust',
    'https://www.rhs.org.uk/vegetables/leeks/grow-your-own',
  ],
} satisfies Problem;
