import { TriangleAlert } from 'lucide-react';
import { Stamp } from '@/ui/Stamp';
import type { Caution } from '../model/want';

/** What to know about a time that does not suit a crop. It never stops anyone. */
export function CautionStamp({ title, detail }: Caution) {
  return (
    <Stamp tone="soon" icon={TriangleAlert} detail={detail}>
      {title}.
    </Stamp>
  );
}
