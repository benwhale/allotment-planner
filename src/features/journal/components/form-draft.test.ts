import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDraftField, useFormDraft } from './form-draft';

const open = (kind: string, { bedId, isNew = true, start = '' }: Partial<Options> = {}) =>
  renderHook(() => {
    const draft = useFormDraft(kind, bedId ? { bedId } : undefined, isNew);
    const [value, set] = useDraftField(draft, 'text', start);
    return { draft, value, set };
  });
interface Options {
  bedId: string;
  isNew: boolean;
  start: string;
}

describe('the draft of a form', () => {
  it('is there again when the form is, each at its own place, until it is saved', () => {
    const first = open('a');
    act(() => first.result.current.set('The gate sticks'));
    first.unmount();
    expect(open('a', { bedId: 'bed-1' }).result.current.value).toBe('');
    const again = open('a');
    expect(again.result.current.value).toBe('The gate sticks');
    again.result.current.draft.clear();
    expect(open('a').result.current.value).toBe('');
  });

  it('takes what comes in after the form has gone', () => {
    const { result, unmount } = open('b');
    act(() => result.current.set('one'));
    unmount();
    act(() => result.current.set((now) => `${now}, two`));
    expect(open('b').result.current.value).toBe('one, two');
  });

  it('does not keep what it started from, such as today', () => {
    const { result, unmount } = open('c', { start: '2027-03-01' });
    act(() => result.current.set('2027-02-27'));
    act(() => result.current.set('2027-03-01'));
    unmount();
    expect(open('c', { start: '2027-03-02' }).result.current.value).toBe('2027-03-02');
  });

  it('is not kept for an entry that is being changed', () => {
    const { result, unmount } = open('d', { isNew: false, start: 'Old' });
    act(() => result.current.set('New'));
    unmount();
    expect(open('d', { isNew: false, start: 'Old' }).result.current.value).toBe('Old');
  });
});
