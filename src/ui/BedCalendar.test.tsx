import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BedCalendar, type CalendarRow, type Zoom } from './BedCalendar';
import { weekStartsIn } from './year';

afterEach(cleanup);

const rows: CalendarRow[] = [
  {
    id: 'one',
    name: 'Bed 1',
    spoken: 'Leeks, early Jul to late Dec.',
    lanes: [[{ id: 'leek', name: 'Leeks', picture: <i />, from: '2027-07-01', to: '2028-02-01' }]],
  },
];
function show(zoom: Zoom, date = '2027-07-01') {
  const onDate = vi.fn();
  const onSelect = vi.fn();
  const { container } = render(
    <BedCalendar
      year={2027}
      date={date}
      today="2026-12-29"
      zoom={zoom}
      rows={rows}
      onDate={onDate}
      onSelect={onSelect}
    />,
  );
  const bar = () => container.querySelector<HTMLElement>('[data-bar]');
  const line = () => container.querySelector<HTMLElement>('[data-line]');
  return { onDate, onSelect, bar, line, container };
}

it('has a bar on the scale of the year, and a row leads to its bed', () => {
  const { bar, onSelect } = show('year');
  expect(bar()?.style.left).toBe('50%');
  expect(bar()?.style.width).toBe('50%');
  fireEvent.click(screen.getByRole('button', { name: /^Bed 1.*Leeks, early Jul/ }));
  expect(onSelect).toHaveBeenCalledWith('one');
});

it('keeps the day of the flag under the flag, however close in it is', () => {
  for (const zoom of ['year', 'quarter', 'month'] as const) {
    const { line, bar } = show(zoom);
    expect(line()?.style.left).toBe('50%');
    expect(bar()?.style.left).toBe('50%');
    cleanup();
  }
  // Before the crop goes in there is nothing of it to see from close by.
  expect(show('month', '2027-02-01').bar()).toBeNull();
});

it('is pulled to the side by a finger, which then opens no bed', () => {
  const { onDate, onSelect, container } = show('quarter');
  const row = screen.getByRole('button', { name: /^Bed 1/ });
  Object.defineProperty(row.closest('ul')?.parentElement, 'clientWidth', { value: 300 });
  fireEvent.pointerDown(row, { clientX: 200, isPrimary: true, button: 0 });
  fireEvent.pointerMove(row, { clientX: 100, isPrimary: true });
  fireEvent.pointerUp(row, { clientX: 100 });
  fireEvent.click(row, { detail: 1 });
  // A third of the three months in sight.
  const [day] = onDate.mock.calls.at(-1) ?? [];
  expect(day > '2027-07-25' && day < '2027-08-25').toBe(true);
  expect(onSelect).not.toHaveBeenCalled();
  expect(container.querySelector('.touch-pan-y')).not.toBeNull();
});

it('knows the Mondays of a year', () => {
  expect(weekStartsIn(2027).slice(0, 2)).toEqual(['2027-01-04', '2027-01-11']);
  expect(weekStartsIn(2029)[0]).toBe('2029-01-01');
});
