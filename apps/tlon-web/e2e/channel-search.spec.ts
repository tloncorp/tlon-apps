import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('channel search reports a delayed match, recovers from failure and distinguishes no matches', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await helpers.sendMessage(page, 'Juniper needles');
  await page.getByTestId('channel-search').click();
  const input = page.getByRole('textbox', { name: /Search/ });
  const complete = page.getByText('Searched all channel history');
  const empty = page.getByText('No results found');
  const path = '**/search/bounded/text/**';
  let fail = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(path, async (route) => {
    await gate;
    if (fail) {
      await route.fulfill({ status: 503, body: 'Service unavailable' });
    } else {
      await route.continue();
    }
  });
  await input.fill('juniper');
  try {
    await expect(page.getByText('Searching...')).toBeVisible();
    await expect(empty).toBeHidden();
    await expect(complete).toBeHidden();
  } finally {
    release();
  }
  await expect(complete).toBeVisible();
  await expect(page.getByText(/1 result\s+·/)).toBeVisible();

  fail = true;
  await input.fill('needles');
  const retry = page.getByRole('button', { name: 'Retry' });
  await expect(retry).toBeVisible({ timeout: 30000 });
  await expect(empty).toBeHidden();
  await expect(complete).toBeHidden();
  fail = false;
  await retry.press('Enter');
  await expect(input).toHaveValue('needles');
  await expect(complete).toBeVisible();
  await expect(retry).toBeHidden();
  await expect(empty).toBeHidden();

  await input.fill('unmatchedword');
  await expect(empty).toBeVisible();
  await expect(complete).toBeVisible();
});
