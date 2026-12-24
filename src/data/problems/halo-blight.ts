import type { Problem } from '../../domain/types';

export default {
  id: 'halo-blight',
  name: 'Halo blight',
  kind: 'disease',
  affects: ['climbing-french-bean', 'dwarf-french-bean', 'runner-bean'],
  activeMonths: [6, 7, 8, 9],
  trigger: 'wet-mild',
  prevention: [
    'Buy fresh seed, and never save it from marked plants.',
    'Grow French beans in a different bed next year.',
    'Choose resistant varieties.',
  ],
  signs:
    'Small dark spots on bean leaves, each with a wide yellow ring, and greasy patches on the pods.',
  whatToDo:
    'Pull up and bin badly marked plants. Do not touch the others while they are wet, and water the soil and not the leaves.',
  soilPersistenceYears: 2,
  sources: [
    'https://extension.usu.edu/vegetableguide/legumes/halo-blight.php',
    'https://www.rhs.org.uk/vegetables/runner-beans/grow-your-own',
  ],
} satisfies Problem;
