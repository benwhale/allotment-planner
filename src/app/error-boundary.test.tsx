import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

let broken = true;

function Block() {
  if (broken) throw new Error('No crops');
  return <p>Crops</p>;
}

it('keeps one broken block from taking its neighbours with it, and lets it try again', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {}); // React reports what it caught
  render(
    <>
      <ErrorBoundary inline>
        <Block />
      </ErrorBoundary>
      <p>Backup</p>
    </>,
  );
  expect(screen.getByRole('alert').textContent).toContain('This part could not be shown');
  expect(screen.getByText('Backup')).toBeTruthy();

  broken = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.getByText('Crops')).toBeTruthy();
});
