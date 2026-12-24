import type { Problem } from '../../domain/types';

export default {
  id: 'rabbits',
  name: 'Rabbits',
  kind: 'pest',
  affects: [
    'brassica',
    'legume',
    'umbellifer',
    'chenopod',
    'lettuce-hearting',
    'lettuce-loose-leaf',
    'strawberry',
    'apple',
    'pear',
    'plum',
    'cherry',
    'sunflower',
  ],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  prevention: [
    'Fence with 2.5 cm wire mesh at least 1.2 m high. Sink the bottom 30 cm and bend it outwards.',
    'Or put a netting fence 90 cm high round a single bed while the plants are young.',
    'Put a guard round the trunk of each young tree.',
  ],
  signs:
    'Leaves and shoots eaten low down, often a whole row in a night, with small round droppings. Bark gnawed at the foot of young trees in winter.',
  whatToDo:
    'Cover what is left with netting pegged down on every side. Most leafy plants grow back if the middle is whole.',
  sources: ['https://www.rhs.org.uk/biodiversity/rabbits'],
} satisfies Problem;
