import type { Problem } from '../../domain/types';

export default {
  id: 'currant-blister-aphid',
  name: 'Currant blister aphid',
  kind: 'pest',
  affects: ['redcurrant', 'blackcurrant'],
  activeMonths: [4, 5, 6, 7],
  prevention: [
    'Look under the leaves from late April and squash small groups.',
    'Grow open flowers nearby for hoverflies and ladybirds.',
  ],
  signs: 'Leaves puckered into red or yellow blisters, with pale yellow insects underneath.',
  whatToDo:
    'Leave it. It looks bad, but the insects move away by midsummer and the bush crops as usual.',
  sources: ['https://www.rhs.org.uk/biodiversity/currant-blister-aphid'],
} satisfies Problem;
