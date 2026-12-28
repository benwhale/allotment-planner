import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Window as HappyWindow } from 'happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BottomSheet, ShortSheet } from './BottomSheet';
import { COMPUTER, ON_ITS_SIDE, WIDE } from './screen';

const styles = readFileSync('src/ui/index.css', 'utf8');
const { happyDOM } = window as unknown as HappyWindow;
const first = { width: window.innerWidth, height: window.innerHeight };
const hold = (width: number, height: number) => act(() => happyDOM.setViewport({ width, height }));
const upright = () => hold(390, 844);
const sideways = () => hold(844, 390);

const note = () => screen.getByLabelText<HTMLInputElement>('Note');
const paper = () => screen.getByRole('dialog');

describe('a sheet of a phone that is turned on its side', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    upright();
  });
  afterEach(() => {
    vi.useRealTimers();
    hold(first.width, first.height);
  });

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

  /** Bed 4 or another, with something to read and to press. */
  const bedSheet = (name: string | null, size: 'peek' | 'half', onSizeChange = vi.fn()) => (
    <BottomSheet
      open={name !== null}
      about={name ?? undefined}
      title={name ?? ''}
      size={size}
      onSizeChange={onSizeChange}
      onClose={vi.fn()}
    >
      <button type="button">Rotation</button>
    </BottomSheet>
  );
  const scrollerOf = (thing: Element) => thing.closest('.overflow-y-auto') as HTMLElement;
  const rotation = () => screen.getByRole('button', { name: 'Rotation', hidden: true });
  const read = (element: HTMLElement) => {
    element.scrollTop = 200;
    fireEvent.scroll(element);
  };

  it('goes on from where it was read to, and starts at its top when it was not read', () => {
    const { rerender } = render(bedSheet('Bed 4', 'half'));
    read(scrollerOf(rotation()));
    sideways();
    expect(paper().scrollTop).toBeGreaterThan(0);
    upright();
    rerender(bedSheet('Bed 5', 'half'));
    sideways();
    expect(paper().scrollTop).toBe(0);
  });

  it('is up when it was read beside the page, and low when it was not', () => {
    sideways();
    const onSizeChange = vi.fn();
    const wait = () => act(() => void vi.advanceTimersByTime(1000));
    render(bedSheet('Bed 4', 'peek', onSizeChange));
    upright();
    wait();
    expect(onSizeChange).not.toHaveBeenCalled();
    for (const use of [
      () => read(paper()),
      () => fireEvent.click(rotation()),
      () => rotation().focus(),
    ]) {
      sideways();
      act(() => read(paper())); // of the turn itself, and not the reader's
      wait();
      act(() => paper().scrollTo({ top: 0 }));
      fireEvent.scroll(paper()); // as when it shows something else, from its top
      expect(onSizeChange).not.toHaveBeenCalled();
      act(use);
      expect(onSizeChange.mock.calls).toEqual([['half']]);
      onSizeChange.mockClear();
      act(() => (document.activeElement as HTMLElement).blur());
      upright();
      wait();
    }
  });

  it('has the focus when the button that had it has gone', () => {
    render(bedSheet('Bed 4', 'half'));
    for (const settle of [() => {}, () => act(() => void vi.advanceTimersByTime(1000))]) {
      act(() => screen.getByRole('button', { name: 'Show more' }).focus());
      sideways();
      expect(document.activeElement).toBe(paper());
      settle();
      upright(); // and at once back again, the second time
    }
    act(() => screen.getByRole('button', { name: 'Show more' }).focus());
    sideways();
    expect(document.activeElement).toBe(paper());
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

  it('leaves the buttons of a mode free under a short one, until it lies beside them', () => {
    const onHeightChange = vi.fn();
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300);
    // There is no layout here, so it tells of one size, at once.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe: () => void;
        disconnect = () => {};
        constructor(tell: () => void) {
          this.observe = tell;
        }
      },
    );
    const { rerender } = render(
      <ShortSheet open title="View" onClose={vi.fn()} floorPx={112} onHeightChange={onHeightChange}>
        <input aria-label="Note" />
      </ShortSheet>,
    );
    const frame = () => paper().parentElement?.style.bottom;
    expect(frame()).toBe('112px');
    expect(onHeightChange).toHaveBeenLastCalledWith(412);
    sideways();
    expect(frame()).toBe('');
    expect(onHeightChange).toHaveBeenLastCalledWith(0);
    upright();
    rerender(
      <ShortSheet open title="View" onClose={vi.fn()} onHeightChange={onHeightChange}>
        <input aria-label="Note" />
      </ShortSheet>,
    );
    expect(frame()).toBe('0px');
    expect(onHeightChange).toHaveBeenLastCalledWith(300);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('is asked for by the styles in the same words as by the sheet', () => {
    expect(styles).toContain(`@custom-variant beside {\n  @media ${WIDE}, (${ON_ITS_SIDE}) {`);
    expect(styles).toContain(`@media not (${WIDE} or (${ON_ITS_SIDE})) {`);
    expect(styles).toContain(`\n@media ${WIDE}, (${ON_ITS_SIDE}) {\n  :root {`);
    expect(styles).toContain(`@custom-variant computer {\n  @media ${COMPUTER} {`);
  });
});
