import type { Problem } from '../../domain/types';

export default {
  id: 'cabbage-root-fly',
  name: 'Cabbage root fly',
  kind: 'pest',
  affects: ['brassica'],
  activeMonths: [4, 5, 6, 7, 8, 9],
  riskWindows: [['04-15', '09-30']],
  prevention: [
    'Fit a collar about 15 cm across round each stem when you plant out.',
    'Or cover with insect mesh from planting, on ground that did not grow brassicas last year.',
    'Raise plants in modules, so that they grow away fast.',
  ],
  signs:
    'New plants turn bluish, wilt on warm days and pull up easily, with white maggots on the roots. Tunnels in radishes, turnips and swedes.',
  whatToDo:
    'Pull up and bin the worst plants. Draw soil up round the others and keep them watered, so that they can grow new roots.',
  soilPersistenceYears: 1,
  sources: ['https://www.rhs.org.uk/biodiversity/cabbage-root-fly'],
} satisfies Problem;
