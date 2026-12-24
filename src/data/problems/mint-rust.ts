import type { Problem } from '../../domain/types';

export default {
  id: 'mint-rust',
  name: 'Mint rust',
  kind: 'disease',
  affects: ['mint', 'oregano'],
  activeMonths: [4, 5, 6, 7, 8, 9, 10],
  prevention: [
    'Grow mint in a pot, so that rust cannot settle in the soil.',
    'Cut it hard back after flowering and clear the dead stems.',
  ],
  signs:
    'Pale twisted shoots in spring, then orange, yellow and black dusty spots under the leaves.',
  whatToDo:
    'Dig the clump out with every bit of root and bin it, if you can before the spots turn black, which is when it gets into the soil. Start again with a new plant somewhere else.',
  soilPersistenceYears: 3,
  sources: ['https://www.rhs.org.uk/disease/mint-rust'],
} satisfies Problem;
