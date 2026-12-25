import { CalendarDays } from 'lucide-react';
import { useToday, useToolSwitch } from '@/app/shell';
import { yearOf } from '@/domain/dates';
import { useMapStore } from '@/map';
import { IconButton } from '@/ui/Button';
import { MonthStrip } from '@/ui/MonthStrip';
import { useShownDate } from '../data';
import { DATE_TOOL, useFrostBands } from './data';
import { usePacedDays } from './paced-days';
import { dayFlag, daySpoken } from './words';

/**
 * The year under the plot, with its flag on today until somebody wants to see another day. In the
 * title bar beside a panel there is only room for a button, and for the strip once that is pressed.
 */
export function DateStrip() {
  const today = useToday();
  const date = useShownDate();
  const isOn = useMapStore((s) => s.mode === 'date');
  const { switchOn } = useToolSwitch(DATE_TOOL);
  const { showNow, showSoon } = usePacedDays(today);
  const frost = useFrostBands(yearOf(date));
  return (
    <>
      <MonthStrip
        label="Date shown on the plot"
        date={date}
        today={today}
        flagOn={(day) => dayFlag(day, today)}
        spoken={daySpoken(date, today)}
        frost={frost}
        onChange={(day, isMoving) => {
          if (!isOn) switchOn();
          if (isOn && isMoving) showSoon(day);
          else showNow(day);
        }}
        onOpen={isOn ? undefined : switchOn}
        className={isOn ? undefined : 'beside:@max-[28rem]/bar:hidden'}
      />
      {!isOn && (
        <IconButton
          raised
          icon={CalendarDays}
          label="Show another date"
          word="Date"
          onClick={switchOn}
          className="below:hidden beside:@min-[28rem]/bar:hidden"
        />
      )}
    </>
  );
}
