import type { HarvestForecast } from '../domain/types';
import { Stamp } from './Stamp';

type Confidence = HarvestForecast['confidence'];

/** The word for how sure a forecast is, and how many of its three bars are solid. */
const LOOKS: Record<Confidence, { word: string; bars: number }> = {
  high: { word: 'Firm', bars: 3 },
  medium: { word: 'Rough estimate', bars: 2 },
  low: { word: 'Early guess', bars: 1 },
};

/** How sure a forecast is, in a word with its mark: the more bars are solid, the surer it is. */
export function SurenessStamp({ confidence }: { confidence: Confidence }) {
  const { word, bars } = LOOKS[confidence];
  return (
    <Stamp
      mark={
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4">
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x={1.5 + i * 5}
              y={9.5 - i * 4}
              width={3}
              height={5 + i * 4}
              fill={i < bars ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth={1.2}
            />
          ))}
        </svg>
      }
    >
      {word}
    </Stamp>
  );
}
