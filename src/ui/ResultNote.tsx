import { Check, Info, TriangleAlert } from 'lucide-react';
import { type CropResult, isWarning, resultWords } from '@/domain/results';
import type { Variety } from '@/domain/types';
import { Stamp } from './Stamp';

/** How a crop did the last time it was grown, wherever somebody may choose it again. */
export function ResultNote({
  result,
  nameOf,
  wanted,
}: {
  result: CropResult;
  /** What the library calls a pest or disease. */
  nameOf: ((problemId: string) => string | undefined) | undefined;
  /** The variety that is chosen now, where one is. */
  wanted?: Variety | undefined;
}) {
  const { title, detail } = resultWords(result, nameOf, wanted);
  const isGood = result.outcome === 'well';
  return (
    <Stamp
      tone={isWarning(result) ? 'soon' : 'quiet'}
      icon={isWarning(result) ? TriangleAlert : isGood ? Check : Info}
      detail={detail}
    >
      {title}
    </Stamp>
  );
}
