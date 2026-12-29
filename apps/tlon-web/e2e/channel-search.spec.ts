import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('channel search shows local hits while the index loads and recovers from failure', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await helpers.sendMessage(page, 'Juniper needles');
  await page.getByTestId('channel-search').click();
  const input = page.getByTestId('universalSearchInput');
  const empty = page.getByText(
    'No matches. Try another search or change the filters.'
  );
  const results = page.getByTestId('universalSearchResult');
  // Indexing a new message can refetch the same page while we're typing.
  const delayed = '**/search/v1/matches/channels/**/~~juniper.json';
  const gate = Promise.withResolvers<void>();
  await page.route(delayed, async (route) => {
    await gate.promise;
    await route.continue();
  });
  const pending = page.waitForRequest(delayed);
  await input.fill('juniper');
  await pending;
  try {
    await expect(page.getByText('Searching…')).toBeVisible();
    await expect(results).toContainText('Juniper needles');
    await expect(empty).toBeHidden();
  } finally {
    gate.resolve();
  }
  await expect(page.getByText('Searching…')).toBeHidden();
  await expect(results).toHaveCount(1);

  const failed = '**/search/v1/matches/channels/**/~~needles.json';
  await page.route(failed, (route) =>
    route.fulfill({ status: 503, body: 'Service unavailable' })
  );
  await input.fill('needles');
  const retry = page.getByText('Some results are unavailable. Retry');
  await expect(retry).toBeVisible({ timeout: 30000 });
  await expect(empty).toBeHidden();
  await page.unroute(failed);
  const retried = page.waitForResponse(failed);
  await retry.click();
  expect((await retried).ok()).toBeTruthy();
  await expect(input).toHaveValue('needles');
  await expect(retry).toBeHidden();
  await expect(results).toHaveCount(1);

  await input.fill('unmatchedword');
  await expect(empty).toBeVisible();
  await expect(results).toHaveCount(0);
});
