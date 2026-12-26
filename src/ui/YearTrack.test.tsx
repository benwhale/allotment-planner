import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { type YearSpan, YearTrack } from './YearTrack';

const drawn = (span: Partial<YearSpan>) => {
  const spans: YearSpan[] = [{ look: 'ground', from: null, to: null, ...span }];
  const { container } = render(<YearTrack year={2027} spans={spans} today="2026-12-26" />);
  const bar = container.querySelector<HTMLElement>('[data-span]');
  return bar && [bar.dataset.span, bar.style.left, bar.style.width];
};

it('draws what is in the year, and lets it run off the edges', () => {
  expect(drawn({ from: '2027-04-01', to: '2027-07-01' })).toEqual(['ground', '25%', '25%']);
  expect(drawn({ look: 'harvest', isPlanned: true, from: '2027-07-01' })).toEqual([
    'planned harvest',
    '50%',
    '52%',
  ]);
  expect(drawn({})).toEqual(['ground', '-2%', '104%']);
  expect(drawn({ to: '2027-01-01' })).toBeNull();
  expect(drawn({ from: '2028-01-01' })).toBeNull();
});
