import type { TodayCard } from '@/app/extensions';
import { AlertsCard } from './alerts/AlertsCard';

export const todayCards: TodayCard[] = [{ id: 'alerts', order: 15, Component: AlertsCard }];
