import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSteadyPage } from './scroll';

/** A phone in place of the browser: its size, where its page is, and what the keyboard leaves of it. */
const phone = { width: 874, height: 402, y: 0, pageHeight: 0, keyboard: 0, scale: 1 };
const viewport = Object.assign(new EventTarget(), { scale: 1, height: 0, offsetTop: 0 });

function App({ fills = false }) {
  useSteadyPage();
  return <main data-fill={fills || undefined} />;
}

function change(next: Partial<typeof phone>, ...told: EventTarget[]) {
  Object.assign(phone, next);
  viewport.height = phone.height - phone.keyboard;
  viewport.scale = phone.scale;
  for (const target of told) target.dispatchEvent(new Event('resize'));
}
/** The two steps in which iOS turns a page, and what they do to it. */
function turnUpright() {
  change({ width: 402, height: 812 }, window);
  vi.advanceTimersByTime(150);
  change({ height: 874, y: phone.y + 62 }, window);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('visualViewport', viewport);
  const root = document.documentElement;
  vi.spyOn(window, 'innerWidth', 'get').mockImplementation(() => phone.width);
  vi.spyOn(window, 'innerHeight', 'get').mockImplementation(() => phone.height);
  vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => phone.y);
  vi.spyOn(window, 'scrollTo').mockImplementation(((_: number, y: number) => {
    phone.y = y;
  }) as never);
  vi.spyOn(root, 'clientHeight', 'get').mockImplementation(() => phone.height);
  vi.spyOn(root, 'scrollHeight', 'get').mockImplementation(() =>
    Math.max(phone.pageHeight, phone.height),
  );
  change({ width: 874, height: 402, y: 0, pageHeight: 0, keyboard: 0, scale: 1 });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('puts back a page that has nowhere to scroll when the phone was turned', () => {
  render(<App />);
  turnUpright();
  vi.advanceTimersByTime(1000);
  expect(phone.y).toBe(0);
});

it('puts back a screen that fills the phone, whatever hangs out of it', () => {
  render(<App fills />);
  change({ pageHeight: 2000 });
  turnUpright();
  window.dispatchEvent(new Event('pointerdown')); // a finger that is quick to press a button
  vi.advanceTimersByTime(1000);
  expect(phone.y).toBe(0);
});

it('leaves a long page where it is, unless it was at its top', () => {
  render(<App />);
  change({ pageHeight: 3000, y: 400 });
  turnUpright();
  vi.advanceTimersByTime(1000);
  expect(phone.y).toBe(462);

  change({ width: 874, height: 402, y: 0 }, window);
  vi.advanceTimersByTime(2000);
  turnUpright();
  vi.advanceTimersByTime(1000);
  expect(phone.y).toBe(0);
});

it('lets go of a page that somebody scrolls meanwhile', () => {
  render(<App />);
  change({ pageHeight: 3000 });
  change({ width: 402, height: 874 }, window);
  vi.advanceTimersByTime(100);
  window.dispatchEvent(new Event('pointerdown'));
  change({ y: 250 });
  vi.advanceTimersByTime(1000);
  expect(phone.y).toBe(250);
});

it('leaves the page alone while the keyboard is up or it is pinched larger, and puts it back after', () => {
  render(<App fills />);
  change({ width: 402, height: 874, keyboard: 336, y: 120 }, window, viewport);
  vi.advanceTimersByTime(2000);
  expect(phone.y).toBe(120);
  change({ keyboard: 0 }, viewport);
  vi.advanceTimersByTime(1000);
  expect(phone.y).toBe(0);

  change({ scale: 2, y: 90 }, viewport);
  vi.advanceTimersByTime(1000);
  expect(phone.y).toBe(90);
});
