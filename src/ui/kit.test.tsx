/** What the kit promises to screens and to screen readers, whatever it looks like. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Plus } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BedChoice } from '../domain/grow-list/beds';
import type { WateringEvent } from '../domain/types';
import { type Conditions, conditionLabels } from '../domain/weather';
import { BalanceBars } from './BalanceBars';
import { BedChoices } from './BedChoices';
import { BedReasons } from './BedReasons';
import { BottomSheet, ShortSheet } from './BottomSheet';
import { Button, IconButton } from './Button';
import { List, ListRow } from './Card';
import { Chip, Tag } from './Chip';
import { DateDots, flyFlags, stackDots } from './DateDots';
import { Dialog } from './Dialog';
import { SavedStepper, Stepper, SwitchRow } from './Fields';
import { HarvestAmount, isNoAmount } from './HarvestAmount';
import * as icons from './icons';
import { LevelChart, type LevelChartDay } from './LevelChart';
import { MapKey, MapKeyItem } from './MapKey';
import { MonthField } from './MonthField';
import { MonthStrip } from './MonthStrip';
import { More } from './More';
import { Notice } from './Notice';
import { Paper, PaperRow, PaperSection } from './Paper';
import { SeedStamp } from './SeedStamp';
import { SegmentedControl } from './SegmentedControl';
import { Stamp } from './Stamp';
import { StepBetween } from './StepBetween';
import { SunChart, type SunChartMonth } from './SunChart';
import { SurenessStamp } from './SurenessStamp';
import { TickBox } from './TickBox';
import { Tile, TileRow } from './Tile';
import { showToast, Toaster } from './Toast';
import { ButtGauge, DropletGauge, StateBadge } from './Water';
import { WaterAmount } from './WaterAmount';
import { WaterChart, type WaterChartDay } from './WaterChart';
import { WaterSource } from './WaterSource';
import { WeatherIcon } from './WeatherIcon';
import { YearChart } from './YearChart';

describe('stamps', () => {
  it('say a water state in a word, with what is known about it', () => {
    render(<StateBadge level="today" detail="about 18 litres" />);
    expect(screen.getByText('Water today')).toBeTruthy();
    expect(screen.getByText(/about 18 litres/)).toBeTruthy();
  });

  it('ask for no water where rain may see to it', () => {
    const word = (level: 'soon' | 'today' | 'fine') => {
      const { container } = render(<StateBadge level={level} canWait detail="can wait for rain" />);
      return container.textContent;
    };
    expect([word('soon'), word('today')]).toEqual(Array(2).fill('Dry can wait for rain'));
    expect(word('fine')).toMatch(/^Fine/);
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

describe('paper', () => {
  it('is black on white in every theme, and reads as a list for each place', () => {
    render(
      <Paper title="May 2026">
        <PaperSection title="Bed 2">
          <PaperRow title="Sow carrots" aside="4 to 18 May" />
          <PaperRow title="Net the peas" notes={['Before they flower.']} />
        </PaperSection>
      </Paper>,
    );
    const paper = screen.getByRole('article', { name: 'May 2026' });
    expect(paper.dataset.theme).toBe('sun');
    const rows = within(screen.getByRole('list', { name: 'Bed 2' })).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Sow carrots, 4 to 18 May',
      'Net the peasBefore they flower.',
    ]);
  });

  it('has boxes for a pencil, which nobody can press', () => {
    render(<PaperRow title="Sow carrots" />);
    expect(screen.queryByRole('checkbox')).toBeNull();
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

  it('an icon button is named by its label, also with a word under its icon', () => {
    render(
      <>
        <IconButton icon={icons.PlantIcon} label="Plant" />
        <IconButton icon={icons.PlotIcon} label="View options" word="View" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Plant' }).textContent).toBe('');
    expect(screen.getByRole('button', { name: 'View options' }).textContent).toBe('View');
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

describe('tiles', () => {
  it('are switches with a name, and with what tells two of them apart', () => {
    const pick = vi.fn();
    render(
      <TileRow label="Still to place">
        <Tile picture={<svg aria-hidden />} name="Leek" detail="Musselburgh" selected />
        <Tile picture={<svg aria-hidden />} name="Leek" selected={false} onClick={pick} />
      </TileRow>,
    );
    const row = screen.getByRole('group', { name: 'Still to place' });
    const [chosen, other] = within(row).getAllByRole('button');
    expect(chosen?.textContent).toBe('LeekMusselburgh');
    expect(chosen?.getAttribute('aria-pressed')).toBe('true');
    expect(other?.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Leek' }));
    expect(pick).toHaveBeenCalledOnce();
  });
});

describe('the reasons for a bed', () => {
  it('say what is free, what speaks for it, and what speaks against it', () => {
    const { container } = render(
      <BedReasons
        choice={{
          roomWords: 'Free by then, after the garlic.',
          goodWords: ['Good after the garlic.'],
          warnings: [
            {
              id: 'rotation',
              level: 'avoid',
              title: 'Its family was here lately',
              detail: 'Leeks were here.',
            },
          ],
        }}
      />,
    );
    expect(container.textContent).toBe(
      'Free by then, after the garlic. Good after the garlic.Its family was here lately. Leeks were here.',
    );
  });

  it('leave out what there is nothing to say about', () => {
    const { container } = render(
      <BedReasons choice={{ roomWords: '', goodWords: ['Manured in November.'], warnings: [] }} />,
    );
    expect(container.textContent).toBe('Manured in November.');
  });
});

describe('the beds to choose from', () => {
  const choice = (name: string, suits: BedChoice['suits']): BedChoice => ({
    bed: { id: name, name } as BedChoice['bed'],
    suits,
    isBest: false,
    repeat: 0,
    room: 'free',
    roomWords: 'Nothing in it.',
    goodWords: [],
    warnings: [],
  });
  const names = () =>
    screen
      .queryAllByRole('listitem')
      .map((row) => within(row).getByRole('button').textContent?.replace('Nothing in it.', ''));

  it('stand under how well they suit, and those that are better left wait', () => {
    const pick = vi.fn();
    const choices = [choice('Bed 4', 'good'), choice('Bed 2', 'possible'), choice('Bed 1', 'poor')];
    render(<BedChoices choices={choices} onPick={pick} />);
    expect(
      within(screen.getByRole('list', { name: 'Good places' })).getByText('Bed 4'),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('list', { name: 'Could work' })).getByText('Bed 2'),
    ).toBeTruthy();
    expect(names()).toEqual(['Bed 4', 'Bed 2']);
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 that are better left' }));
    expect(names()).toEqual(['Bed 4', 'Bed 2', 'Bed 1']);
    fireEvent.click(screen.getByRole('button', { name: /^Bed 1/ }));
    expect(pick).toHaveBeenCalledExactlyOnceWith(choices[2]);
  });

  it('can be there only to say why not', () => {
    const full = { ...choice('Bed 1', 'poor'), roomWords: 'No room for it.', isClosed: true };
    render(<BedChoices choices={[full]} onPick={vi.fn()} />);
    expect(screen.getByRole('listitem').textContent).toBe('Bed 1No room for it.');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('are all shown at once when none of them suits', () => {
    render(<BedChoices choices={[choice('Bed 1', 'poor')]} onPick={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Better not' })).toBeTruthy();
    expect(names()).toEqual(['Bed 1']);
  });
});

describe('a choice of one month', () => {
  it('names every month, and says which are marked', () => {
    const choose = vi.fn();
    render(<MonthField label="Sow in" value={3} usual={[3, 4]} onChange={choose} />);
    expect(screen.getByRole('group', { name: 'Sow in' })).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(12);
    expect(screen.getByRole('radio', { name: 'March, usual time', checked: true })).toBeTruthy();
    expect(screen.getByText('A bar marks the usual time.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'May' }));
    expect(choose).toHaveBeenCalledWith(5);
  });
});

describe('a dialog', () => {
  it('opens at its title, however far down its first control is', async () => {
    render(
      <Dialog open onClose={vi.fn()} title="Where will they go?">
        <p>A long list, still to come.</p>
      </Dialog>,
    );
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('dialog')));
  });

  it('stays when it came up by itself and a tap was meant for the page below', () => {
    const onClose = vi.fn();
    const question = (isUnasked: boolean) => (
      <Dialog open onClose={onClose} title="How much is left?" closeLabel="Skip" {...{ isUnasked }}>
        <p>Of your leek seed.</p>
      </Dialog>
    );
    const { rerender } = render(question(true));
    tapBeside();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(question(false));
    tapBeside();
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

/** On what lies behind a dialog. */
function tapBeside() {
  const backdrop = document.querySelector('.bg-scrim');
  if (!backdrop) throw new Error('No backdrop');
  fireEvent.pointerDown(backdrop);
  fireEvent.mouseDown(backdrop);
  fireEvent.click(backdrop);
}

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

  it('a picture leads the row and is part of what is pressed', () => {
    const open = vi.fn();
    render(
      <List label="Crops">
        <ListRow title="Leek" picture={<svg data-testid="tile" />} onSelect={open} />
      </List>,
    );
    const button = screen.getByRole('button', { name: 'Leek' });
    expect(button.firstElementChild?.contains(screen.getByTestId('tile'))).toBe(true);
    fireEvent.click(screen.getByTestId('tile'));
    expect(open).toHaveBeenCalledOnce();
  });

  it('a control at the end of a row has a target of its own', () => {
    const [open, add] = [vi.fn(), vi.fn()];
    const { container } = render(
      <List label="Crops">
        <ListRow
          title="Leek"
          onSelect={open}
          action={<IconButton icon={Plus} label="Leek on the list" pressed onClick={add} />}
        />
      </List>,
    );
    const control = screen.getByRole('button', { name: 'Leek on the list', pressed: true });
    fireEvent.click(control);
    expect(add).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Leek' }));
    expect(open).toHaveBeenCalledOnce();
    // It stands where the arrow would be.
    expect(container.querySelectorAll('svg')).toHaveLength(1);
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

describe('a row led by a tick box', () => {
  it('ticks and opens on their own', () => {
    const [tick, open] = [vi.fn(), vi.fn()];
    render(
      <List label="Jobs">
        <ListRow
          lead={<TickBox label="Done: sow broad beans" checked={false} onChange={tick} />}
          title="Sow broad beans"
          onSelect={open}
        />
      </List>,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Done: sow broad beans' }));
    expect(tick).toHaveBeenCalledWith(true);
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sow broad beans' }));
    expect(open).toHaveBeenCalledOnce();
    expect(tick).toHaveBeenCalledOnce();
  });
});

describe('a row that can be swiped', () => {
  function setUp() {
    const did = { done: vi.fn(), later: vi.fn(), open: vi.fn() };
    render(
      <List>
        <ListRow
          title="Sow radishes"
          onSelect={did.open}
          swipe={{
            right: { label: 'Done', icon: icons.LogIcon, run: did.done },
            left: { label: 'Later', icon: icons.TodayIcon, run: did.later },
          }}
        />
      </List>,
    );
    const row = screen.getByRole('button', { name: 'Sow radishes' });
    const at = (x: number, y: number, pointerType = 'touch', isPrimary = true) => ({
      clientX: x,
      clientY: y,
      pointerType,
      isPrimary,
    });
    /** How far the row stands aside. */
    const aside = () => (row.parentElement as HTMLElement).style.translate || '0px';
    /** A finger has clicked once. A key has not. */
    const tap = () => fireEvent.click(row, { detail: 1 });
    /** A finger that goes down, moves and is lifted. */
    const pull = (from: [number, number], to: [number, number], pointerType?: string) => {
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      fireEvent.pointerDown(row, at(...from, pointerType));
      for (const part of [0.1, 0.5, 1]) {
        const [x, y] = [from[0] + dx * part, from[1] + dy * part];
        fireEvent.pointerMove(row, at(x, y, pointerType));
      }
      fireEvent.pointerUp(row, at(...to, pointerType));
    };
    return {
      ...did,
      row,
      at,
      aside,
      tap,
      pull,
      /** The same, with the click that some browsers add. */
      drag(...finger: Parameters<typeof pull>) {
        pull(...finger);
        tap();
      },
    };
  }

  it('acts when it is pulled all the way, and does not open as well', () => {
    const { drag, done, later, open } = setUp();
    drag([100, 200], [260, 210]);
    expect(done).toHaveBeenCalledOnce();
    expect(later).not.toHaveBeenCalled();
    drag([300, 200], [120, 195]);
    expect(later).toHaveBeenCalledOnce();
    expect(done).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });

  it('names what letting go would do, once the row is on its way', () => {
    const { row, at } = setUp();
    fireEvent.pointerDown(row, at(100, 200));
    expect(screen.queryByText('Done')).toBeNull();
    fireEvent.pointerMove(row, at(150, 200));
    expect(screen.getByText('Done')).toBeTruthy();
  });

  it('follows the finger without a jump, also back past where it started', () => {
    const { row, at, aside } = setUp();
    fireEvent.pointerDown(row, at(100, 200));
    const places = [115, 105, 95].map((x) => {
      fireEvent.pointerMove(row, at(x, 200));
      return aside();
    });
    expect(places).toEqual(['5px', '-5px', '-15px']);
  });

  it('goes back when it is let go half-way', () => {
    const { drag, done, open, row, at, tap } = setUp();
    drag([100, 200], [180, 200]);
    expect(done).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    fireEvent.pointerDown(row, at(100, 200));
    fireEvent.pointerUp(row, at(100, 200));
    tap();
    expect(open).toHaveBeenCalledOnce();
  });

  it('still opens with a key after a pull', () => {
    const { pull, open, row } = setUp();
    pull([100, 200], [180, 200]);
    fireEvent.click(row, { detail: 0 });
    expect(open).toHaveBeenCalledOnce();
  });

  it('takes no notice of a second finger', () => {
    const { row, at, aside, done } = setUp();
    fireEvent.pointerDown(row, at(100, 200));
    fireEvent.pointerMove(row, at(170, 200));
    fireEvent.pointerDown(row, at(300, 205, 'touch', false));
    fireEvent.pointerMove(row, at(380, 205, 'touch', false));
    expect(aside()).toBe('60px');
    fireEvent.pointerUp(row, at(380, 205, 'touch', false));
    expect(aside()).toBe('60px');
    fireEvent.pointerUp(row, at(170, 200));
    expect(aside()).toBe('0px');
    expect(done).not.toHaveBeenCalled();
  });

  it('lets the page scroll, and leaves the edges of the screen to the phone', () => {
    const { drag, done, later } = setUp();
    drag([100, 200], [260, 420]);
    drag([10, 200], [260, 200]);
    drag([window.innerWidth - 10, 200], [500, 200]);
    drag([100, 200], [260, 200], 'mouse');
    expect(done).not.toHaveBeenCalled();
    expect(later).not.toHaveBeenCalled();
  });
});

describe('harvest amounts', () => {
  const bowl = { kind: 'rough', size: 'bowl' } as const;

  it('takes a rough size in one tap, and a number or a weight on request', () => {
    const change = vi.fn();
    render(<HarvestAmount value={bowl} onChange={change} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Trug' }));
    expect(change).toHaveBeenLastCalledWith({ kind: 'rough', size: 'trug' });
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Count or weigh it' }));
    fireEvent.click(screen.getByRole('button', { name: 'More: Weight' }));
    expect(change).toHaveBeenLastCalledWith({ kind: 'g', g: 50 });
  });

  it('asks first how many, for a crop that comes in pieces', () => {
    const change = vi.fn();
    render(<HarvestAmount counted="leeks" value={{ kind: 'count', n: 4 }} onChange={change} />);
    const four = screen.getByRole('radio', { name: '4' }) as HTMLInputElement;
    expect(screen.getByRole('group', { name: 'How many leeks' })).toBeTruthy();
    expect(four.checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: '6' }));
    expect(change).toHaveBeenLastCalledWith({ kind: 'count', n: 6 });
    expect(screen.queryByRole('radio', { name: 'Bowl' })).toBeNull();
  });

  it('opens on the way it was measured', () => {
    render(<HarvestAmount counted="leeks" value={{ kind: 'g', g: 750 }} onChange={vi.fn()} />);
    expect(screen.getByLabelText<HTMLInputElement>(/Weight/, { selector: 'input' }).value).toBe(
      '750',
    );
  });

  it('asks for a number and nothing else before there is an answer', () => {
    render(<HarvestAmount counted="leeks" value={{ kind: 'count', n: 0 }} onChange={() => {}} />);
    expect(screen.queryByLabelText('Another number', { selector: 'input' })).toBeNull();
  });

  it('takes any number, and shows one that is not on the strip', () => {
    const change = vi.fn();
    render(<HarvestAmount counted="leeks" value={{ kind: 'count', n: 37 }} onChange={change} />);
    const any = screen.getByLabelText<HTMLInputElement>('Another number', { selector: 'input' });
    expect(any.value).toBe('37');
    fireEvent.click(screen.getByRole('button', { name: 'More: Another number' }));
    expect(change).toHaveBeenLastCalledWith({ kind: 'count', n: 38 });
  });

  it('keeps the answer when a field that is not in use is left empty', () => {
    const change = vi.fn();
    render(<HarvestAmount value={bowl} onChange={change} />);
    fireEvent.click(screen.getByRole('button', { name: 'Count or weigh it' }));
    const weight = screen.getByLabelText<HTMLInputElement>(/Weight/, { selector: 'input' });
    fireEvent.focus(weight);
    fireEvent.change(weight, { target: { value: '' } });
    fireEvent.blur(weight);
    expect(change).not.toHaveBeenCalled();
  });

  it('comes to nothing at zero', () => {
    expect(isNoAmount({ kind: 'count', n: 0 })).toBe(true);
    expect(isNoAmount({ kind: 'g', g: 0 })).toBe(true);
    expect(isNoAmount({ kind: 'g', g: 50 })).toBe(false);
    expect(isNoAmount(bowl)).toBe(false);
  });
});

describe('what few people need', () => {
  it('waits behind a button, and a key goes on from there', () => {
    render(<More label="Weigh it">A scale</More>);
    expect(screen.queryByText('A scale')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Weigh it' }));
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.activeElement).toBe(screen.getByText('A scale'));
  });

  it('stays open once it was, and does not take the focus for that', () => {
    const { rerender } = render(<More label="Weigh it">A scale</More>);
    for (const isOpen of [true, false]) {
      rerender(
        <More label="Weigh it" isOpen={isOpen}>
          A scale
        </More>,
      );
      expect(screen.getByText('A scale')).toBeTruthy();
    }
    expect(document.activeElement).toBe(document.body);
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
    expect(onChange).toHaveBeenLastCalledWith(125, 'typed');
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

  it('a field that is rubbed out figure by figure does not stand for the last one', () => {
    const onCommit = vi.fn();
    render(<Width onCommit={onCommit} />);
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Width' });
    fireEvent.focus(field);
    for (const value of ['30', '3', '']) fireEvent.change(field, { target: { value } });
    expect(field.value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'More: Width' }));
    expect(field.value).toBe('301');
    expect(onCommit).toHaveBeenLastCalledWith(301);
  });

  describe('under a finger that scrolls the page from a button', () => {
    const hold = async (least: number) => {
      const onCommit = vi.fn();
      render(<Width onCommit={onCommit} />);
      const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Width' });
      const more = screen.getByRole('button', { name: 'More: Width' });
      fireEvent.pointerDown(more, { pointerType: 'touch' });
      await waitFor(() => expect(Number(field.value)).toBeGreaterThanOrEqual(least));
      fireEvent.pointerCancel(more, { pointerType: 'touch' });
      const left = Number(field.value);
      fireEvent.pointerUp(document.body, { pointerType: 'touch' }); // another one, elsewhere
      expect(Number(field.value)).toBe(left);
      expect(onCommit).toHaveBeenCalledExactlyOnceWith(left);
      return left;
    };

    it('leave the number as it was', async () => {
      expect(await hold(301)).toBe(300);
    });

    it('keep a number that it was held for before it slid off', async () => {
      expect(await hold(303)).toBeGreaterThanOrEqual(303);
    });
  });

  it('tells how each number came', () => {
    const onChange = vi.fn();
    render(<Stepper label="Width" value={90} onChange={onChange} />);
    const field = screen.getByRole('textbox', { name: 'Width' });
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '9' } });
    expect(onChange).toHaveBeenLastCalledWith(9, 'typed');
    fireEvent.change(field, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith(90, 'back');
    fireEvent.click(screen.getByRole('button', { name: 'Less: Width' }));
    expect(onChange).toHaveBeenLastCalledWith(89, 'stepped');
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

describe('steppers of a number in the records', () => {
  const show = (value: number, over: { decimals?: number } = {}) => {
    const onSave = vi.fn();
    const at = (recorded: number) => (
      <SavedStepper label="Litres" value={recorded} step={5} onSave={onSave} {...over} />
    );
    const { rerender } = render(at(value));
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Litres' });
    return {
      onSave,
      shown: () => field.value,
      more: () => fireEvent.click(screen.getByRole('button', { name: 'More: Litres' })),
      type(figures: string) {
        fireEvent.focus(field);
        fireEvent.change(field, { target: { value: figures } });
        fireEvent.blur(field);
      },
      /** What the records say changes, a moment after a tap or for another reason. */
      record: (recorded: number) => rerender(at(recorded)),
    };
  };

  it('show each step at once, and what the records say after an undo', () => {
    const { onSave, shown, more, record } = show(80);
    more();
    expect(onSave).toHaveBeenLastCalledWith(85);
    expect(shown()).toBe('85');
    record(85);
    expect(shown()).toBe('85');
    record(80);
    expect(shown()).toBe('80');
    more();
    expect(onSave).toHaveBeenLastCalledWith(85);
  });

  it('count every step, also when the ones before it are still being saved', () => {
    const { onSave, shown, more, record } = show(80);
    more();
    more();
    record(85);
    expect(shown()).toBe('90');
    more();
    expect(onSave).toHaveBeenLastCalledWith(95);
    record(90);
    record(95);
    expect(shown()).toBe('95');
    record(30);
    expect(shown()).toBe('30');
  });

  it('show a number as exactly as it is saved', () => {
    const { onSave, shown, type } = show(12);
    type('12.4');
    expect(shown()).toBe('12');
    expect(onSave).toHaveBeenLastCalledWith(12);
    type('13.6');
    expect(shown()).toBe('14');
    expect(onSave).toHaveBeenLastCalledWith(14);
  });

  it('can keep decimals', () => {
    const { onSave, shown, type } = show(6.5, { decimals: 1 });
    type('6.84');
    expect(shown()).toBe('6.8');
    expect(onSave).toHaveBeenCalledExactlyOnceWith(6.8);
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

  it('a short one is the same panel on a wide screen, and one key closes one of them', () => {
    const onClose = vi.fn();
    const page = (isOpen: boolean) => (
      <>
        <BottomSheet open title="Bed 4" size="half" onSizeChange={vi.fn()} onClose={onClose}>
          {null}
        </BottomSheet>
        <ShortSheet open={isOpen} title="View" onClose={() => onClose('View')}>
          <Button>Turn left</Button>
        </ShortSheet>
      </>
    );
    const { rerender } = render(page(true));
    expect(screen.getByRole('complementary', { name: 'View' }).textContent).toContain('Turn left');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledExactlyOnceWith('View');
    rerender(page(false));
    expect(screen.queryByRole('complementary', { name: 'View' })).toBeNull();
  });

  it('show a form from its top, and are back where they were when it closes', () => {
    const sheet = (about: string, instead?: string, open = true) => (
      <BottomSheet
        open={open}
        title="Bed"
        size="half"
        about={about}
        instead={instead}
        onSizeChange={vi.fn()}
        onClose={vi.fn()}
      >
        {null}
      </BottomSheet>
    );
    const { rerender } = render(sheet('bed 4'));
    const panel = () => screen.getByRole('complementary');
    const scrollTo = (y: number) => {
      panel().scrollTop = y;
      fireEvent.scroll(panel());
    };
    const placeIn = (about: string, instead?: string) => {
      rerender(sheet(about, instead));
      return panel().scrollTop;
    };
    scrollTo(300);
    expect(placeIn('bed 4', 'plant')).toBe(0);
    scrollTo(500);
    expect(placeIn('bed 4')).toBe(300);
    expect(placeIn('bed 5')).toBe(0);
    expect(placeIn('bed 5', 'plant')).toBe(0);
    expect(placeIn('bed 5')).toBe(0);
    // Closed and opened again, it starts at its top, and has nowhere else to go back to.
    scrollTo(260);
    rerender(sheet('bed 5', undefined, false));
    expect(placeIn('bed 5')).toBe(0);
    expect(placeIn('bed 5', 'plant')).toBe(0);
    expect(placeIn('bed 5')).toBe(0);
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

  it('says what stands at the end of the row of a setting along with its details', () => {
    const packet = { label: 'Musselburgh', detail: '2023, some left', checked: false };
    const stamp = (
      <SeedStamp judged={{ state: 'test-first', nextUse: '2027-03-12' }} today="2026-12-24" />
    );
    render(<SwitchRow {...packet} aside={stamp} onChange={() => {}} />);
    const control = screen.getByRole('switch', { name: 'Musselburgh' });
    const notes = control.getAttribute('aria-describedby')?.split(' ') ?? [];
    const said = notes.map((id) => document.getElementById(id)?.textContent);
    expect(said).toEqual(['2023, some left', 'Test first']);
  });
});

describe('how sure a forecast is', () => {
  it('is a word, and as many solid bars', () => {
    for (const [confidence, word, bars] of [
      ['high', 'Firm', 3],
      ['medium', 'Rough estimate', 2],
      ['low', 'Early guess', 1],
    ] as const) {
      const { container, unmount } = render(<SurenessStamp confidence={confidence} />);
      expect(screen.getByText(word)).toBeTruthy();
      expect(container.querySelectorAll('rect[fill="currentColor"]')).toHaveLength(bars);
      unmount();
    }
  });
});

describe('our own icons', () => {
  const drawn = Object.entries(icons).filter(([name]) => name.endsWith('Icon'));

  it('there are ten, for the four tabs, the four main actions, the sketch and frost', () => {
    expect(drawn.map(([name]) => name).sort()).toEqual([
      'ConditionIcon',
      'FrostIcon',
      'JournalIcon',
      'LogIcon',
      'PlanIcon',
      'PlantIcon',
      'PlotIcon',
      'SketchIcon',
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

describe('the water amount', () => {
  const defaults = {
    soil: 'loam',
    wateringMethod: 'can',
    canLitres: 10,
    hoseLitresPerMin: 12,
  } as const;
  const show = (
    value?: Pick<WateringEvent, 'kind' | 'litres'> & Partial<Pick<WateringEvent, 'method'>>,
    over = {},
  ) => {
    const onChange = vi.fn();
    const event = value && { method: 'can' as const, ...value };
    render(<WaterAmount value={event} defaults={{ ...defaults, ...over }} onChange={onChange} />);
    return onChange;
  };
  const checked = () =>
    screen
      .getAllByRole<HTMLInputElement>('radio')
      .filter((r) => r.checked)
      .map((r) => r.value);

  it('takes each tap as a whole answer', () => {
    const onChange = show();
    expect(checked()).toEqual([]);
    fireEvent.click(screen.getByRole('radio', { name: 'Good soak' }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'soak' });
    fireEvent.click(screen.getByRole('radio', { name: '3' }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'cans', cans: 3 });
  });

  it('shows what was written down, and the way it was measured', () => {
    show({ kind: 'cans', litres: 40 });
    expect(checked()).toEqual(['4']);
    expect(screen.queryByText('Minutes with the hose')).toBeNull();
    expect(screen.getByRole('button', { name: 'Measure it another way' })).toBeTruthy();
  });

  it('opens the other way to measure when that is how it was measured', () => {
    show({ kind: 'minutes', litres: 60, method: 'hose' });
    expect(checked()).toEqual(['5']);
    expect(screen.getByText('Minutes with the hose')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Measure it another way' })).toBeNull();
  });

  it('puts minutes first where nobody carries a can', () => {
    show(undefined, { wateringMethod: 'drip' });
    expect(screen.getByText('Minutes of the drip line')).toBeTruthy();
    expect(screen.queryByText('Cans of 10 litres')).toBeNull();
  });

  it('does not count the minutes of a hose by the flow of a drip line', () => {
    const drip = { wateringMethod: 'drip', hoseLitresPerMin: 2 };
    show({ kind: 'minutes', litres: 60, method: 'hose' }, drip);
    expect(checked()).toEqual([]);
    cleanup();
    show({ kind: 'minutes', litres: 60, method: 'drip' }, drip);
    expect(checked()).toEqual(['30']);
  });

  it('takes the litres it shows for a soak as an answer too, when they are typed', () => {
    const onChange = show({ kind: 'soak', litres: 100 });
    fireEvent.click(screen.getByRole('button', { name: 'Measure it another way' }));
    const litres = screen.getByRole('textbox', { name: 'Litres' });
    fireEvent.focus(litres);
    fireEvent.blur(litres);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.focus(litres);
    for (const value of ['10', '100']) fireEvent.change(litres, { target: { value } });
    fireEvent.blur(litres);
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ kind: 'litres', litres: 100 });
  });

  it('takes litres in steps, but never none at all', () => {
    const onChange = show({ kind: 'litres', litres: 5 });
    const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    press('More: Litres');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'litres', litres: 10 });
    press('Less: Litres');
    press('Less: Litres');
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'litres', litres: 1 });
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

  it('joins the dashed level up wherever it steps', () => {
    const ahead = [0.5, 0.2, 0.2, 0.8].map((dryness, i) =>
      day(`2026-06-1${i}`, { when: 'forecast', dryness }),
    );
    const { container } = render(
      <WaterChart label="Water" days={[day('2026-06-09', { dryness: 0.4 }), ...ahead]} />,
    );
    const sides = [...container.querySelectorAll('[data-bar="spare"]')].map(({ className }) =>
      ['l', 'r'].filter((side) => className.includes(`border-${side}-`)).join(''),
    );
    // Today is solid. After it, the higher of two neighbours draws the side between them.
    expect(sides).toEqual(['', '', 'l', 'r', '']);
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

describe('the sun chart', () => {
  const draw = (months: SunChartMonth[]) =>
    render(<SunChart label="Sun on Bed 4 in each month" months={months} month={2} />).container;
  const heights = (container: HTMLElement, of: string) =>
    [...container.querySelectorAll<HTMLElement>(`[data-bar="${of}"]`)].map((bar) =>
      Number.parseFloat(bar.style.height),
    );
  /** Half a year is enough. */
  const months = [0, 3, 4.6, 13, 14, 10].map((hours, i) => ({
    hours,
    openHours: [4, 6, 9, 13, 14, 14][i] ?? 0,
  }));

  it('stands the sun and the shade on each other, up to the length of the day', () => {
    const container = draw(months);
    const [february, march, april, may, june] = heights(container, 'sun') as number[];
    expect(heights(container, 'sun')).toHaveLength(5); // none in January
    expect(may).toBe(5);
    expect(april).toBeCloseTo((13 / 14) * 5);
    // There is no shade in April and May.
    const kept = heights(container, 'kept');
    expect(kept).toHaveLength(4);
    expect(kept[1]).toBe(february);
    expect((march ?? 0) + (kept[2] ?? 0)).toBeCloseTo((9 / 14) * 5);
    expect((june ?? 0) + (kept[3] ?? 0)).toBe(5);
  });

  it('gives the figures under the months, and as words to a screen reader', () => {
    draw(months);
    const items = within(screen.getByRole('list', { name: 'Sun on Bed 4 in each month' }));
    expect(items.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'January: 0 of 4 hours in the sunJ0',
      'February: 3 of 6 hours in the sunF3',
      'March: 5 of 9 hours in the sunM5',
      'April: 13 hours in the sunA13',
      'May: 14 hours in the sunM14',
      'June: 10 of 14 hours in the sunJ10',
    ]);
    expect(items.getByText('F').className).toContain('bg-ink');
    expect(screen.getByText('in shade')).toBeTruthy();
  });

  it('leaves the shade out of its key where there is none', () => {
    draw([{ hours: 8.8, openHours: 9 }]);
    expect(screen.queryByText('in shade')).toBeNull();
    expect(screen.getByText(/January/).textContent).toBe('January: 9 hours in the sun');
  });
});

describe('the level chart', () => {
  const day = (date: string, levelL: number, over: Partial<LevelChartDay> = {}): LevelChartDay => ({
    date,
    when: 'past',
    levelL,
    drawnL: 0,
    ...over,
  });
  const heights = (container: HTMLElement, of: string) =>
    [...container.querySelectorAll<HTMLElement>(`[data-bar="${of}"]`)].map((bar) =>
      Number.parseFloat(bar.style.height),
    );
  const draw = (days: LevelChartDay[], capacityL = 200) =>
    render(<LevelChart label="How much is in it" days={days} capacityL={capacityL} />).container;

  it('stands each day between the foot and the rim, whatever the size', () => {
    const [half, full, over] = heights(
      draw([day('2026-06-08', 100), day('2026-06-09', 200), day('2026-06-10', 230)]),
      'level',
    );
    expect(half).toBeCloseTo((full as number) / 2);
    expect(over).toBe(full);
    const [tank] = heights(draw([day('2026-06-08', 100)], 1000), 'level');
    expect(tank).toBeCloseTo((full as number) / 10);
    expect(screen.getAllByRole('img', { name: 'How much is in it' })).toHaveLength(2);
  });

  it('stacks what was taken out on what it left, up to the rim', () => {
    const days = [day('2026-06-08', 100, { drawnL: 40 }), day('2026-06-09', 180, { drawnL: 60 })];
    const container = draw(days);
    const [left] = heights(container, 'level') as [number];
    const [forty, sixty] = heights(container, 'taken');
    expect(forty).toBeCloseTo(left * 0.4);
    // There was only room for 20 litres above what it left, so the rest came in on the day itself.
    expect(sixty).toBeCloseTo(left * 0.2);
    expect(screen.getByText('taken out')).toBeTruthy();
  });

  it('dashes what is still to come, and joins it up only at a real step', () => {
    const ahead = [96, 92, 180, 176].map((levelL, i) =>
      day(`2026-06-1${i}`, levelL, { when: 'forecast', drawnL: 4 }),
    );
    const container = draw([day('2026-06-09', 100, { when: 'today' }), ...ahead]);
    const bars = [...container.querySelectorAll('[data-bar="level"]')].map((b) => b.className);
    expect(bars.map((c) => c.includes('border-dashed'))).toEqual([false, true, true, true, true]);
    expect(bars.map((c) => /border-[lr]-/.test(c))).toEqual([false, false, false, true, false]);
    // What will be used is a guess, so it is in the level and not a bar of its own.
    expect(heights(container, 'taken')).toEqual([]);
    expect(screen.queryByText('taken out')).toBeNull();
    expect(screen.getByText('If you use it as now')).toBeTruthy();
  });
});

describe('where water comes from', () => {
  const butts = new Map([
    ['a', { name: 'Shed butt', levelL: 104, capacityL: 200 }],
    ['b', { name: 'Old butt', levelL: 3, capacityL: 100 }],
  ]);

  it('is the tap or one of the butts, with what is in the one that is chosen', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <WaterSource butts={butts} value={undefined} onChange={onChange} />,
    );
    const names = screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent);
    expect(names).toEqual(['Tap', 'Shed butt', 'Old butt']);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Tap' }).checked).toBe(true);
    expect(screen.queryByText(/It now holds/)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Shed butt' }));
    expect(onChange).toHaveBeenLastCalledWith('a');

    rerender(<WaterSource butts={butts} value="a" onChange={onChange} />);
    expect(screen.getByText('It now holds about 100 of 200 litres.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Tap' }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    rerender(<WaterSource butts={butts} value="b" onChange={onChange} />);
    expect(screen.getByText('It is empty now, as far as the app can tell.')).toBeTruthy();
  });

  it('is not asked while there is only the tap', () => {
    const { container } = render(
      <WaterSource butts={new Map()} value={undefined} onChange={() => {}} />,
    );
    expect(container.textContent).toBe('');
  });
});

it('puts a drawing over the words of a strip, which keep their names', () => {
  render(
    <SegmentedControl
      label="How full does it look?"
      value=""
      onChange={() => {}}
      options={[
        { value: '0', label: 'Empty', mark: <ButtGauge fill={0} /> },
        { value: '1', label: 'Full', mark: <ButtGauge fill={1} /> },
      ]}
    />,
  );
  const cells = screen.getAllByRole('radio');
  expect(cells.map((c) => (c as HTMLInputElement).checked)).toEqual([false, false]);
  expect(screen.getByRole('radio', { name: 'Full' })).toBe(cells[1]);
  expect(cells[1]?.closest('label')?.querySelector('svg')).toBeTruthy();
});

describe('weather icons', () => {
  it('has one for every kind of weather, and leaves the word to the words beside it', () => {
    for (const conditions of Object.keys(conditionLabels) as Conditions[]) {
      const { container } = render(<WeatherIcon conditions={conditions} />);
      expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    }
  });
});

describe('balance bars', () => {
  const bars = [
    { label: 'Rain', value: 5, look: 'water' },
    { label: 'Lost to sun and wind', value: 20, look: 'lost' },
    { label: 'Rain in the next two days', value: 0, look: 'ahead' },
  ] as const;
  const widths = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>('[style]')].map((bar) => bar.style.width);

  it('share one scale, and each has its figure and its word', () => {
    const { container } = render(<BalanceBars label="Last 7 days" unit="mm" bars={bars} />);
    expect(screen.getByRole('list', { name: 'Last 7 days' })).toBeTruthy();
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      '5 mmRain',
      '20 mmLost to sun and wind',
      '0 mmRain in the next two days',
    ]);
    expect(widths(container)).toEqual(['25%', '100%', '0%']);
  });

  it('do not pretend to be more exact than a rain gauge', () => {
    const rain = [{ label: 'Rain', value: 0.1 + 0.2, look: 'water' }] as const;
    render(<BalanceBars label="Last 7 days" unit="mm" bars={rain} />);
    expect(screen.getByRole('listitem').textContent).toBe('0.3 mmRain');
  });

  it('stand when there is nothing to show', () => {
    const nothing = [{ label: 'Rain', value: 0, look: 'water' }] as const;
    const { container } = render(<BalanceBars label="Last 7 days" unit="mm" bars={nothing} />);
    expect(widths(container)).toEqual(['0%']);
  });
});

describe('date dots', () => {
  it('stack where they would cover each other, lowest place first', () => {
    expect(stackDots([0, 1, 2, 10, 11, 40], 5)).toEqual([0, 1, 2, 0, 1, 0]);
    expect(stackDots([3, 3, 3], 5)).toEqual([0, 1, 2]);
    expect(stackDots([], 5)).toEqual([]);
  });

  it('draw one dot a year, and say the same in words', () => {
    const { container } = render(
      <DateDots
        label="Last frost in spring"
        dates={['2026-04-02', '2026-04-16', '2026-04-16', '2026-05-03']}
        marks={[{ date: '2026-04-16', label: 'Usually' }]}
      />,
    );
    expect(container.querySelectorAll('circle')).toHaveLength(4);
    const places = [...container.querySelectorAll('circle')].map((dot) =>
      ['cx', 'cy'].map((side) => dot.getAttribute(side)).join(),
    );
    expect(new Set(places).size).toBe(4);
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Last frost in spring in 4 past years, from 2 Apr to 3 May. Usually 16 Apr.',
    );
  });

  it('do not count a date that matters among the years', () => {
    const marks = [{ date: '2026-05-20', label: 'Yours' }];
    const words = (dates: string[]) => {
      const { unmount } = render(<DateDots label="Last frost" dates={dates} marks={marks} />);
      const said = screen.getByRole('img').getAttribute('aria-label');
      unmount();
      return said;
    };
    expect(words(['2026-04-02', '2026-04-20'])).toBe(
      'Last frost in 2 past years, from 2 to 20 Apr. Yours 20 May.',
    );
    expect(words(['2026-04-02'])).toBe('Last frost in 1 past year, on 2 Apr. Yours 20 May.');
    expect(words([])).toBe('Last frost: no years on record. Yours 20 May.');
  });

  it('draw nothing without a date', () => {
    const { container } = render(<DateDots label="Last frost" dates={[]} marks={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('fly their flags so that none hides the pole of another', () => {
    const wide = (...places: number[]) => places.map((at) => ({ at, width: 0.36 }));
    // Spring: the later one is on top, and both fly to the left.
    expect(flyFlags(wide(0.5, 0.8))).toEqual([
      { n: 1, isLeft: true },
      { n: 0, isLeft: true },
    ]);
    // The first one is close to the edge, so it can only fly to the right.
    expect(flyFlags(wide(0.55, 0.1))).toEqual([
      { n: 1, isLeft: false },
      { n: 0, isLeft: true },
    ]);
    // With dates of my own there are three, and just enough room for the short one on the left.
    const [usually, safe, yours] = [
      { at: 0.48, width: 0.34 },
      { at: 0.78, width: 0.37 },
      { at: 0.29, width: 0.28 },
    ];
    expect(flyFlags([usually, safe, yours])).toEqual([
      { n: 1, isLeft: true },
      { n: 0, isLeft: true },
      { n: 2, isLeft: true },
    ]);
    expect(flyFlags([])).toEqual([]);
  });

  it('let the flag stick out that does so least, when there is no room for all', () => {
    expect(flyFlags([{ at: 0.3, width: 0.9 }])).toEqual([{ n: 0, isLeft: false }]);
    expect(flyFlags([{ at: 0, width: 1.1 }])).toEqual([{ n: 0, isLeft: false }]);
  });
});

describe('notices', () => {
  it('have a heading, what to do and an action', () => {
    const press = vi.fn();
    render(
      <Notice
        icon={icons.FrostIcon}
        title="Frost tonight"
        urgent
        action={
          <Button variant="secondary" onClick={press}>
            They’re covered
          </Button>
        }
      >
        Cover the courgettes in Bed 4.
      </Notice>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Frost tonight' })).toBeTruthy();
    expect(screen.getByText('Cover the courgettes in Bed 4.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'They’re covered' }));
    expect(press).toHaveBeenCalledOnce();
  });
});

describe('toasts', () => {
  it('can offer a second thing to do, and go when either is taken', async () => {
    const [undo, change] = [vi.fn(), vi.fn()];
    render(<Toaster />);
    act(() => {
      showToast({
        title: 'Watered 3 beds',
        action: { label: 'Undo', run: undo },
        otherAction: { label: 'Change amount', run: change },
      });
    });
    const words = await screen.findByText('Watered 3 beds');
    expect(screen.getByText('Undo')).toBeTruthy();
    fireEvent.click(screen.getByText('Change amount'));
    expect(change).toHaveBeenCalledOnce();
    expect(undo).not.toHaveBeenCalled();
    await waitFor(() => expect(words.isConnected).toBe(false));
  });

  it('make way for the next one when there is nothing to press in them', async () => {
    render(<Toaster />);
    act(() => void showToast({ title: 'Backup saved' }));
    const first = await screen.findByText('Backup saved');
    act(() => void showToast({ title: 'List copied' }));
    await waitFor(() => expect(first.isConnected).toBe(false));
    expect(screen.getByText('List copied')).toBeTruthy();
  });

  it('keep an Undo for its whole time, but not more than that beside a newer one', async () => {
    const undo = vi.fn();
    render(<Toaster />);
    act(
      () =>
        void showToast({
          title: 'Watered 3 beds',
          detail: 'About 54 litres',
          action: { label: 'Undo', run: undo },
          otherAction: { label: 'Change amount', run: () => {} },
        }),
    );
    expect(await screen.findByText('About 54 litres')).toBeTruthy();
    act(() => void showToast({ title: 'List copied', detail: 'Paste it into a note.' }));
    const newer = await screen.findByText('List copied');
    expect(screen.getByText('Paste it into a note.')).toBeTruthy();
    expect(screen.getByText('Watered 3 beds')).toBeTruthy();
    expect(screen.queryByText('About 54 litres')).toBeNull();
    expect(screen.queryByText('Change amount')).toBeNull();
    // It does not grow again under a thumb when the other one goes.
    fireEvent.click(screen.getAllByLabelText('Dismiss')[0] as HTMLElement);
    await waitFor(() => expect(newer.isConnected).toBe(false));
    expect(screen.queryByText('About 54 litres')).toBeNull();
    fireEvent.click(screen.getByText('Undo'));
    expect(undo).toHaveBeenCalledOnce();
  });
});

describe('the year chart', () => {
  it('says every date in words, and hides the bars from a screen reader', () => {
    const { container } = render(
      <YearChart
        today="2026-05-14"
        bars={[
          {
            label: 'Sow indoors',
            when: 'mid Feb to early Apr',
            look: 'indoors',
            windows: [{ from: '2026-02-15', to: '2026-04-05' }],
          },
        ]}
      />,
    );
    expect(screen.getByRole('listitem').textContent).toBe('Sow indoorsmid Feb to early Apr');
    const drawn = [...container.querySelectorAll('[style]')];
    expect(drawn.length).toBe(2); // the bar and today
    expect(drawn.every((el) => el.closest('[aria-hidden]'))).toBe(true);
  });
});

const christmas = '2026-12-25';

/** Open or at rest, and with a winter of frost. */
function Strip({ isAtRest, from = christmas }: { isAtRest?: boolean; from?: string }) {
  const [date, setDate] = useState(from);
  const [isOpen, setOpen] = useState(!isAtRest);
  return (
    <MonthStrip
      label="Date shown on the plot"
      date={date}
      today={christmas}
      flagOn={(day) => `Flag on ${day}`}
      spoken={`${date} in words`}
      frost={[{ window: { from: '2026-11-05', to: '2027-04-20' }, risk: 'usual' }]}
      onChange={(day) => {
        setDate(day);
        setOpen(true);
      }}
      onOpen={isOpen ? undefined : () => setOpen(true)}
    />
  );
}

describe('the month strip', () => {
  const today = christmas;

  /** Twelve months of 30 px, from the edge of the screen. */
  function show(strip: ReactElement) {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: 360 }),
    );
    render(strip);
    const slider = () => screen.getByRole('slider', { name: 'Date shown on the plot' });
    const paper = screen.getByText(/^Flag on/).closest('.touch-none') as HTMLElement;
    return {
      date: () => slider().getAttribute('aria-valuetext')?.split(' ')[0],
      slider,
      press: (x: number) =>
        fireEvent.pointerDown(paper, { clientX: x, isPrimary: true, button: 0 }),
      move: (x: number) => fireEvent.pointerMove(paper, { clientX: x }),
      lift: (x: number) => {
        fireEvent.pointerUp(paper);
        fireEvent.click(paper, { clientX: x, detail: 1 });
      },
    };
  }
  afterEach(() => vi.restoreAllMocks());

  it('goes to the week nearest to where it is tapped', () => {
    const strip = show(<Strip />);
    strip.press(255);
    strip.lift(255);
    expect(strip.date()).toBe('2026-09-18'); // Friday, as today is
  });

  it('follows a finger, also past its ends, and stays where it was let go', () => {
    const strip = show(<Strip />);
    strip.press(350);
    strip.move(345); // still a tap
    expect(strip.date()).toBe(today);
    strip.move(195);
    expect(strip.date()).toBe('2026-07-17');
    strip.move(-40);
    expect(strip.date()).toBe('2026-01-02');
    strip.move(45);
    strip.lift(195); // the click that a mouse sends after a drag
    expect(strip.date()).toBe('2026-02-13');
  });

  it('at rest is a button that a tap opens without a change of date', () => {
    const strip = show(<Strip isAtRest />);
    expect(screen.queryByRole('slider')).toBeNull();
    strip.press(30);
    strip.lift(30);
    expect(strip.date()).toBe(today);
  });

  it('at rest is opened by a key too, and what takes its place has the focus then', () => {
    const strip = show(<Strip isAtRest />);
    const button = screen.getByRole('button', { name: `Flag on ${today}. Show another date` });
    button.focus();
    fireEvent.click(button);
    expect(strip.date()).toBe(today);
    expect(document.activeElement).toBe(strip.slider());
  });

  it('at rest goes along with a finger that pulls to the side', () => {
    const strip = show(<Strip isAtRest />);
    strip.press(354);
    strip.move(255);
    expect(strip.date()).toBe('2026-09-18');
  });

  it('takes the keys of a slider, from the first week of its year to the last', () => {
    const strip = show(<Strip from="2027-06-04" />);
    const { max, min } = strip.slider() as HTMLInputElement;
    fireEvent.change(strip.slider(), { target: { value: '0' } });
    expect([min || '0', strip.date()]).toEqual(['0', '2027-01-01']);
    fireEvent.change(strip.slider(), { target: { value: max } });
    expect(strip.date()).toBe('2027-12-31');
  });

  it('marks today in its own year only, and not under the flag', () => {
    const marks = (from: string) => {
      const { container, unmount } = render(<Strip from={from} />);
      const count = container.querySelectorAll('.w-2.bg-ink').length;
      unmount();
      return count;
    };
    expect([marks(today), marks('2026-06-05'), marks('2027-06-04')]).toEqual([0, 1, 0]);
  });

  it('draws a winter of frost at both ends of the year', () => {
    const { container } = render(<Strip />);
    expect(container.querySelectorAll('[data-frost="usual"]').length).toBe(2);
  });
});

describe('steps between two ends', () => {
  it('says what each of them does, and takes none past an end', () => {
    const back = vi.fn();
    render(
      <StepBetween
        label="Year"
        less={{ label: 'Year before', onPress: back }}
        more={{ label: 'Year after', onPress: undefined }}
      >
        2027
      </StepBetween>,
    );
    const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
    expect(screen.getByRole('group', { name: 'Year' }).textContent).toBe('2027');
    fireEvent.click(button('Year before'));
    expect(back).toHaveBeenCalledOnce();
    expect([button('Year before'), button('Year after')].map((b) => b.disabled)).toEqual([
      false,
      true,
    ]);
  });
});

describe('the key of a layer', () => {
  it('has the colour of the map beside each word, and dashes for what is empty', () => {
    render(
      <MapKey>
        <MapKeyItem fill="var(--rot-legume)" letter="L">
          Peas and beans
        </MapKeyItem>
        <MapKeyItem>Nothing yet</MapKeyItem>
      </MapKey>,
    );
    const [first, second] = screen.getAllByRole('listitem');
    expect(first?.textContent).toBe('LPeas and beans');
    expect(first?.querySelector('span')?.style.background).toBe('var(--rot-legume)');
    expect(second?.querySelector('span')?.className).toContain('border-dashed');
  });
});
