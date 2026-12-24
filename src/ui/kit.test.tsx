/** What the kit promises to screens and to screen readers, whatever it looks like. */
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';
import { Button, IconButton } from './Button';
import { List, ListRow } from './Card';
import { Chip, Tag } from './Chip';
import { Stepper, SwitchRow } from './Fields';
import * as icons from './icons';
import { Stamp } from './Stamp';
import { TickBox } from './TickBox';
import { DropletGauge, StateBadge } from './Water';

describe('stamps', () => {
  it('say a water state in a word, with what is known about it', () => {
    render(<StateBadge level="today" detail="about 18 litres" />);
    expect(screen.getByText('Water today')).toBeTruthy();
    expect(screen.getByText(/about 18 litres/)).toBeTruthy();
  });

  it('keep the mark out of the way of a screen reader, since the word says it', () => {
    const { container } = render(<StateBadge level="soon" />);
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('take any mark and any word', () => {
    render(
      <Stamp tone="soon" icon={icons.FrostIcon}>
        Test first
      </Stamp>,
    );
    expect(screen.getByText('Test first')).toBeTruthy();
  });

  it('a drop that stands alone can be given a name', () => {
    render(<DropletGauge fill={0.4} label="About two fifths full" />);
    expect(screen.getByRole('img', { name: 'About two fifths full' })).toBeTruthy();
  });
});

describe('blocks', () => {
  it('a button is a button with its word as its name, tall or not', () => {
    const press = vi.fn();
    render(
      <Button tall icon={icons.WaterIcon} onClick={press}>
        Watered
      </Button>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Watered' }));
    expect(press).toHaveBeenCalledOnce();
  });

  it('a button that cannot be pressed says so', () => {
    render(<Button disabled>Not yet</Button>);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Not yet' }).disabled).toBe(true);
  });

  it('an icon button is named by its label', () => {
    render(<IconButton icon={icons.PlantIcon} label="Plant" />);
    expect(screen.getByRole('button', { name: 'Plant' })).toBeTruthy();
  });

  it('a chip says whether it is chosen', () => {
    render(
      <>
        <Chip selected>beans</Chip>
        <Chip selected={false}>peas</Chip>
        <Chip>Add a row</Chip>
      </>,
    );
    expect(screen.getByRole('button', { name: 'beans' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'peas' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Add a row' }).hasAttribute('aria-pressed')).toBe(
      false,
    );
  });
});

describe('rows', () => {
  it('a row that opens something is all one target, with the stamp at its end', () => {
    const open = vi.fn();
    render(
      <List label="Beds">
        <ListRow title="Leek bed" aside={<StateBadge level="today" inColumn />} onSelect={open} />
        <ListRow title="Bean bed" aside={<StateBadge level="fine" inColumn />} />
      </List>,
    );
    fireEvent.click(screen.getByText('Water today'));
    expect(open).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Leek bedWater today',
    ]);
    expect(screen.getByText('Fine')).toBeTruthy();
  });

  it('a row that opens something has an arrow, unless something else is at its end', () => {
    const isDry = false;
    const { container } = render(
      <List label="Beds">
        <ListRow title="Leek bed" aside={isDry && <StateBadge level="soon" />} onSelect={vi.fn()} />
        <ListRow title="Bean bed" aside={0} onSelect={vi.fn()} />
      </List>,
    );
    const [leeks, beans] = container.querySelectorAll('button');
    expect(leeks?.querySelector('svg')).toBeTruthy();
    expect(beans?.querySelector('svg')).toBeNull();
    expect(beans?.textContent).toBe('Bean bed0');
  });
});

function Width({ onCommit }: { onCommit: (value: number) => void }) {
  const [value, setValue] = useState(300);
  return <Stepper label="Width" value={value} onChange={setValue} onCommit={onCommit} />;
}

describe('steppers', () => {
  it('at the end of its range, the cell that would go further cannot be pressed', () => {
    const onChange = vi.fn();
    render(<Stepper label="Rows" min={1} max={9} value={1} onChange={onChange} />);
    const less = screen.getByRole('button', { name: 'Less: Rows' });
    const more = screen.getByRole('button', { name: 'More: Rows' });
    expect((less as HTMLButtonElement).disabled).toBe(true);
    expect((more as HTMLButtonElement).disabled).toBe(false);
  });

  it('a number that is typed is ready to save when the typing ends, not at every figure', () => {
    const [onChange, onCommit] = [vi.fn(), vi.fn()];
    render(<Stepper label="Width" value={90} onChange={onChange} onCommit={onCommit} />);
    const field = screen.getByRole('textbox', { name: 'Width' });
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '1' } });
    fireEvent.change(field, { target: { value: '125' } });
    expect(onChange).toHaveBeenLastCalledWith(125);
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.blur(field);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(125);
  });

  it('a field that is left empty goes back to the number it had', () => {
    const onCommit = vi.fn();
    render(<Width onCommit={onCommit} />);
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Width' });
    fireEvent.focus(field);
    for (const value of ['30', '3', '']) fireEvent.change(field, { target: { value } });
    fireEvent.blur(field);
    expect(field.value).toBe('300');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('Enter ends the typing', () => {
    const onCommit = vi.fn();
    render(<Stepper label="Width" value={90} onChange={vi.fn()} onCommit={onCommit} />);
    const field = screen.getByRole('textbox', { name: 'Width' });
    field.focus();
    fireEvent.change(field, { target: { value: '125' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(125);
    expect(document.activeElement).not.toBe(field);
  });
});

describe('sheets', () => {
  it('beside each other on a wide screen, the one opened last is on top', () => {
    const panel = (title: string, open: boolean) => (
      <BottomSheet open={open} title={title} size="half" onSizeChange={vi.fn()} onClose={vi.fn()}>
        {null}
      </BottomSheet>
    );
    const page = (isAdding: boolean) => (
      <>
        {panel('Add', isAdding)}
        {panel('Bed 4', true)}
      </>
    );
    const { rerender } = render(page(false));
    rerender(page(true));
    const panels = screen.getAllByRole('complementary');
    expect(panels.map((p) => p.getAttribute('aria-label'))).toEqual(['Bed 4', 'Add']);
  });
});

describe('labels', () => {
  it('state a fact and cannot be pressed', () => {
    render(<Tag tone="water">Watered on Tuesday</Tag>);
    expect(screen.getByText('Watered on Tuesday')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('tick boxes', () => {
  it('a tick box is a checkbox with a name, and reports a tick', () => {
    const change = vi.fn();
    render(<TickBox label="Done: sow broad beans" checked={false} onChange={change} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Done: sow broad beans' }));
    expect(change).toHaveBeenCalledWith(true);
  });

  it('an on or off setting is still a switch, named by its label', () => {
    const change = vi.fn();
    render(<SwitchRow label="Frost warnings" detail="From April" checked onChange={change} />);
    const control = screen.getByRole('switch', { name: 'Frost warnings' });
    expect(control.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(control);
    expect(change.mock.calls[0]?.[0]).toBe(false);
  });
});

describe('our own icons', () => {
  const drawn = Object.entries(icons).filter(([name]) => name.endsWith('Icon'));

  it('there are nine, for the four tabs, the four main actions and frost', () => {
    expect(drawn.map(([name]) => name).sort()).toEqual([
      'ConditionIcon',
      'FrostIcon',
      'JournalIcon',
      'LogIcon',
      'PlanIcon',
      'PlantIcon',
      'PlotIcon',
      'TodayIcon',
      'WaterIcon',
    ]);
  });

  it.each(drawn)('%s draws a picture that a screen reader passes over', (_name, Icon) => {
    const Drawn = Icon as typeof icons.TodayIcon;
    const { container } = render(<Drawn />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg?.children.length).toBeGreaterThan(0);
  });
});
