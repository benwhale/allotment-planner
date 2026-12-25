import { useState } from 'react';
import { useToday } from '@/app/shell';
import { useRowsWhere } from '@/db';
import { addDays } from '@/domain/dates';
import type { Bed, Plot } from '@/domain/types';
import { wateringWords } from '@/domain/water';
import { usePlotWater } from '@/services/water';
import { List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { dayWords } from '../day-words';
import { WateringForm } from './WateringForm';

/** Older ones no longer say anything about the bed. */
const DAYS_LISTED = 14;

/** The last waterings, newest first. Each opens to be changed. */
export function Waterings({ bed, plot }: { bed: Bed; plot: Plot }) {
  const today = useToday();
  const events = useRowsWhere('wateringEvents', 'bedId', bed.id);
  const { butts } = usePlotWater();
  const [openId, setOpenId] = useState<string | null>(null);
  const recent = (events ?? [])
    .filter((e) => e.date > addDays(today, -DAYS_LISTED))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const open = events?.find((e) => e.id === openId);
  if (recent.length === 0) return null;
  return (
    <div>
      <h4 className="text-small font-semibold">Logged in the last fortnight</h4>
      <List label="Waterings">
        {recent.map((event) => (
          <ListRow
            key={event.id}
            title={`Watered ${dayWords(event.date, today)}`}
            detail={wateringWords(event, plot.defaults, butts.get(event.sourceButtId ?? ''))}
            onSelect={() => setOpenId(event.id)}
          />
        ))}
      </List>
      <Dialog
        open={open !== undefined}
        onClose={() => setOpenId(null)}
        title={open ? `Watered ${dayWords(open.date, today)}` : ''}
      >
        {open && (
          <WateringForm
            key={open.id}
            bed={bed}
            plot={plot}
            event={open}
            onLogged={(e) => setOpenId(e.id)}
            onRemoved={() => setOpenId(null)}
          />
        )}
      </Dialog>
    </div>
  );
}
