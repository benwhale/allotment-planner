import { act, cleanup, render, screen } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { HELD_TAP } from '../map';
import { useSingleTaps } from './taps';

/** What is under the finger, and when. */
let under: () => Element | null = () => null;
let clock = 0;
const heard: string[] = [];
const hear = (word: string) => () => void heard.push(word);

function Page({ children }: { children: ReactNode }) {
  useSingleTaps();
  return children;
}

/** "Cancel", which makes way for "Undo" as soon as it is pressed. */
function Bar() {
  const [isOpen, setIsOpen] = useState(true);
  return isOpen ? (
    <button key="cancel" type="button" onClick={() => setIsOpen(false)}>
      Cancel
    </button>
  ) : (
    <button
      key="undo"
      type="button"
      onPointerDown={hear('down on undo')}
      onPointerUp={hear('up from undo')}
      onClick={hear('undo')}
    >
      Undo
    </button>
  );
}

const wholePress = ['down on undo', 'up from undo', 'undo'];

const button = (name: string) => screen.getByRole('button', { name });

/** One press as a browser tells of it, on what is under the finger when it comes down. */
async function press({ after = 100, pointerType = 'touch', count = 1, x = 100 } = {}) {
  clock += after;
  const target = under();
  const place = { bubbles: true, cancelable: true, clientX: x, clientY: 100 };
  const events = [
    new PointerEvent('pointerdown', { ...place, pointerType }),
    new MouseEvent('mousedown', { ...place, detail: count }),
    new PointerEvent('pointerup', { ...place, pointerType }),
    new MouseEvent('mouseup', { ...place, detail: count }),
    new MouseEvent('click', { ...place, detail: count }),
  ];
  await act(async () => {
    for (const event of events) {
      Object.defineProperty(event, 'timeStamp', { value: clock });
      target?.dispatchEvent(event);
    }
  });
}

beforeEach(() => {
  clock = 1000;
  heard.length = 0;
  document.elementFromPoint = () => under();
});
afterEach(cleanup);

const openBar = () => {
  render(
    <Page>
      <Bar />
    </Page>,
  );
  under = () => screen.getByRole('button');
};

it('keeps the second of two quick taps from the button that comes up under it', async () => {
  openBar();
  await press();
  expect(button('Undo')).toBeTruthy();
  await press({ after: 300 });
  expect(heard).toEqual([]);
  // The one after that is meant.
  await press({ after: 300 });
  expect(heard).toEqual(wholePress);
});

it('lets a tap through that comes later, or elsewhere', async () => {
  openBar();
  await press();
  await press({ after: 500 });
  expect(heard).toEqual(wholePress);
  cleanup();
  heard.length = 0;
  openBar();
  await press();
  await press({ x: 160 });
  expect(heard).toEqual(wholePress);
});

it('leaves two taps on the same button to that button, and one beside it to its neighbour', async () => {
  render(
    <Page>
      <button type="button" onClick={hear('more')}>
        <span>More</span>
      </button>
      <button type="button" onClick={hear('less')}>
        Less
      </button>
    </Page>,
  );
  under = () => button('More');
  await press();
  under = () => screen.getByText('More'); // what is drawn on it is part of it
  await press();
  expect(heard).toEqual(['more', 'more']);
  // The finger is on the next one now, but the first is still where it was.
  document.elementFromPoint = () => button('More');
  under = () => button('Less');
  await press({ x: 110 });
  expect(heard).toEqual(['more', 'more', 'less']);
});

it('keeps the second click of a mouse from the button, but lets its button come up', async () => {
  const mouse = { pointerType: 'mouse' };
  openBar();
  await press(mouse);
  await press({ ...mouse, count: 2 });
  expect(heard).toEqual(['down on undo', 'up from undo']);
  heard.length = 0;
  // Two clicks that are not a double one are two clicks.
  await press(mouse);
  expect(heard).toEqual(wholePress);
});

it('has nothing against keys, also right after a tap that was stopped', async () => {
  openBar();
  await press();
  await press();
  expect(heard).toEqual([]);
  button('Undo').click(); // as Enter does
  expect(heard).toEqual(['undo']);
});

it('takes the map for one thing, but not what comes up in front of it', async () => {
  render(
    <Page>
      <div data-own-taps>
        <button type="button" onClick={hear('bed 1')}>
          Bed 1
        </button>
        <button type="button" onClick={hear('bed 2')}>
          Bed 2
        </button>
      </div>
      <button type="button" onClick={hear('water')}>
        Water
      </button>
    </Page>,
  );
  under = () => button('Bed 1');
  await press();
  under = () => button('Bed 2'); // the map has moved
  await press();
  expect(heard).toEqual(['bed 1', 'bed 2']);
  // The map is told, and nothing else is.
  document.addEventListener(HELD_TAP, (e) => heard.push(`held at ${(e as MouseEvent).clientX}`), {
    capture: true,
    once: true,
  });
  under = () => button('Water');
  await press({ x: 110 });
  expect(heard).toEqual(['bed 1', 'bed 2', 'held at 110']);
});
