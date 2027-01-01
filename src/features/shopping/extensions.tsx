/** What the plan needs besides seed, as a page of My year. */
import type { PlanView } from '@/app/extensions';
import { ShoppingView } from './ShoppingView';

export const planViews: PlanView[] = [
  {
    id: 'shopping',
    label: 'What to buy',
    order: 48,
    under: 'year',
    detail: 'Compost, covers, canes, plants and boards',
    Component: ShoppingView,
  },
];
