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
    'Kernels swell into large grey lumps that burst into black sooty dust. Plants may be stunted.',
  whatToDo: 'Cut off the lumps before they burst, and bin them. Do not compost any of the plant.',
  soilPersistenceYears: 4,
  sources: ['https://www.rhs.org.uk/disease/smuts'],
} satisfies Problem;
