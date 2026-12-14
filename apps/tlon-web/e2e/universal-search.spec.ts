import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('search opens the matching reply and Back restores the query', async ({
  zodSetup,
}) => {
  const page = zodSetup.page;
  await helpers.createGroup(page);
  const parent = 'Planning the spring release';
  const reply = 'Reserve apricot samples';
  await helpers.sendMessage(page, parent);
  await helpers.startThread(page, parent);
  await helpers.sendThreadReply(page, reply);
  await helpers.navigateBack(page);
  await page.getByTestId('HomeNavIcon').click();
  if (await helpers.isMobileViewport(page)) {
    await page.getByTestId('HomeSearchTrigger').click();
  } else {
    await page.keyboard.press('Control+k');
  }
  await page.getByTestId('openUniversalSearch').click();
  const input = page.getByTestId('universalSearchInput');
  await input.fill('"apricot samples"');
  const result = page
    .getByTestId('universalSearchResult')
    .filter({ hasText: reply });
  await expect(result).toHaveCount(1);
  await result.click();
  await expect(input).toBeHidden();
  await expect(page.getByText(parent, { exact: true }).first()).toBeVisible();
  await page.goBack();
  await expect(input).toHaveValue('"apricot samples"');
  await expect(result).toBeVisible();
});
