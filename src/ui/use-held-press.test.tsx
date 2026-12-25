import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useHeldPress } from './use-held-press';

/** A week back at each press, down to the first one. */
function Weeks({ from = 20 }: { from?: number }) {
  const [week, setWeek] = useState(from);
  const back = week > 1 ? () => setWeek(week - 1) : undefined;
  return (
    <button type="button" disabled={!back} {...useHeldPress(back)}>
      {week}
    </button>
  );
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const button = () => screen.getByRole('button');
/** In short stretches, since a page draws itself between two steps. */
const wait = (ms: number) => {
  for (let left = ms; left > 0; left -= 50) {
    act(() => void vi.advanceTimersByTime(Math.min(50, left)));
  }
};
/** A browser sends a click after a press, however long that was. A key sends one by itself. */
const release = () => {
  fireEvent.pointerUp(button());
  fireEvent.click(button(), { detail: 1 });
};

it('takes one step for a tap, and one for a key', () => {
  render(<Weeks />);
  fireEvent.pointerDown(button());
  wait(150);
  release();
  expect(button().textContent).toBe('19');
  fireEvent.click(button(), { detail: 0 });
  expect(button().textContent).toBe('18');
  wait(5000);
  expect(button().textContent).toBe('18');
});

it('goes on while it is held, and the end of that is not one more step', () => {
  render(<Weeks />);
  fireEvent.pointerDown(button());
  wait(399);
  expect(button().textContent).toBe('20');
  wait(1);
  expect(button().textContent).toBe('19');
  wait(1000);
  expect(button().textContent).toBe('14');
  release();
  wait(1000);
  expect(button().textContent).toBe('14');
  // The next tap counts again, and so does a key after a long press.
  fireEvent.pointerDown(button());
  release();
  fireEvent.click(button(), { detail: 0 });
  expect(button().textContent).toBe('12');
});

it('stops at the end, and when the finger slides off', () => {
  render(<Weeks from={3} />);
  fireEvent.pointerDown(button());
  wait(5000);
  expect(button().textContent).toBe('1');
  cleanup();

  render(<Weeks />);
  fireEvent.pointerDown(button());
  wait(400);
  fireEvent.pointerLeave(button());
  wait(5000);
  expect(button().textContent).toBe('19');
});

it('does not go on once it has gone from the page', () => {
  const { unmount } = render(<Weeks />);
  fireEvent.pointerDown(button());
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
