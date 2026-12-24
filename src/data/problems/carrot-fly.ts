import type { Problem } from '../../domain/types';

export default {
  id: 'carrot-fly',
  name: 'Carrot fly',
  kind: 'pest',
  affects: ['umbellifer'],
  activeMonths: [5, 6, 7, 8, 9, 10],
  riskWindows: [
    ['05-01', '06-30'],
    ['08-01', '09-30'],
  ],
  prevention: [
    'Cover the whole crop with insect mesh, tucked in at the edges. A low fence alone lets some in.',
    'Sow after mid May to miss the first flies, or lift before late August to miss the second.',
    'Sow thinly and thin on a still evening, because the smell of bruised leaves draws the flies.',
    'Use ground that did not grow carrots or parsnips last year.',
    'Choose a less attractive variety, such as Flyaway or Resistafly.',
  ],
  signs: 'Rusty brown tunnels in the roots, with thin creamy maggots. Leaves may turn reddish.',
  whatToDo:
    'Lift the crop, cut out the damage and use the rest soon. Do not leave damaged roots in the ground.',
  soilPersistenceYears: 1,
  sources: ['https://www.rhs.org.uk/biodiversity/carrot-fly'],
} satisfies Problem;
