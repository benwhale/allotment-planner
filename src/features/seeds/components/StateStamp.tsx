import { FlaskConical, Hourglass, type LucideIcon, RefreshCw, Sprout } from 'lucide-react';
import type { Judgement, PacketState } from '@/domain/seeds';
import type { ISODate } from '@/domain/types';
import { Stamp, type StampTone } from '@/ui/Stamp';
import { stateWords } from '../model/words';

/** The two that ask for something are solid. Red is kept for today and for problems. */
const LOOKS: Record<PacketState, { tone: StampTone; icon: LucideIcon }> = {
  good: { tone: 'quiet', icon: Sprout },
  'use-this-year': { tone: 'quiet', icon: Hourglass },
  'test-first': { tone: 'soon', icon: FlaskConical },
  replace: { tone: 'soon', icon: RefreshCw },
};

/** How good the contents of a packet still are, in a word with its mark. */
export function StateStamp({
  judged,
  today,
  inColumn,
}: {
  judged: Pick<Judgement, 'state' | 'nextUse'>;
  today: ISODate;
  inColumn?: boolean;
}) {
  return (
    <Stamp {...LOOKS[judged.state]} inColumn={inColumn}>
      {stateWords(judged, today)}
    </Stamp>
  );
}
