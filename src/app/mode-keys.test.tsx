import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBackFirst, useUndoKeys } from './mode-keys';

function Undoing({ undo, redo }: { undo: () => void; redo: () => void }) {
  useUndoKeys({ undo, redo });
  return <input aria-label="Name" />;
}

function Holding({ isOn, goBack }: { isOn: boolean; goBack: () => void }) {
  useBackFirst(isOn, goBack);
  return null;
}

describe('undo with the keyboard', () => {
  it('goes with Ctrl or Cmd, wherever the focus is', () => {
    const [undo, redo] = [vi.fn(), vi.fn()];
    const { unmount } = render(<Undoing undo={undo} redo={redo} />);
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true });
    expect([undo, redo].map((f) => f.mock.calls.length)).toEqual([2, 0]);
    fireEvent.keyDown(window, { key: 'Z', ctrlKey: true, shiftKey: true });
    expect([undo, redo].map((f) => f.mock.calls.length)).toEqual([2, 1]);
    fireEvent.keyDown(window, { key: 'z' });
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, altKey: true });
    unmount();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect([undo, redo].map((f) => f.mock.calls.length)).toEqual([2, 1]);
  });

  it('leaves what is being typed to the field', () => {
    const undo = vi.fn();
    render(<Undoing undo={undo} redo={vi.fn()} />);
    fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'z', ctrlKey: true });
    expect(undo).not.toHaveBeenCalled();
  });
});

describe('Back on a phone', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lets go of what is in hand first, and is the usual Back after that', () => {
    const open = new Set<EventTarget>();
    class Watcher extends EventTarget {
      constructor() {
        super();
        open.add(this);
      }
      destroy() {
        open.delete(this);
      }
    }
    vi.stubGlobal('CloseWatcher', Watcher);
    const goBack = vi.fn();
    const { rerender } = render(<Holding isOn={false} goBack={goBack} />);
    expect(open.size).toBe(0);
    rerender(<Holding isOn goBack={goBack} />);
    expect(open.size).toBe(1);
    act(() => {
      for (const watcher of open) watcher.dispatchEvent(new Event('close'));
    });
    expect(goBack).toHaveBeenCalledOnce();
    rerender(<Holding isOn={false} goBack={goBack} />);
    expect(open.size).toBe(0);
  });

  it('is left alone where a browser has no such thing', () => {
    vi.stubGlobal('CloseWatcher', undefined);
    Reflect.deleteProperty(globalThis, 'CloseWatcher');
    expect(() => render(<Holding isOn goBack={vi.fn()} />)).not.toThrow();
  });
});
