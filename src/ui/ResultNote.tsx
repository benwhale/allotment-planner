import { Info, TriangleAlert } from 'lucide-react';
import { type CropResult, isWarning, type ResultNames, resultWords } from '@/domain/results';
import type { Variety } from '@/domain/types';
import { PlantIcon } from './icons';
import { Stamp } from './Stamp';

/** How a crop did the last time it was grown, wherever somebody may choose it again. */
export function ResultNote({
  result,
  names,
  wanted,
}: {
  result: CropResult;
  names: ResultNames;
  /** The variety that is chosen now, where one is. */
  wanted?: Variety | undefined;
}) {
  const { title, detail } = resultWords(result, names, wanted);
  const isGood = result.outcome === 'well';
  return (
    <Stamp
      tone={isWarning(result) ? 'soon' : 'quiet'}
      icon={isWarning(result) ? TriangleAlert : isGood ? PlantIcon : Info}
      detail={detail}
    >
      {title}
    </Stamp>
  );
}
