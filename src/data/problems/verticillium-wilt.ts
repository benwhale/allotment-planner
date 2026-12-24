import type { Problem } from '../../domain/types';

export default {
  id: 'verticillium-wilt',
  name: 'Verticillium wilt',
  kind: 'disease',
  affects: ['aubergine', 'strawberry', 'tomato', 'tomato-greenhouse'],
  activeMonths: [5, 6, 7, 8, 9],
  prevention: [
    'Do not plant strawberries where potatoes, tomatoes or strawberries grew in recent years.',
    'Buy certified plants.',
    'Keep down weeds, which carry it.',
  ],
  signs:
    'Outer leaves wilt and turn brown on warm days, though the soil is moist. Often only one side of the plant is affected.',
  whatToDo: 'Lift the plant with its roots and bin it. Keep that soil out of other beds.',
  soilPersistenceYears: 15,
  sources: ['https://www.rhs.org.uk/disease/verticillium-wilt'],
} satisfies Problem;
