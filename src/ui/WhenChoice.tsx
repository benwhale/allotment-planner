import { useState } from 'react';
import type { ISODate } from '@/domain/types';
import { Chip } from './Chip';
import { TextField } from './Fields';

export interface WhenOption {
  id: string;
  /** 'Today', 'About mid Apr', 'Can’t remember'. */
  label: string;
  date: ISODate;
  /** The date is only about right. */
  isRough: boolean;
}

const EXACT = 'exact';

/**
 * Roughly when something was done, in one tap, or on a day that the user knows. Nothing is chosen
 * until they do.
 */
export function WhenChoice({
  label,
  options,
  value,
  today,
  error,
  onChange,
}: {
  label: string;
  options: readonly WhenOption[];
  value: WhenOption | undefined;
  today: ISODate;
  /** What is wrong with the day that was chosen. */
  error?: string | undefined;
  onChange: (value: WhenOption | undefined) => void;
}) {
  const [typed, setTyped] = useState<ISODate | ''>('');
  const [isExact, setExact] = useState(value?.id === EXACT);
  const say = (date: ISODate | '') => {
    setTyped(date);
    const isGood = date !== '' && date <= today;
    onChange(isGood ? { id: EXACT, label: '', date, isRough: false } : undefined);
  };
  const problem = typed > today ? 'That day is still to come.' : error;
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-small font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip
            key={option.id}
            selected={!isExact && value?.id === option.id}
            onClick={() => {
              setExact(false);
              onChange(option);
            }}
          >
            {option.label}
          </Chip>
        ))}
        <Chip
          selected={isExact}
          onClick={() => {
            setExact(true);
            say(typed);
          }}
        >
          On a day I know
        </Chip>
      </div>
      {isExact ? (
        <div className="mt-3">
          <TextField
            type="date"
            label="Which day"
            max={today}
            error={problem}
            value={typed}
            onChange={(e) => say(e.target.value)}
          />
        </div>
      ) : (
        error && <p className="mt-2 text-small font-semibold">{error}</p>
      )}
    </fieldset>
  );
}
