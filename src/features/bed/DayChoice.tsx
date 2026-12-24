import { useState } from 'react';
import { addDays } from '@/domain/dates';
import type { ISODate } from '@/domain/types';
import { TextField } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

/** The day something was done: today, yesterday, or any day before. */
export function DayChoice({
  date,
  today,
  onChange,
}: {
  date: ISODate;
  today: ISODate;
  onChange: (date: ISODate) => void;
}) {
  const yesterday = addDays(today, -1);
  const [isOther, setIsOther] = useState(date !== today && date !== yesterday);
  const value = isOther ? 'other' : date === today ? 'today' : 'yesterday';
  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl
        label="Day"
        showLabel
        value={value}
        options={[
          { value: 'today', label: 'Today' },
          { value: 'yesterday', label: 'Yesterday' },
          { value: 'other', label: 'Another day' },
        ]}
        onChange={(day) => {
          setIsOther(day === 'other');
          if (day !== 'other') onChange(day === 'today' ? today : yesterday);
        }}
      />
      {isOther && (
        <TextField
          label="Date"
          type="date"
          value={date}
          max={today}
          onChange={(e) => {
            const to = e.target.value;
            if (to && to <= today) onChange(to);
          }}
        />
      )}
    </div>
  );
}
