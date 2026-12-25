import { Bug, CloudFog, type LucideIcon, SunMedium, Wind } from 'lucide-react';
import { useNavigate } from 'react-router';
import { saved, useSaving } from '@/app/shell';
import { decisionKeys, putOffUntil } from '@/domain/problems';
import { formatDay } from '@/domain/reasons';
import type { Alert } from '@/domain/types';
import { Button } from '@/ui/Button';
import { More } from '@/ui/More';
import { Notice } from '@/ui/Notice';
import { useWarnings, type Warnings } from './data';
import { decide } from './writes';

const icons: Record<Alert['kind'], LucideIcon> = {
  blight: CloudFog,
  'dry-spell': SunMedium,
  frost: CloudFog,
  heat: SunMedium,
  'pest-window': Bug,
  wind: Wind,
};

/** More than this at once is a wall of text, on a screen that is there for the day's jobs. */
const MOST_SHOWN = 2;

/** What to look out for on the plot. A frost has a card of its own. */
export function AlertsCard() {
  const warnings = useWarnings();
  if (!warnings || warnings.alerts.length === 0) return null;
  const list = warnings.alerts.map((one) => (
    <Warning key={one.alert.key} {...one} warnings={warnings} />
  ));
  const more = list.length - MOST_SHOWN;
  return (
    <>
      {list.slice(0, MOST_SHOWN)}
      {more > 0 && (
        <More label={more === 1 ? 'One more warning' : `${more} more warnings`}>
          {list.slice(MOST_SHOWN)}
        </More>
      )}
    </>
  );
}

function doneLabel({ kind, key }: Alert): string {
  if (kind === 'blight') return 'I’ve looked';
  if (kind !== 'pest-window') return 'Got it';
  return key.startsWith('alert:cover') ? 'It’s covered' : 'It’s off';
}

function Warning({
  alert,
  plants,
  why,
  meshedBedIds,
  warnings: { today, taskStates },
}: Warnings['alerts'][number] & { warnings: Warnings }) {
  const navigate = useNavigate();
  const [isSaving, saveOnce, letAgain] = useSaving();
  const { title, whatToDo, to, problemId } = alert;
  const settle = (said: string, decision: Parameters<typeof decide>[2]) =>
    saveOnce(async () => {
      const uncovered = decision.state === 'done' ? { bedIds: meshedBedIds, date: today } : null;
      await saved(said, decide(said, decisionKeys(alert), decision, taskStates, uncovered));
      letAgain();
    });
  const until = putOffUntil(alert, today);
  return (
    <Notice
      icon={icons[alert.kind]}
      title={title}
      action={
        <div className="flex flex-wrap items-center gap-y-2">
          <Button
            variant="secondary"
            disabled={isSaving}
            onClick={() => settle(`${title}: dealt with`, { state: 'done', doneAt: today })}
          >
            {doneLabel(alert)}
          </Button>
          <Button
            variant="quiet"
            className="px-2!"
            disabled={isSaving}
            onClick={() => settle(`Put off until ${formatDay(until)}`, { state: 'snoozed', until })}
          >
            Later
          </Button>
          <Button
            variant="quiet"
            className="px-2!"
            disabled={isSaving}
            onClick={() => settle(`${title}: not this year`, { state: 'dismissed' })}
          >
            Not this year
          </Button>
          {alert.kind === 'blight' && problemId && (
            <Button
              variant="quiet"
              className="-ml-2 px-2!"
              onClick={() => navigate(`/problems/${encodeURIComponent(problemId)}`)}
            >
              How to tell it
            </Button>
          )}
        </div>
      }
    >
      <p>
        {plants} {whatToDo}
      </p>
      <p className="mt-2 text-small">
        {why}
        {/* A cover says itself how long it stays on. */}
        {alert.kind !== 'pest-window' && ` Applies until ${formatDay(to)}.`}
      </p>
    </Notice>
  );
}
