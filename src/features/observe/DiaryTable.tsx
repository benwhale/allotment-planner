import { useToday } from '@/app/shell';
import type { Watched } from './data';
import { diaryOf } from './diary';

/** When it flowered and was picked in the last years, side by side. */
export function DiaryTable({ one }: { one: Watched }) {
  const diary = diaryOf(one, useToday());
  if (!diary) return null;
  return (
    <table className="w-full text-left text-small">
      <caption className="mb-2 text-left text-heading">Year by year</caption>
      <thead>
        <tr className="border-b-(length:--stroke) border-rule">
          <td />
          {diary.years.map((year) => (
            <th key={year} scope="col" className="py-2 pl-3 font-semibold">
              {year}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {diary.rows.map(({ label, days }) => (
          <tr key={label}>
            <th scope="row" className="py-2 font-normal">
              {label}
            </th>
            {days.map((day, i) => (
              <td key={diary.years[i]} className="py-2 pl-3 font-semibold whitespace-nowrap">
                {day ?? 'Not noted'}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
