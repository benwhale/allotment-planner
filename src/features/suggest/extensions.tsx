/** What could go where: for one bed in its sheet, for the whole plot in Plan, and now on Today. */
import type { PlantingSection, PlanView, SheetSection, TodayCard } from '@/app/extensions';
import { keptFor } from '@/domain/grow-list/beds';
import { GapsCard, GapsLine } from './components/GapsCard';
import { GapsView } from './components/GapsView';
import { IdeasSection } from './components/IdeasSection';
import { InItsPlace } from './components/InItsPlace';

export const sheetSections: SheetSection[] = [
  {
    id: 'ideas',
    order: 15,
    appliesTo: 'bed',
    onlyIf: (record) => 'use' in record && keptFor(record, []) === 'any',
    title: 'What could go here?',
    Component: IdeasSection,
  },
];

export const planViews: PlanView[] = [
  {
    id: 'gaps',
    label: 'Free ground',
    order: 45,
    under: 'year',
    detail: 'Where there is room for more, and what would fit',
    Component: GapsView,
  },
];

export const todayCards: TodayCard[] = [
  { id: 'gaps', order: 62, Component: GapsCard, Line: GapsLine },
];

export const plantingSections: PlantingSection[] = [
  // After what can be done there in one tap.
  { id: 'place', order: 15, Component: InItsPlace },
];
