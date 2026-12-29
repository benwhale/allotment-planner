import { act, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import {
  MemoryRouter,
  type NavigateFunction,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { Screen } from './Screen';
import { pageOf } from './scroll';
import { useTitleFocus } from './title-focus';

let navigate: NavigateFunction;
let closeSheet: () => void;

function Shell({ children }: { children: ReactNode }) {
  navigate = useNavigate();
  useTitleFocus(pageOf(useLocation().pathname));
  const [hasSheet, setHasSheet] = useState(true);
  closeSheet = () => setHasSheet(false);
  return (
    <>
      {children}
      <button type="button">A tab</button>
      {hasSheet && (
        <div role="dialog">
          <button type="button">In the sheet</button>
        </div>
      )}
    </>
  );
}

// Each a component of its own, as in the app, so that the title of one goes with it.
const Plan = () => (
  <Screen title="Plan">
    <button type="button">Settings row</button>
  </Screen>
);
const Settings = () => <Screen title="Settings">Location</Screen>;
const Find = () => (
  <Screen title="Find a crop">
    {/* biome-ignore lint/a11y/noAutofocus: a page that puts the focus somewhere itself */}
    <input aria-label="Name" autoFocus />
  </Screen>
);
const Plot = () => <Screen title="My plot">Beds</Screen>;

const go = (to: string | number) =>
  act(async () => (typeof to === 'number' ? navigate(to) : navigate(to)));
const title = (name: string) => screen.getByRole('heading', { level: 1, name });
const button = (name: string) => screen.getByRole('button', { name });

function open(at: string) {
  render(
    <MemoryRouter initialEntries={[at]}>
      <Shell>
        <Routes>
          <Route path="/" element={null} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/find" element={<Find />} />
          <Route path="/plot/*" element={<Plot />} />
        </Routes>
      </Shell>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

it('starts at the title of a page that a button led to, and of the one gone back to', async () => {
  open('/plan');
  button('Settings row').focus();
  await go('/settings');
  expect(document.activeElement).toBe(title('Settings'));
  await go(-1);
  expect(document.activeElement).toBe(title('Plan'));
});

it('waits for the sheet that the page was opened from to close', async () => {
  open('/plan');
  button('In the sheet').focus();
  await go('/settings');
  expect(document.activeElement).toBe(button('In the sheet'));
  act(closeSheet);
  await waitFor(() => expect(document.activeElement).toBe(title('Settings')));
});

it('leaves the focus where it is when the app opens, on a tab, and in a field', async () => {
  open('/');
  await go('/plan');
  expect(document.activeElement).toBe(document.body);
  button('A tab').focus();
  await go('/settings');
  expect(document.activeElement).toBe(button('A tab'));
  button('A tab').blur();
  await go('/find');
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }));
});

it('stays where the user is while the same page changes its address', async () => {
  open('/plot');
  await go('/plot/bed/1');
  await go('/plot?sheet=view');
  expect(document.activeElement).toBe(document.body);
});
