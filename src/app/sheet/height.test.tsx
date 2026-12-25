import { cleanup, render } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, expect, it } from 'vitest';
import { SheetLift, useReportedHeight, useSheetHeight } from './height';

afterEach(cleanup);

function Sheet({ name, px }: { name: string; px: number }) {
  const report = useReportedHeight(name);
  useEffect(() => report(px), [report, px]);
  return null;
}

let covered = 0;
function Covered() {
  covered = useSheetHeight();
  return null;
}

const screenWith = (view: number, bed: number) => (
  <>
    <Sheet name="view" px={view} />
    <Sheet name="bed" px={bed} />
    <Covered />
    <SheetLift />
  </>
);
const lift = () => document.documentElement.style.getPropertyValue('--sheet-lift');

it('one sheet can go while another comes, and the map always knows how much is covered', () => {
  const { rerender } = render(screenWith(300, 0));
  expect(covered).toBe(300);
  rerender(screenWith(120, 200));
  expect(covered).toBe(200);
  rerender(screenWith(0, 340));
  expect(covered).toBe(340);
  rerender(screenWith(0, 0));
  expect(covered).toBe(0);
});

it('a notice rises with a sheet, and stays down when the sheet leaves no room above it', () => {
  const { rerender } = render(screenWith(0, 300));
  expect(lift()).toBe('300px');
  rerender(screenWith(0, window.innerHeight * 0.9));
  expect(lift()).toBe('0px');
});
