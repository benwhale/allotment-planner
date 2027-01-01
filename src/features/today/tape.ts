import { useSetting } from '@/db';
import type { TapeUnit } from '@/domain/tasks';

/** What is on the tape measure of whoever has the app in metres, or in feet. */
export const useTapeUnit = (): TapeUnit => (useSetting('lengthUnit') === 'ft' ? 'in' : 'cm');
