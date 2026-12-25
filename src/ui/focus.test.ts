import { fireEvent } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { takeFocus } from './focus';

afterEach(() => vi.restoreAllMocks());

it('asks for the ring only after a key, and never scrolls', () => {
  const button = document.createElement('button');
  const focus = vi.spyOn(button, 'focus');
  const last = () => focus.mock.lastCall?.[0];
  fireEvent.keyDown(document.body, { key: 'Enter' });
  takeFocus(button);
  expect(last()).toEqual({ preventScroll: true, focusVisible: true });
  fireEvent.pointerDown(document.body);
  takeFocus(button);
  expect(last()).toEqual({ preventScroll: true, focusVisible: false });
  takeFocus(null);
  expect(focus).toHaveBeenCalledTimes(2);
});
