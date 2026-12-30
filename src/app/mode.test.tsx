import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it } from 'vitest';
import { Mode, ModeButton } from './Mode';
import { Screen } from './Screen';
import { TabBar } from './TabBar';

afterEach(cleanup);

function Plot({ isInTitle = false }: { isInTitle?: boolean }) {
  const [isEditing, setEditing] = useState(false);
  const edit = (
    <button type="button" onClick={() => setEditing(true)}>
      Edit layout
    </button>
  );
  return (
    <>
      <Screen
        title="My plot"
        subtitle="15.2 m by 8.5 m"
        aside={isInTitle ? edit : <button type="button">List</button>}
      >
        {!isInTitle && edit}
        {isEditing && (
          <Mode
            title="Edit layout"
            detail="Tap something, then drag it."
            aside={<button type="button">Plot size</button>}
          >
            <ModeButton icon={Check} label="Done" onClick={() => setEditing(false)} />
          </Mode>
        )}
      </Screen>
      <TabBar hasPlot={false} />
    </>
  );
}

it('a mode takes over the title bar and the tabs, and gives them back', () => {
  render(<Plot />, { wrapper: MemoryRouter });
  const title = () => screen.getByRole('heading', { level: 1 }).textContent;
  const shown = (role: string, name: string) => screen.queryByRole(role, { name }) !== null;
  expect(title()).toBe('My plot');
  expect(shown('navigation', 'Main')).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: 'Edit layout' }));
  expect(title()).toBe('Edit layout');
  expect(screen.getByText('Tap something, then drag it.')).toBeTruthy();
  expect(shown('button', 'Plot size')).toBe(true);
  expect(shown('group', 'Edit layout')).toBe(true);
  // Everything that leads elsewhere waits until the mode is over.
  expect(shown('navigation', 'Main')).toBe(false);
  expect(shown('button', 'List')).toBe(false);
  expect(shown('link', 'Settings')).toBe(false);

  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(title()).toBe('My plot');
  expect(shown('navigation', 'Main')).toBe(true);
  expect(shown('group', 'Edit layout')).toBe(false);
});

it('a mode takes the focus when the button that began it goes with the title bar', () => {
  render(<Plot isInTitle />, { wrapper: MemoryRouter });
  const button = screen.getByRole('button', { name: 'Edit layout' });
  button.focus();
  fireEvent.click(button);
  expect(document.activeElement).toBe(screen.getByRole('group', { name: 'Edit layout' }));
});
