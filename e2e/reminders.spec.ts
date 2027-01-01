import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { heading, listForNextYear, misfits, putAway } from './helpers';
import { sharpPictures, shoot } from './pictures';

test.use(sharpPictures);

test('the jobs of the year are saved as a file for the phone’s calendar', async ({
  page,
}, info) => {
  await listForNextYear(page, 'Leek', 'Carrot');
  await page.getByRole('button', { name: 'Draft my plan', exact: true }).click();
  await page.getByRole('button', { name: 'Apply this plan' }).click();
  await expect(page.getByText('What you chose for 2027 is in your beds.')).toBeVisible();

  await putAway(page, 'Your plan for 2027');

  await page.goto('./#/plan');
  await page.getByRole('button', { name: /^Phone reminders/ }).click();
  await expect(heading(page, 'Phone reminders')).toBeVisible();
  const first = page.getByRole('list', { name: 'The first reminders' }).getByRole('listitem');
  await expect(first).toHaveCount(3);
  await expect(first.nth(1)).toContainText('Sat');
  expect(await misfits(page)).toEqual({ small: [], width: page.viewportSize()?.width });
  await shoot(page, 'reminders', info.project.name);
  await page.getByText('It can’t warn you about frost').scrollIntoViewIfNeeded();
  await shoot(page, 'reminders-end', info.project.name);

  await page.getByLabel('Day').selectOption('Sunday');
  await page.getByLabel('Time').selectOption('18:00');
  await page.getByRole('radio', { name: 'Sow and plant' }).check();
  await expect(first.nth(1)).toContainText('Sun');
  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save the calendar file' }).click();
  const download = await saving;
  expect(download.suggestedFilename()).toBe('allotment-jobs-2026-12-25.ics');
  const text = (await readFile(await download.path(), 'utf8')).replace(/\r\n /g, '');
  expect(text).toMatch(/^BEGIN:VCALENDAR\r\n/);
  expect(text).toMatch(/SUMMARY:Allotment: .*sow carrots/);
  expect(text).toMatch(/plant out the leeks/i);
  expect(text).toMatch(/Sow carrots\..* Depth: [\d.]+ cm\. Rows: /);
  // Each is on a Sunday at six, and rings once.
  const starts = [...text.matchAll(/DTSTART:(\d{4})(\d\d)(\d\d)T180000\r/g)];
  expect(starts.length).toBeGreaterThan(1);
  expect(starts.every(([, y, m, d]) => new Date(`${y}-${m}-${d}`).getUTCDay() === 0)).toBe(true);
  expect(text.match(/BEGIN:VALARM/g)).toHaveLength(starts.length);
});
