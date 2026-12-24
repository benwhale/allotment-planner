import type { MapTarget, SheetAction } from '../extensions';
import { useToday } from '../shell';
import { useSheetNavigation } from './navigation';

/** Runs an action. If it fails, even before its first await, `useFailureToast` says so. */
export function useRunAction() {
  const { open } = useSheetNavigation();
  const today = useToday();
  return async (action: SheetAction, target: MapTarget): Promise<void> => {
    await action.run?.({ target, today, choose: () => open(target, action.id) });
  };
}
