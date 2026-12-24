import type { Problem } from '../../domain/types';

export default {
  id: 'sun-scorch',
  name: 'Sun scorch',
  kind: 'disorder',
  affects: [
    'tomato',
    'tomato-greenhouse',
    'sweet-pepper',
    'chilli',
    'aubergine',
    'greenhouse-cucumber',
    'outdoor-cucumber',
    'gooseberry',
    'summer-raspberry',
    'apple',
    'lettuce-hearting',
  ],
  activeMonths: [5, 6, 7, 8, 9],
  trigger: 'heat',
  prevention: [
    'Shade the greenhouse and open it early in a heatwave.',
    'Do not strip the leaves that cover the fruit.',
    'Hang fleece or netting over young plants on the hottest days, and water in the evening.',
  ],
  signs:
    'Pale papery patches on the side of the fruit that faces the sun, or bleached brown patches on leaves, after a very hot day.',
  whatToDo:
    'Pick marked fruit and cut the patch out. Leave damaged leaves on, because they shade what is below.',
  sources: ['https://extension.umd.edu/resource/sunscald-vegetables'],
} satisfies Problem;
