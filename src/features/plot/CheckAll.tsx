import { CircleHelp } from 'lucide-react';
import { confirmAll, unchecked, useSaving } from '@/app/shell';
import type { Layout } from '@/db';
import { isForLooking, useMapStore } from '@/map';
import { Button } from '@/ui/Button';

/**
 * One button for all the question marks on the map. A low screen has no height to spare for it, and
 * the sheet of each thing with a question mark offers the same.
 */
export function CheckAll({
  layout,
  onDone,
}: {
  layout: Layout;
  /** It is gone then, and the focus with it. */
  onDone: () => void;
}) {
  const isLooking = useMapStore(isForLooking);
  const [isSaving, saveOnce, letAgain] = useSaving();
  const all = unchecked(layout);
  if (all.length === 0 || !isLooking) return null;
  const confirm = async () => {
    await confirmAll(all);
    letAgain();
    onDone();
  };
  return (
    <div className="flex items-center gap-2 border-b-(length:--stroke) border-rule px-4 py-1 [@media(max-height:44rem)]:hidden">
      <CircleHelp aria-hidden className="size-6 shrink-0" />
      <p className="min-w-0 flex-1 font-semibold">{all.length} to check</p>
      <Button
        variant="quiet"
        className="-mr-4"
        disabled={isSaving}
        onClick={() => saveOnce(confirm)}
      >
        They’re all right
      </Button>
    </div>
  );
}
