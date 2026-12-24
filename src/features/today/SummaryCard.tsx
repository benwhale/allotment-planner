import { leadSentence } from '@/domain/tasks';
import { useDay } from './day';

/** The five-second answer: what the day comes to, in a sentence or two. */
export function SummaryCard() {
  const { agenda, thirsty, today } = useDay();
  return <p className="text-lead text-pretty">{leadSentence(agenda, thirsty.length, today)}</p>;
}
