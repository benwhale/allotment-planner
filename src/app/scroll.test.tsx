import { act, cleanup, render, waitFor } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { HashRouter, type NavigateFunction, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScrollPlace } from './scroll';

/** A page in place of the browser's: how far down it is, and how far down it can go. */
let place = 0;
let furthest = 1000;
let resized: () => void = () => {};
let navigate: NavigateFunction;
/** How far down each page was when it was about to be painted for the first time. */
let painted: [page: string, place: number][];

function Page() {
  navigate = useNavigate();
  useScrollPlace(useLocation().pathname);
  return null;
}

/** Its layout effects run after those of the page inside it, and before anything is painted. */
function Screen() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    painted.push([pathname, place]);
  }, [pathname]);
  return <Page />;
}

const scroll = (y: number) => {
  place = Math.min(y, furthest);
  window.dispatchEvent(new Event('scroll'));
};
const go = (to: string, replace = false) => act(async () => navigate(to, { replace }));
/** Somebody types an address or follows a link from elsewhere, which leaves no key in the history. */
const follow = (address: string) =>
  act(async () => {
    window.history.pushState(null, '', address);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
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
  painted = [];
  render(<Screen />, { wrapper: HashRouter });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('is in its place before a page is painted, so that none shows further down first', async () => {
  await go('/list');
  scroll(400);
  await go('/crop');
  await back();
  expect(painted.slice(-3)).toEqual([
    ['/list', 0],
    ['/crop', 0],
    ['/list', 400],
  ]);
});

it('starts a new page at its top, and goes back to where the last was left', async () => {
  await go('/list');
  scroll(400);
  await go('/crop');
  expect(place).toBe(0);
  await back();
  expect(place).toBe(400);
});

describe('an address that names a part of the page', () => {
  /** Where the part is. It moves down when something above it has been read. */
  let at = 0;
  const part = Object.assign(document.createElement('div'), { id: 'backup' });
  part.scrollIntoView = () => scroll(at);
  beforeEach(() => {
    at = 300;
    document.body.append(part);
  });
  afterEach(() => part.remove());

  it('opens there, and stays there while more of the page is being read', async () => {
    await go('/settings#backup');
    expect(painted.at(-1)).toEqual(['/settings', 300]);
    at = 500;
    resized();
    expect(place).toBe(500);
  });

  it('goes there on the page that is open already, as often as it is asked to', async () => {
    await go('/settings');
    scroll(900);
    await go('/settings#backup');
    expect(place).toBe(300);
    scroll(900);
    await go('/settings#backup');
    expect(place).toBe(300);
  });

  it('is found too when the address comes from outside while the app is open', async () => {
    await follow('#/crop');
    scroll(400);
    await follow('#/settings#backup');
    expect(place).toBe(300);
    scroll(900);
    await follow('#/settings#weather'); // another part, which is not there
    expect(place).toBe(0);
    scroll(900);
    await follow('#/list');
    expect(place).toBe(0);
  });

  it('is left behind on the way back', async () => {
    await go('/settings');
    scroll(900);
    await go('/settings#backup');
    await back();
    expect(place).toBe(900);
  });

  it('opens at the top when there is no such part', async () => {
    await go('/list');
    scroll(400);
    await go('/settings#gone');
    expect(place).toBe(0);
  });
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
