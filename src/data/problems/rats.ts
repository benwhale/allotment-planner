import type { Problem } from '../../domain/types';

export default {
  id: 'rats',
  name: 'Rats',
  kind: 'pest',
  affects: [
    'sweetcorn',
    'pumpkin',
    'winter-squash',
    'carrot',
    'parsnip',
    'beetroot',
    'potato-first-early',
    'potato-second-early',
    'potato-maincrop',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'Take away what feeds them, such as windfalls, spilt bird seed and cooked food on the compost heap.',
    'Clear clutter and long grass round the shed, where they nest.',
    'Keep stored crops and seed in lidded metal bins.',
  ],
  signs:
    'Cobs, squashes and roots gnawed, in the ground or in store. Burrows 3 to 4 cm wide near the shed or the compost heap.',
  whatToDo:
    'Throw away anything gnawed or fouled, and lift and pick the rest. Wear gloves and wash your hands afterwards, because rat urine carries an infection that gets in through cuts and the mouth.',
  sources: ['https://www.rhs.org.uk/biodiversity/rats'],
} satisfies Problem;
