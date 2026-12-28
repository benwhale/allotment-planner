import { Eye } from 'lucide-react';
import type { PlantingSection, SheetAction, SheetSection, TodayCard } from '@/app/extensions';
import { ObserveAction } from './ObserveAction';
import { TreePeek, WatchPlanting, WatchTree } from './Sections';
import { AdjustmentsCard, QuestionsCard } from './TodayCards';

export const sheetActions: SheetAction[] = [
  {
    id: 'observe',
    // Before 'Condition', which is looked at less often.
    order: 30,
    appliesTo: ['bed', 'tree'],
    label: 'Observe',
    icon: Eye,
    Component: ObserveAction,
    log: { order: 70, label: 'How it’s doing' },
    isMinor: true,
  },
];

export const sheetSections: SheetSection[] = [
  {
    id: 'watch',
    order: 5,
    appliesTo: 'tree',
    title: 'Blossom and fruit',
    Component: WatchTree,
    Peek: TreePeek,
  },
];

export const plantingSections: PlantingSection[] = [
  { id: 'watch', order: 10, Component: WatchPlanting },
];

export const todayCards: TodayCard[] = [
  { id: 'plan-changes', order: 35, Component: AdjustmentsCard },
  { id: 'questions', order: 52, Component: QuestionsCard },
];
