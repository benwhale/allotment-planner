import { Info, TriangleAlert } from 'lucide-react';
import { Stamp } from '@/ui/Stamp';
import type { Advice } from '../model/advice';

const marks = {
  avoid: { tone: 'today', icon: TriangleAlert },
  caution: { tone: 'soon', icon: TriangleAlert },
  tip: { tone: 'quiet', icon: Info },
} as const;

/** What to know at the moment of choice. It never stops anyone. */
export function AdviceList({ advice }: { advice: readonly Advice[] }) {
  if (advice.length === 0) return null;
  return (
    <ul aria-label="Good to know" className="flex flex-col gap-3">
      {advice.map((one) => (
        <li key={one.id}>
          <AdviceStamp advice={one} />
        </li>
      ))}
    </ul>
  );
}

export const AdviceStamp = ({ advice: { level, title, detail } }: { advice: Advice }) => (
  <Stamp {...marks[level]} detail={detail}>
    {title}.
  </Stamp>
);
