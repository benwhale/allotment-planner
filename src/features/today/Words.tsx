import type { RowWords } from '@/domain/tasks';

/** 'Carrots in Bed 5, by Sat 20 Jun. To about 5 cm apart.' The place is what to look for. */
export function Words({ where, when, why }: RowWords) {
  const whenFirst = when.charAt(0).toUpperCase() + when.slice(1);
  return (
    <>
      {where ? (
        <>
          <span className="font-semibold text-ink">{where}</span>, {when}.
        </>
      ) : (
        `${whenFirst}.`
      )}{' '}
      {why}
    </>
  );
}
