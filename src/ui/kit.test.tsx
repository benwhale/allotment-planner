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
import { WaterChart, type WaterChartDay } from './WaterChart';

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
    const type = (...figures: string[]) => {
      fireEvent.focus(field);
      for (const value of figures) fireEvent.change(field, { target: { value } });
      fireEvent.blur(field);
    };
    type('30', '3', '');
    expect(field.value).toBe('300');
    expect(onCommit).not.toHaveBeenCalled();
    type('30', '3', '', '9', '95');
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(95);
    type('');
    expect(field.value).toBe('95');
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
    const onClose = vi.fn();
    const panel = (title: string, open: boolean) => (
      <BottomSheet
        open={open}
        title={title}
        size="half"
        onSizeChange={vi.fn()}
        onClose={() => onClose(title)}
      >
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
    // One Escape closes one of them.
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledExactlyOnceWith('Add');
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

describe('the water chart', () => {
  const day = (
    date: string,
    { dryness = 0.5, ...over }: Partial<WaterChartDay> = {},
  ): WaterChartDay => ({
    date,
    when: 'past',
    state: dryness >= 1 ? 'today' : 'fine',
    rainMm: 0,
    wateredMm: 0,
    dryness,
    ...over,
  });
  const heights = (container: HTMLElement, of: string) =>
    [...container.querySelectorAll<HTMLElement>(`[data-bar="${of}"]`)].map((bar) =>
      Number.parseFloat(bar.style.height),
    );

  it('is one picture with a name to a screen reader', () => {
    render(<WaterChart label="Rain and soil water since Monday" days={[day('2026-06-08')]} />);
    expect(screen.getByRole('img', { name: 'Rain and soil water since Monday' })).toBeTruthy();
  });

  it('gives the rain and watering of a day as one figure, and leaves drizzle out', () => {
    const { container } = render(
      <WaterChart
        label="Water"
        days={[
          day('2026-06-08', { rainMm: 0.4 }),
          day('2026-06-09', { rainMm: 3.2, wateredMm: 9.1 }),
          day('2026-06-10', { rainMm: 6 }),
        ]}
      />,
    );
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
    // Both on one scale, on which the wettest day is the tallest.
    const [three, six] = heights(container, 'rain');
    expect(six).toBeGreaterThan(three as number);
    expect(heights(container, 'watering')).toHaveLength(1);
  });

  it('does not make a storm of a shower', () => {
    const { container } = render(
      <WaterChart label="Water" days={[day('2026-06-08', { rainMm: 2 })]} />,
    );
    expect(heights(container, 'rain')[0]).toBeLessThan(1);
  });

  it('stands the water to spare on the line, and hangs what is short below it', () => {
    const { container } = render(
      <WaterChart
        label="Water"
        days={[
          day('2026-06-08', { dryness: 0 }),
          day('2026-06-09', { dryness: 0.6 }),
          day('2026-06-10', { dryness: 1 }),
          day('2026-06-11', { dryness: 1.5 }),
          day('2026-06-12', { dryness: 2 }),
        ]}
      />,
    );
    const [full, some] = heights(container, 'spare');
    expect(some).toBeCloseTo((full as number) * 0.4);
    const [none, half, all] = heights(container, 'short');
    expect(none).toBe(0);
    expect(half).toBeCloseTo((all as number) / 2);
  });

  it('asks for no water on a day when the bed did not, however dry it was', () => {
    const { container } = render(
      <WaterChart
        label="Water"
        days={[
          day('2026-07-08', { dryness: 1.5, state: 'fine' }), // onions that are ripening
          day('2026-07-09', { dryness: 1.5, state: 'today' }),
        ]}
      />,
    );
    expect(heights(container, 'short')).toHaveLength(1);
    expect(heights(container, 'spare')).toHaveLength(0);
  });

  it('puts rain that is due later today on top of what has fallen', () => {
    const today = { when: 'today', rainMm: 4, rainLaterMm: 14 } as const;
    const { container } = render(<WaterChart label="Water" days={[day('2026-06-08', today)]} />);
    expect(screen.getByText('18')).toBeTruthy();
    const [fallen, later] = ['rain', 'rain-later'].map((of) => heights(container, of)[0] ?? 0);
    expect(later).toBeCloseTo(((fallen ?? 0) * 14) / 4, 1);
    // Only what has not fallen yet is dashed.
    const dashed = [...container.querySelectorAll('.border-dashed')];
    expect(dashed.map((bar) => bar.getAttribute('data-bar'))).toEqual(['rain-later']);
  });

  it('names only what is in it', () => {
    const { rerender } = render(<WaterChart label="Water" days={[day('2026-06-08')]} />);
    expect(screen.getByText('mm of rain')).toBeTruthy();
    expect(screen.queryByText('mm of watering')).toBeNull();
    expect(screen.queryByText('If you don’t water')).toBeNull();
    rerender(
      <WaterChart
        label="Water"
        days={[
          day('2026-06-08', { wateredMm: 5, when: 'today' }),
          day('2026-06-09', { when: 'forecast' }),
        ]}
      />,
    );
    expect(screen.getByText('mm of watering')).toBeTruthy();
    expect(screen.getByText('If you don’t water')).toBeTruthy();
  });

  it('gives each day its letter', () => {
    render(<WaterChart label="Water" days={[day('2026-06-08'), day('2026-06-10')]} />);
    expect(screen.getByText('M')).toBeTruthy();
    expect(screen.getByText('W')).toBeTruthy();
  });
});
