import { expect, type Page } from '@playwright/test';

/** Switches the example feature on in the gallery. The app loads again, so wait for that. */
export async function showExamples(page: Page): Promise<void> {
  const example = page.getByRole('switch', { name: 'Show the example feature' });
  await Promise.all([page.waitForEvent('load'), example.click()]);
  await expect(example).toBeChecked();
}
