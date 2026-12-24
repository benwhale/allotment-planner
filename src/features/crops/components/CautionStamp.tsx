import { TriangleAlert } from 'lucide-react';
import type { Caution } from '@/domain/grow-list/words';
import { Stamp } from '@/ui/Stamp';

/** What to know about a time that does not suit a crop. It never stops anyone. */
export function CautionStamp({ title, detail }: Caution) {
  return (
    <Stamp tone="soon" icon={TriangleAlert} detail={detail}>
      {title}.
    </Stamp>
  );
}
