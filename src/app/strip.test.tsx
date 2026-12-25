import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShortSheet } from '../ui/BottomSheet';
import { Mode, ModeButton } from './Mode';
import { Screen } from './Screen';
import { useSheetFloor } from './sheet/height';
import { useStrip } from './shell';
import { useShellStore } from './store';

let isOver = true;
let watching = new Set<() => void>();

// There is no layout here, and there are no styles.
beforeEach(() => {
  isOver = true;
  watching = new Set();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe: () => void;
      disconnect: () => void;
      constructor(tell: () => void) {
        this.observe = () => watching.add(tell);
        this.disconnect = () => watching.delete(tell);
      }
    },
  );
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(48);
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    if (!el.classList.contains('below:fixed')) return real(el, pseudo);
    return { position: isOver ? 'fixed' : 'static' } as CSSStyleDeclaration;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const now = { strip: { px: 0, isHidden: false }, floorPx: 0 };
function Reader() {
  now.strip = useStrip();
  now.floorPx = useSheetFloor();
  return null;
}

/** The plot with the strip of a year, which starts a mode, and another mode that hides it. */
function Plot() {
  const [mode, setMode] = useState<'date' | 'edit' | null>(null);
  return (
    <>
      <Screen
        title="My plot"
        subtitle="15.2 m by 8.5 m"
        fill
        strip={
          <button type="button" onClick={() => setMode('date')}>
            Another date
          </button>
        }
        hidesStrip={mode === 'edit'}
        aside={
          <button type="button" onClick={() => setMode('edit')}>
            Edit layout
          </button>
        }
      >
        {mode === 'date' && (
          <Mode
            title="10 September 2027"
            shortTitle="10 Sep 2027"
            detail="2 of 9 beds are empty. Frost is likely."
            shortDetail="2 of 9 beds are empty."
          >
            <ModeButton label="Today" onClick={() => setMode(null)} />
          </Mode>
        )}
        {mode === 'edit' && (
          <Mode title="Edit layout">
            <ModeButton label="Done" onClick={() => setMode(null)} />
          </Mode>
        )}
      </Screen>
      <Reader />
    </>
  );
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('is the same element before and in the mode that it starts, so that a finger can go on', () => {
  render(<Plot />, { wrapper: MemoryRouter });
  const strip = screen.getByRole('button', { name: 'Another date' });
  press('Another date');
  expect(screen.getByRole('heading', { level: 1, name: '10 September 2027' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Another date' })).toBe(strip);
  press('Today');
  expect(screen.getByRole('button', { name: 'Another date' })).toBe(strip);
});

it('has the words of the mode at their full length for who cannot see them', () => {
  render(<Plot />, { wrapper: MemoryRouter });
  press('Another date');
  const title = screen.getByRole('heading', { level: 1 });
  expect(title.getAttribute('aria-label')).toBe('10 September 2027');
  expect([...title.children].map((el) => el.textContent)).toEqual([
    '10 September 2027',
    '10 Sep 2027',
  ]);
  press('Today');
  press('Edit layout');
  // Words that stay the same come once, and have all the lines that they need.
  expect(screen.getByRole('heading', { level: 1 }).children).toHaveLength(0);
});

it('says how much of the page it covers, and that it keeps its room while a mode hides it', () => {
  const { unmount } = render(<Plot />, { wrapper: MemoryRouter });
  const marked = () => document.querySelectorAll('[data-strip]').length;
  expect([now.strip, marked()]).toEqual([{ px: 48, isHidden: false }, 1]);
  press('Edit layout');
  expect([now.strip, marked()]).toEqual([{ px: 48, isHidden: true }, 0]);
  press('Done');
  expect([now.strip, marked()]).toEqual([{ px: 48, isHidden: false }, 1]);
  isOver = false; // as when the phone is turned on its side
  act(() => {
    for (const tell of watching) tell();
  });
  expect(now.strip.px).toBe(0);
  unmount();
  expect(useShellStore.getState().strip).toEqual({ px: 0, isHidden: false });
});

it('has the sheets of its mode rest on it, and those of the page cover it', () => {
  render(<Plot />, { wrapper: MemoryRouter });
  expect(now.floorPx).toBe(0);
  press('Another date');
  // The buttons of the mode are as high as everything here.
  expect(now.floorPx).toBe(48 + 48);
  press('Today');
  press('Edit layout');
  expect(now.floorPx).toBe(48);
});

it('needs no room on a page without one', () => {
  render(
    <Screen title="Today">
      <ShortSheet open title="View" onClose={() => {}}>
        Nothing
      </ShortSheet>
      <Reader />
    </Screen>,
    { wrapper: MemoryRouter },
  );
  expect(now).toEqual({ strip: { px: 0, isHidden: false }, floorPx: 0 });
});

it('tells messages how high the foot of a page is, for as long as it is there', () => {
  const page = (foot?: string) => (
    <MemoryRouter>
      <Screen title="A list" foot={foot}>
        Leeks
      </Screen>
    </MemoryRouter>
  );
  const taken = () => document.documentElement.style.getPropertyValue('--strip');
  const { rerender } = render(page('3 crops so far'));
  expect(taken()).toBe('48px');
  rerender(page());
  expect(taken()).toBe('');
});
