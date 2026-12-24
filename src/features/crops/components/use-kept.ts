import { useRef } from 'react';
import { useSearchParams } from 'react-router';

/** Choices that are kept in the address, so that the way back finds them again. */
export function useKept() {
  const [kept, setKept] = useSearchParams();
  // What is on the screen follows the address a moment later, so the next choice goes by this.
  const latest = useRef(kept);
  const keep = (key: string, value: string) => {
    const next = new URLSearchParams(latest.current);
    if (value) next.set(key, value);
    else next.delete(key);
    latest.current = next;
    setKept(next, { replace: true });
  };
  return { kept, keep };
}
