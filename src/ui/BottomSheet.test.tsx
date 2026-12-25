import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Window as HappyWindow } from 'happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BottomSheet, ON_ITS_SIDE, ShortSheet, WIDE } from './BottomSheet';

const styles = readFileSync('src/ui/index.css', 'utf8');
const { happyDOM } = window as unknown as HappyWindow;
const first = { width: window.innerWidth, height: window.innerHeight };
const hold = (width: number, height: number) => act(() => happyDOM.setViewport({ width, height }));
const upright = () => hold(390, 844);
const sideways = () => hold(844, 390);

const note = () => screen.getByLabelText<HTMLInputElement>('Note');
const paper = () => screen.getByRole('dialog');

describe('a sheet of a phone that is turned on its side', () => {
  beforeEach(upright);
  afterEach(() => hold(first.width, first.height));

  it('lies beside the page, and what was typed in it is still there', () => {
    render(
      <BottomSheet open title="Bed 4" size="half" onSizeChange={vi.fn()} onClose={vi.fn()}>
        <input aria-label="Note" />
      </BottomSheet>,
    );
    const field = note();
    fireEvent.change(field, { target: { value: 'Slugs' } });
    for (const [turn, isBeside] of [
      [sideways, true],
      [upright, false],
      [sideways, true],
    ] as const) {
      turn();
      expect(note()).toBe(field);
      expect(note().value).toBe('Slugs');
      expect(paper().hasAttribute('data-side-panel')).toBe(isBeside);
      expect(screen.queryByRole('button', { name: 'Show more' }) === null).toBe(isBeside);
    }
  });

  it('covers nothing of the page there, and all of it can be used at its lowest height', () => {
    const onHeightChange = vi.fn();
    render(
      <BottomSheet
        open
        title="Bed 4"
        size="peek"
        onSizeChange={vi.fn()}
        onClose={vi.fn()}
        onHeightChange={onHeightChange}
      >
        <input aria-label="Note" />
      </BottomSheet>,
    );
    expect(onHeightChange).toHaveBeenLastCalledWith(120);
    expect(note().closest('[inert]')).not.toBeNull();
    sideways();
    expect(onHeightChange).toHaveBeenLastCalledWith(0);
    expect(note().closest('[inert]')).toBeNull();
  });

  it('is the same for a short one', () => {
    render(
      <ShortSheet open title="View" onClose={vi.fn()}>
        <input aria-label="Note" />
      </ShortSheet>,
    );
    const field = note();
    sideways();
    expect(note()).toBe(field);
    expect(paper().hasAttribute('data-side-panel')).toBe(true);
  });

  it('is asked for by the styles in the same words as by the sheet', () => {
    expect(styles).toContain(`@custom-variant beside {\n  @media ${WIDE}, (${ON_ITS_SIDE}) {`);
    expect(styles).toContain(`@media not (${WIDE} or (${ON_ITS_SIDE})) {`);
    expect(styles).toContain(`\n@media ${WIDE}, (${ON_ITS_SIDE}) {\n  :root {`);
  });
});
