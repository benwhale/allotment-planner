import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SavedText } from './SavedText';

const field = () => screen.getByRole('textbox') as HTMLInputElement;
const type = (value: string) => fireEvent.change(field(), { target: { value } });

describe('a line of text in the records', () => {
  it('is saved when it is left, without the spaces round it', () => {
    const onSave = vi.fn();
    render(<SavedText label="How much?" value={undefined} onSave={onSave} />);
    type(' 3 barrows ');
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.blur(field());
    expect(onSave.mock.calls).toEqual([['3 barrows']]);
  });

  it('is saved when it goes while it is being typed in, as with the phone’s Back', () => {
    const onSave = vi.fn();
    const { unmount } = render(<SavedText label="Name" value="Bed 1" onSave={onSave} />);
    type('Bed 12');
    type('Bed 123');
    unmount();
    expect(onSave.mock.calls).toEqual([['Bed 123']]);
  });

  it('is saved once when it is left and then goes, before the records have caught up', () => {
    const onSave = vi.fn();
    const { unmount } = render(<SavedText label="Name" value="Bed 1" onSave={onSave} />);
    type('Beans');
    fireEvent.blur(field());
    unmount();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('saves nothing when nothing was typed, or what was there already', () => {
    const onSave = vi.fn();
    const { unmount } = render(<SavedText label="Name" value="Bed 1" onSave={onSave} />);
    fireEvent.blur(field());
    type('Bed 1 ');
    unmount();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('can be emptied, except where something has to stand', () => {
    const onSave = vi.fn();
    const { rerender } = render(<SavedText label="How much?" value="2 bags" onSave={onSave} />);
    type('');
    fireEvent.blur(field());
    expect(onSave.mock.calls).toEqual([['']]);
    rerender(<SavedText label="Name" value="Bed 1" isNeeded onSave={onSave} />);
    type('');
    fireEvent.blur(field());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(field().value).toBe('Bed 1');
  });

  it('follows the records: an undo, or another answer that fills it in', () => {
    const { rerender } = render(<SavedText label="What was it?" value="Goat" onSave={vi.fn()} />);
    rerender(<SavedText label="What was it?" value="Horse manure" onSave={vi.fn()} />);
    expect(field().value).toBe('Horse manure');
  });
});
