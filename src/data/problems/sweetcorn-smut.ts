import type { Problem } from '../../domain/types';

export default {
  id: 'sweetcorn-smut',
  name: 'Sweetcorn smut',
  kind: 'disease',
  affects: ['sweetcorn'],
  activeMonths: [7, 8, 9, 10],
  prevention: [
    'Grow sweetcorn in a different bed for several years after an attack.',
    'Keep plants growing steadily with water in dry spells.',
  ],
  signs:
    'Kernels swell into large grey lumps that burst into black sooty dust. Blisters can come on the leaves and stems too, and plants may be stunted.',
  whatToDo:
    'Pull the plant up before the lumps burst, and bin or burn all of it. Do not compost it.',
  soilPersistenceYears: 4,
  sources: ['https://www.rhs.org.uk/disease/smuts'],
} satisfies Problem;
