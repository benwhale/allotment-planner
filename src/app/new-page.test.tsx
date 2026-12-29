import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, type NavigateFunction, Route, Routes, useNavigate } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { Screen } from './Screen';

let navigate: NavigateFunction;
function Tabs() {
  navigate = useNavigate();
  return <button type="button">A tab</button>;
}

const go = (to: string) => act(async () => navigate(to));
const title = (name: string) => screen.getByRole('heading', { level: 1, name });

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  render(
    <MemoryRouter initialEntries={['/plan']}>
      <Routes>
        <Route
          path="/plan"
          element={
            <Screen title="Plan">
              <button type="button">Grow list</button>
            </Screen>
          }
        />
        <Route path="/plan/list" element={<Screen title="Grow list">Crops</Screen>} />
        <Route
          path="/plan/find"
          element={
            <Screen title="Find a crop">
              {/* biome-ignore lint/a11y/noAutofocus: a page that puts the focus somewhere itself */}
              <input aria-label="Name" autoFocus />
            </Screen>
          }
        />
      </Routes>
      <Tabs />
    </MemoryRouter>,
  );
});

it('starts at the title of a page that a button led to, and of the one gone back to', async () => {
  screen.getByRole('button', { name: 'Grow list' }).focus();
  await go('/plan/list');
  expect(document.activeElement).toBe(title('Grow list'));
  await act(async () => navigate(-1));
  expect(document.activeElement).toBe(title('Plan'));
});

it('leaves the focus where it is when the app opens, on a tab, and in a field', async () => {
  expect(document.activeElement).toBe(document.body);
  const tab = screen.getByRole('button', { name: 'A tab' });
  tab.focus();
  await go('/plan/list');
  expect(document.activeElement).toBe(tab);
  tab.blur();
  await go('/plan/find');
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }));
});

it('stays where the user is while the same page changes its address', async () => {
  await go('/plan?view=crops');
  expect(document.activeElement).toBe(document.body);
});
