import { act, cleanup, render, waitFor } from '@testing-library/react';
import { HashRouter, type NavigateFunction, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useScrollPlace } from './scroll';

/** A page in place of the browser's: how far down it is, and how far down it can go. */
let place = 0;
let furthest = 1000;
let resized: () => void = () => {};
let navigate: NavigateFunction;

function Page() {
  navigate = useNavigate();
  useScrollPlace(useLocation().pathname);
  return null;
}

const scroll = (y: number) => {
  place = Math.min(y, furthest);
  window.dispatchEvent(new Event('scroll'));
};
const go = (to: string, replace = false) => act(async () => navigate(to, { replace }));
const back = async () => {
  const from = window.location.hash;
  await act(async () => navigate(-1));
  await waitFor(() => expect(window.location.hash).not.toBe(from));
};

beforeEach(() => {
  place = 0;
  furthest = 1000;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {
        resized = () => {};
      }
    },
  );
  vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => place);
  vi.spyOn(window, 'scrollTo').mockImplementation(((_: number, y: number) => scroll(y)) as never);
  render(<Page />, { wrapper: HashRouter });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('starts a new page at its top, and goes back to where the last was left', async () => {
  await go('/list');
  scroll(400);
  await go('/crop');
  expect(place).toBe(0);
  await back();
  expect(place).toBe(400);
});

it('knows the place of a page that got a new address without moving', async () => {
  await go('/list');
  scroll(400);
  await go('/list?show=fruit', true);
  expect(place).toBe(400);
  await go('/crop');
  await back();
  expect(place).toBe(400);
});

it('waits for a page that is still being read', async () => {
  await go('/list');
  scroll(400);
  await go('/crop');
  furthest = 50;
  await back();
  expect(place).toBe(50);
  furthest = 1000;
  resized();
  expect(place).toBe(400);
});

it('holds the place while more of the page is being read', async () => {
  await go('/list');
  scroll(400);
  await go('/crop');
  await back();
  expect(place).toBe(400);
  // Something above grows. The browser keeps what is on the screen, which is not what was there.
  scroll(687);
  resized();
  expect(place).toBe(400);
});

it('leaves the page alone once the user moves it', async () => {
  await go('/list');
  scroll(400);
  await go('/crop');
  furthest = 50;
  await back();
  window.dispatchEvent(new Event('wheel'));
  scroll(20);
  furthest = 1000;
  resized();
  expect(place).toBe(20);
});
