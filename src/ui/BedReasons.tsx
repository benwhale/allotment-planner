import { RotateCcw, TriangleAlert } from 'lucide-react';
import type { BedChoice } from '../domain/grow-list/beds';
import { Stamp } from './Stamp';

/**
 * Why a bed suits a crop or not: what is free in it then, what speaks for it, and a stamp for
 * everything that speaks against it. For the detail of a row.
 */
export function BedReasons({
  choice: { roomWords, goodWords, noteWords, warnings },
}: {
  choice: Pick<BedChoice, 'roomWords' | 'goodWords' | 'noteWords' | 'warnings'>;
}) {
  return (
    <>
      {[roomWords, ...goodWords, noteWords].filter(Boolean).join(' ')}
      {warnings.map(({ id, level, title, detail }) => (
        <span key={id} className="mt-1 block">
          <Stamp
            tone={level === 'avoid' ? 'today' : 'soon'}
            icon={id === 'rotation' ? RotateCcw : TriangleAlert}
            detail={detail}
          >
            {title}.
          </Stamp>
        </span>
      ))}
    </>
  );
}
