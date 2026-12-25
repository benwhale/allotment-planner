/** What every mode with an undo of its own does with a keyboard and with the Back of a phone. */
import { useEffect, useEffectEvent } from 'react';

/** Ctrl or Cmd with Z, wherever the focus is, but not while something is typed. */
export function useUndoKeys({ undo, redo }: { undo: () => void; redo: () => void }): void {
  const press = useEffectEvent((isRedo: boolean) => (isRedo ? redo() : undo()));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'z') return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
      e.preventDefault();
      press(e.shiftKey);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/**
 * On Android, Back first undoes the last step into something, such as a crop that was picked up.
 * It leaves the screen only when there is nothing of the kind.
 */
export function useBackFirst(isOn: boolean, goBack: () => void): void {
  const back = useEffectEvent(goBack);
  useEffect(() => {
    if (!isOn || !('CloseWatcher' in window)) return;
    const watcher = new (window.CloseWatcher as new () => EventTarget & { destroy(): void })();
    const onClose = () => back();
    watcher.addEventListener('close', onClose);
    return () => {
      watcher.removeEventListener('close', onClose);
      watcher.destroy();
    };
  }, [isOn]);
}
