import { fireEvent, render, screen } from '@testing-library/react';
import { Pencil } from 'lucide-react';
import { useRef, useState } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { Mode, ModeButton, Screen } from '@/app/shell';
import { ToolButton } from './PlotScreen';

function Plot() {
  const [isOn, setOn] = useState(false);
  const lastPressed = useRef<string>(null);
  const entry = { label: 'Edit layout', icon: Pencil, onPress: () => setOn(true) };
  return (
    <Screen title="Plot" aside={<ToolButton id="edit" {...{ entry, lastPressed }} />}>
      {isOn && (
        <Mode title="Edit layout">
          <ModeButton icon={Pencil} label="Done" onClick={() => setOn(false)} />
        </Mode>
      )}
    </Screen>
  );
}

it('has the focus again when the mode it began has ended', () => {
  render(<Plot />, { wrapper: MemoryRouter });
  const button = () => screen.queryByRole('button', { name: 'Edit layout' });
  expect(document.activeElement).toBe(document.body);
  button()?.focus();
  fireEvent.click(button() as HTMLElement);
  expect(button()).toBeNull();
  const done = screen.getByRole('button', { name: 'Done' });
  done.focus();
  fireEvent.click(done);
  expect(button()).not.toBeNull();
  expect(document.activeElement).toBe(button());
});
