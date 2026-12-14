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
  await input.fill('qvjzbfxwk');
  await expect(
    page.getByText('No matches. Try another search or change the filters.')
  ).toBeVisible();
  const result = page
    .getByTestId('universalSearchResult')
    .filter({ hasText: reply });
  // Hold the index response until a corrected reply is readable locally.
  const matches = /\/search\/v1\/matches\/.*\/0\/5\/[^/]+\.json/;
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    matches,
    async (route) => {
      await held;
      await route.continue();
    },
    { times: 1 }
  );
  const request = page.waitForRequest(matches);
  await input.fill('sampels');
  const pending = await request;
  await expect(result).toBeVisible();
  release();
  expect((await pending.response())?.ok()).toBeTruthy();
  await expect(page.getByText('Searching…', { exact: true })).toBeHidden();
  await expect(result).toHaveCount(1);
  await input.fill('relesae');
  await expect(
    page.getByTestId('universalSearchResult').filter({ hasText: parent })
  ).toBeVisible();
  await input.fill('"apricot samples"');
  await expect(result).toHaveCount(1);
  await result.click();
  await expect(input).toBeHidden();
  await expect(page.getByText(parent, { exact: true }).first()).toBeVisible();
  await page.goBack();
  await expect(input).toHaveValue('"apricot samples"');
  await expect(result).toBeVisible();
});

test('the receiving ship drops edited, deleted and inaccessible messages', async ({
  zodSetup,
  tenSetup,
}) => {
  test.setTimeout(150_000);
  const host = zodSetup.page;
  const reader = tenSetup.page;
  const groupName = '~ten, ~zod';
  const lookup = async (page: typeof reader, word: string) => {
    const url = new URL(
      '/~/scry/search/v1/matches/channels/all/all/all/0/50/' + word + '.json',
      page.url()
    );
    const response = await page.request.get(url.href);
    expect(response.ok()).toBeTruthy();
    const { hits } = await response.json();
    return hits.map((hit: { doc: { snippet: string } }) =>
      hit.doc.snippet.trim()
    );
  };
  const check = async (page: typeof reader, word: string, expected: string[]) =>
    expect
      .poll(() => lookup(page, word), {
        timeout: 20000,
        intervals: [250, 500, 1000],
      })
      .toEqual(expected);

  await helpers.createGroup(host);
  await helpers.inviteMembersToGroup(host, ['ten']);
  await host.getByTestId('HomeNavIcon').click();
  await helpers.navigateToGroupByTestId(host, {
    expectedDisplayName: groupName,
  });
  await helpers.acceptGroupInvite(reader, groupName);
  await helpers.navigateToChannel(reader, 'General');

  await helpers.sendMessage(host, 'saffronquartz');
  await check(reader, 'saffronquartz', ['saffronquartz']);
  await helpers.editMessage(host, 'saffronquartz', 'orchidlantern');
  await check(reader, 'orchidlantern', ['orchidlantern']);
  await check(reader, 'saffronquartz', []);
  await helpers.deleteMessage(host, 'orchidlantern');
  await check(reader, 'orchidlantern', []);

  await helpers.sendMessage(host, 'cedarharbor');
  await check(reader, 'cedarharbor', ['cedarharbor']);
  await helpers.kickUserFromGroup(host, '~ten');
  await check(reader, 'cedarharbor', []);
  await check(host, 'cedarharbor', ['cedarharbor']);
});
