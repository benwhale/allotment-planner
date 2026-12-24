import type { Problem } from '../../domain/types';

export default {
  id: 'blackfly',
  name: 'Blackfly',
  kind: 'pest',
  affects: ['broad-bean', 'cherry', 'dahlia', 'globe-artichoke', 'nasturtium', 'runner-bean'],
  activeMonths: [4, 5, 6, 7, 8],
  prevention: [
    'Pinch out broad bean tips once the first pods have set.',
    'Sow broad beans in autumn or early spring, so that they flower before blackfly peaks.',
    'Grow open flowers such as calendula nearby to feed hoverflies.',
  ],
  signs:
    'Tight black clusters on the soft tips and the undersides of leaves, often with ants. Leaves curl and turn sticky.',
  whatToDo:
    'Pinch out infested tips and squash or hose off the rest. Look for ladybirds first, because they often finish the job.',
  sources: [
    'https://www.rhs.org.uk/biodiversity/blackfly',
    'https://www.rhs.org.uk/vegetables/broad-beans/grow-your-own',
  ],
} satisfies Problem;
