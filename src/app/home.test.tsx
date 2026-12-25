import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it } from 'vitest';
import { db, repo, seedIfEmpty } from '@/db';
import { aPlot } from '@/test/db';
import { Home } from './Home';

afterEach(async () => {
  cleanup();
  await db.delete();
});

const open = async () => {
  await repo.setSetting('pinnedTab', 'journal');
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/welcome" element={<p>The welcome</p>} />
        <Route path="/journal" element={<p>The journal</p>} />
      </Routes>
    </MemoryRouter>,
  );
};

it('leads to the welcome while nothing was entered yet', async () => {
  await db.open();
  await seedIfEmpty(db, repo);
  await open();
  expect(await screen.findByText('The welcome')).toBeTruthy();
});

it('leads to a tab on a plot from before there was a welcome', async () => {
  await db.open();
  await repo.add('plots', aPlot());
  expect(await repo.getSetting('onboardingChecklist')).toEqual({});
  await open();
  expect(await screen.findByText('The journal')).toBeTruthy();
});

it('leads to a tab once something was entered, however somebody got past the welcome', async () => {
  await db.open();
  await seedIfEmpty(db, repo);
  await repo.add('notes', { text: 'Slugs', date: '2027-01-01' });
  await open();
  expect(await screen.findByText('The journal')).toBeTruthy();
});
