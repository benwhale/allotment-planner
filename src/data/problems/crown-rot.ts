import type { Problem } from '../../domain/types';

export default {
  id: 'crown-rot',
  name: 'Crown and root rot',
  kind: 'disease',
  affects: ['asparagus', 'autumn-raspberry', 'rhubarb', 'summer-raspberry', 'strawberry'],
  activeMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  trigger: 'wet-mild',
  prevention: [
    'Do not plant where water stands in winter. Use a raised bed or a ridge.',
    'Keep mulch off the crown itself.',
    'Buy healthy certified plants.',
  ],
  signs: 'New shoots are thin, yellow or missing, and the crown is soft and brown inside.',
  whatToDo:
    'Dig the plant out with the soil round it and bin it. Start again with new plants in another bed.',
  soilPersistenceYears: 5,
  sources: [
    'https://www.rhs.org.uk/disease/phytophthora-root-rot',
    'https://www.rhs.org.uk/fruit/rhubarb/grow-your-own',
  ],
} satisfies Problem;
