import type { Problem } from '../../domain/types';

export default {
  id: 'carrot-fly',
  name: 'Carrot fly',
  kind: 'pest',
  affects: ['umbellifer'],
  activeMonths: [5, 6, 7, 8, 9, 10],
  riskWindows: [['05-01', '10-31']],
  prevention: [
    'Cover the whole crop with insect mesh, tucked in at the edges. A low fence alone lets some in.',
    'Leave the mesh on all summer. The second flies are about from mid July, soon after the first.',
    'Sow after mid May to miss the first flies, or lift before late August to miss the second.',
    'Sow thinly and thin on a still evening, because the smell of bruised leaves draws the flies.',
    'Use ground that did not grow carrots or parsnips last year.',
    'Choose a less attractive variety, such as Flyaway or Resistafly.',
  ],
  signs: 'Rusty brown tunnels in the roots, with thin creamy maggots. Leaves may turn reddish.',
  whatToDo:
    'Lift the crop, cut out the damage and use the rest soon. Do not leave damaged roots in the ground.',
  soilPersistenceYears: 1,
  sources: [
    'https://www.rhs.org.uk/biodiversity/carrot-fly',
    'https://potatoes.ahdb.org.uk/knowledge-library/pest-insects-carrot-apiaceous-crops-carrot-fly',
    'https://warwick.ac.uk/fac/sci/lifesci/wcc/research/croppests/updates/pestactivity2026/',
  ],
} satisfies Problem;
