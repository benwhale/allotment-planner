import { Bug, CloudFog, type LucideIcon, SunMedium, Wind } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { saved, useSaving } from '@/app/shell';
import { decisionKeys, putOffUntil } from '@/domain/problems';
import { formatDay } from '@/domain/reasons';
import type { Alert } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { More } from '@/ui/More';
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

/** More than this at once is a wall, on a screen that is there for the day's jobs. */
const MOST_SHOWN = 2;

/** What to look out for on the plot. A frost has a card of its own. */
export function AlertsCard() {
  const warnings = useWarnings();
  if (!warnings || warnings.alerts.length === 0) return null;
  const list = (label: string, alerts: Warnings['alerts']) => (
    <List label={label}>
      {alerts.map((one) => (
        <Warning key={one.alert.key} {...one} warnings={warnings} />
      ))}
    </List>
  );
  const more = warnings.alerts.length - MOST_SHOWN;
  return (
    <Card>
      {list('Warnings', warnings.alerts.slice(0, MOST_SHOWN))}
      {more > 0 && (
        <More label={more === 1 ? 'One more warning' : `${more} more warnings`}>
          {list('More warnings', warnings.alerts.slice(MOST_SHOWN))}
        </More>
      )}
    </Card>
  );
}

function doneLabel({ kind, key }: Alert): string {
  if (kind === 'blight') return 'I’ve looked';
  if (kind !== 'pest-window') return 'Got it';
  return key.startsWith('alert:cover') ? 'It’s covered' : 'It’s off';
}

/** A row that says what and where. What to do about it, and why, is a tap away. */
function Warning({
  alert,
  plants,
  why,
  meshedBedIds,
  warnings: { today, taskStates },
}: Warnings['alerts'][number] & { warnings: Warnings }) {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, saveOnce, letAgain] = useSaving();
  const { title, whatToDo, to, problemId } = alert;
  const settle = (said: string, decision: Parameters<typeof decide>[2]) =>
    saveOnce(async () => {
      const uncovered = decision.state === 'done' ? { bedIds: meshedBedIds, date: today } : null;
      await saved(said, decide(said, decisionKeys(alert), decision, taskStates, uncovered));
      letAgain();
      setIsOpen(false);
    });
  const until = putOffUntil(alert, today);
  return (
    <>
      <ListRow
        icon={icons[alert.kind]}
        title={title}
        detail={plants}
        onSelect={() => setIsOpen(true)}
      />
      <Dialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title={title}
        actions={
          <>
            <Button
              disabled={isSaving}
              onClick={() => settle(`${title}: dealt with`, { state: 'done', doneAt: today })}
            >
              {doneLabel(alert)}
            </Button>
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="secondary"
                disabled={isSaving}
                onClick={() =>
                  settle(`Put off until ${formatDay(until)}`, { state: 'snoozed', until })
                }
              >
                Later
              </Button>
              <Button
                variant="secondary"
                disabled={isSaving}
                onClick={() => settle(`${title}: not this year`, { state: 'dismissed' })}
              >
                Not this year
              </Button>
            </div>
            {alert.kind === 'blight' && problemId && (
              <Button
                variant="quiet"
                onClick={() => navigate(`/problems/${encodeURIComponent(problemId)}`)}
              >
                How to tell it
              </Button>
            )}
          </>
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
      </Dialog>
    </>
  );
}
