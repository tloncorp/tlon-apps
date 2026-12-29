import { expect, type Page, type Route } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

async function openSearch(page: Page) {
  await page.getByTestId('HomeNavIcon').click();
  if (await helpers.isMobileViewport(page)) {
    await page.getByTestId('HomeSearchTrigger').click();
  } else {
    await page.keyboard.press('Control+k');
    await page.getByTestId('openUniversalSearch').click();
  }
  return page.getByTestId('universalSearchInput');
}

async function holdFirstPage(page: Page, query: string) {
  const pending = Promise.withResolvers<Route>();
  await page.route(
    /\/search\/v1\/matches\/.*\/0\/5\/[^/]+\.json/,
    (route) => pending.resolve(route),
    { times: 1 }
  );
  await page.getByTestId('universalSearchInput').fill(query);
  return pending.promise;
}

async function lookup(
  page: Page,
  word: string,
  source: 'channels' | 'chat' | 'notes' = 'channels'
) {
  const url = new URL(
    '/~/scry/search/v1/matches/' +
      source +
      '/all/all/all/0/50/' +
      word +
      '.json',
    page.url()
  );
  const response = await page.request.get(url.href);
  expect(response.ok()).toBeTruthy();
  const { hits } = await response.json();
  return hits
    .map((hit: { doc: { snippet: string } }) => hit.doc.snippet.trim())
    .sort();
}

const check = async (page: Page, word: string, expected: string[]) =>
  expect
    .poll(() => lookup(page, word), {
      timeout: 20000,
      intervals: [250, 500, 1000],
    })
    .toEqual(expected);

async function joinWorkspace(host: Page, reader: Page) {
  const groupName = '~ten, ~zod';
  await helpers.inviteMembersToGroup(host, ['ten']);
  await host.getByTestId('HomeNavIcon').click();
  await helpers.navigateToGroupByTestId(host, {
    expectedDisplayName: groupName,
  });
  await helpers.acceptGroupInvite(reader, groupName);
  await helpers.navigateToChannel(reader, 'General');
}

test('Home opens Everywhere with quick workspace matches on wide web', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await page.getByTestId('HomeNavIcon').click();
  await page.getByTestId('HomeSearchTrigger').click();
  const input = page.getByTestId('universalSearchInput');
  await expect(input).toBeFocused();
  await expect(page.getByText('Everywhere ▾', { exact: true })).toBeVisible();
  await input.fill('untitled');
  const workspace = page
    .getByTestId('universalSearchQuickMatch')
    .filter({ hasText: 'Untitled workspace' })
    .first();
  await expect(workspace).toBeVisible();
  // The workspace list beside the page has its own All tab.
  const filters = page.getByRole('tablist', { name: 'Search filters' });
  await filters.getByRole('tab', { name: 'Files' }).click();
  await expect(workspace).toHaveCount(0);
  await filters.getByRole('tab', { name: 'All', exact: true }).click();
  await workspace.click();
  await expect(page.getByTestId('ChannelListItem-General')).toBeVisible();
});

test('on a phone Home shows quick workspace matches alongside messages', async ({
  zodPage: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await helpers.createGroup(page);
  await helpers.sendMessage(page, 'untitled juniper');
  await helpers.navigateBack(page);
  await page.getByTestId('HomeSearchTrigger').click();
  const input = page.getByTestId('universalSearchInput');
  await expect(input).toBeFocused();
  await expect(page.getByText('Everywhere ▾', { exact: true })).toBeVisible();
  await input.fill('untitled');
  await expect(
    page.getByTestId('universalSearchResult').filter({ hasText: 'juniper' })
  ).toBeVisible();
  await page
    .getByTestId('universalSearchQuickMatch')
    .filter({ hasText: 'Untitled workspace' })
    .first()
    .click();
  await expect(page.getByTestId('ProjectPanelButton').last()).toBeVisible();
  await helpers.navigateBack(page);
  await expect(input).toHaveValue('untitled');
  await helpers.navigateBack(page);
  await expect(page.getByTestId('HomeSearchTrigger')).toBeVisible();
});

test('the phone panel searches the whole workspace from a secondary channel', async ({
  zodPage: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await helpers.createGroup(page);
  await helpers.sendMessage(page, 'juniper from the main chat');
  const menu = page.getByTestId('ProjectPanelButton').last();
  await menu.click();
  await page.getByTestId('ProjectPanelAddChannel').click();
  await helpers.fillFormField(page, 'ChannelTitleInput', 'Flooring');
  await page.getByText('Create channel').click();
  await expect(
    page.getByTestId('ChannelHeaderTitle').getByText('Flooring').last()
  ).toBeVisible({ timeout: 10000 });
  await page.getByTestId('channel-search').last().click();
  await page.getByPlaceholder('Search Flooring').fill('juniper');
  await expect(
    page.getByText('No matches. Try another search or change the filters.')
  ).toBeVisible();
  await helpers.navigateBack(page);
  await menu.click();
  await page.getByTestId('ProjectPanelSearch').click();
  const input = page.getByTestId('universalSearchInput');
  await input.fill('juniper');
  const workspace = page.getByText('Untitled workspace ▾', { exact: true });
  await expect(workspace).toBeVisible();
  await expect(
    page
      .getByTestId('universalSearchResult')
      .filter({ hasText: 'from the main chat' })
  ).toBeVisible();
  await workspace.click();
  await page
    .getByLabel('Search locations')
    .getByText('Everywhere', { exact: true })
    .click();
  await expect(page.getByText('Everywhere ▾', { exact: true })).toBeVisible();
  await expect(input).toHaveValue('juniper');
});

test('repeating a channel search replaces edits in Everywhere on wide web', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  const input = page
    .getByTestId('universalSearchInput')
    .filter({ visible: true });
  const widen = async () => {
    await page.getByTestId('channel-search').click();
    await input.fill('juniper');
    await page.getByRole('tab', { name: 'Search everywhere' }).click();
    await expect(page.getByText('Everywhere ▾', { exact: true })).toBeVisible();
    await expect(input).toHaveValue('juniper');
  };
  await widen();
  await input.fill('planning');
  await page.getByText('Untitled workspace', { exact: true }).first().click();
  await widen();
});

test('DM search opens the matching reply and only widens on Search everywhere', async ({
  zodPage: page,
  tenPage: peer,
}) => {
  test.setTimeout(120_000);
  const word = 'apricot';
  const outside = 'Reserve apricot samples for the team';
  const parent = 'What should I bring?';
  const reply = 'One jar of apricot jam';
  await helpers.createGroup(page);
  await helpers.sendMessage(page, outside);
  await page.getByTestId('HomeNavIcon').click();
  await helpers.createDirectMessage(page, '~ten');
  await helpers.sendMessage(page, parent);
  await peer.getByTestId('ChannelListItem-~zod').click();
  await peer.getByText('Accept', { exact: true }).click();
  await helpers.startThread(peer, parent);
  await helpers.sendThreadReply(peer, reply);

  // Check the ship's reply, since a cached hit can hide an empty index page.
  await expect
    .poll(() => lookup(page, word, 'chat'), { timeout: 20000 })
    .toEqual([reply]);
  await page.getByTestId('channel-search').click();
  const firstPage = page.waitForResponse(
    /\/search\/v1\/matches\/chat\/~~~~ten\//
  );
  const input = page
    .getByTestId('universalSearchInput')
    .filter({ visible: true });
  const rows = page
    .getByTestId('universalSearchResult')
    .filter({ visible: true });
  await input.fill(word);
  const response = await firstPage;
  expect(await response.text()).toContain(reply);
  await expect(rows).toContainText(reply);
  await expect(page.getByText('This workspace')).toBeHidden();
  await rows.click();
  const posts = page.getByTestId('Post').filter({ visible: true });
  await expect(posts.filter({ hasText: parent })).toBeVisible();
  await expect(posts.filter({ hasText: reply })).toBeVisible();
  await page.goBack();
  await expect(input).toHaveValue(word);
  await page.getByRole('button', { name: 'From ▾' }).click();
  const from = page.getByPlaceholder('Name or ship');
  await from.fill('~ten');
  await from.press('Enter');
  await page.getByRole('button', { name: 'Date ▾' }).click();
  await page.getByRole('button', { name: '7 days' }).click();
  await page.getByRole('tab', { name: 'Search everywhere' }).click();
  await expect(page.getByText('Everywhere ▾', { exact: true })).toBeVisible();
  await expect(input).toHaveValue(word);
  await expect(page.getByRole('button', { name: '7 days ▾' })).toBeVisible();
  await expect(rows).toContainText(reply);
  await page.getByRole('button', { name: '~ten ▾' }).click();
  await from.clear();
  await expect(rows.filter({ hasText: outside })).toBeVisible();
  await expect(rows.filter({ hasText: reply })).toBeVisible();
});

test('an open search follows another member editing and deleting a note', async ({
  zodPage: host,
  tenPage: reader,
}) => {
  test.setTimeout(150_000);
  const groupName = '~ten, ~zod';
  await helpers.createGroup(host);
  await helpers.inviteMembersToGroup(host, ['ten']);
  await helpers.navigateBack(host);
  await helpers.navigateToGroupByTestId(host, {
    expectedDisplayName: groupName,
  });
  await helpers.openGroupSettings(host);
  await host.getByTestId('GroupChannels').getByText('Channels').click();
  await helpers.createChannel(host, 'Review Notes', 'notes');
  await helpers.acceptGroupInvite(reader, groupName);
  const notebook = reader.getByTestId('ChannelListItem-Review Notes');
  await expect(notebook).toBeVisible({ timeout: 15000 });
  await expect(notebook.getByText('Join', { exact: true })).not.toBeVisible({
    timeout: 15000,
  });
  await notebook.click();
  await expect(reader.getByTestId('NotesSidebarHeader')).toBeVisible({
    timeout: 15000,
  });
  // Leave the notebook before the note is created so SQLite has no cached copy
  // and its own stream cannot refresh search for us.
  await reader.getByTestId('HomeNavIcon').click();
  await helpers.navigateToChannel(host, 'Review Notes');
  await host.getByTestId('NotesRootNewHeaderAction').click();
  await host.getByText('New note', { exact: true }).last().click();
  const body = host.getByTestId('NotesBodyInput');
  const before = 'umberclematis';
  const after = 'newlilac';
  await body.fill(
    before + '\n' + 'Earlier words '.repeat(24) + 'bright\n  violet'
  );
  await body.blur();
  const indexed = (word: string) =>
    expect.poll(async () => (await lookup(reader, word, 'notes')).length, {
      timeout: 30000,
      intervals: [500, 1000],
    });
  await indexed(before).toBe(1);
  await reader.getByTestId('HomeSearchTrigger').click();
  const input = reader.getByTestId('universalSearchInput');
  const rows = reader.getByTestId('universalSearchResult');
  const empty = reader.getByText(
    'No matches. Try another search or change the filters.'
  );
  // Parse the indexed hit and verify its actual excerpt, not the echoed query.
  const pending = await holdFirstPage(reader, '"bright violet"');
  await pending.continue();
  const response = await pending.request().response();
  const page = (await response?.json()) as {
    hits?: Array<{
      doc: { target: { note?: { id: number } }; snippet: string };
    }>;
  };
  const noteHit = page.hits?.find((hit) => 'note' in hit.doc.target);
  expect(noteHit?.doc.snippet).toMatch(/bright\s+violet/i);
  await expect(rows.filter({ hasText: 'bright violet' })).toBeVisible();
  await input.fill(before);
  await expect(rows.filter({ hasText: before })).toBeVisible();
  await body.fill(after);
  await body.blur();
  await indexed(after).toBe(1);
  await expect(empty).toBeVisible({ timeout: 15000 });
  await expect(input).toHaveValue(before);
  await input.fill(after);
  await expect(rows.filter({ hasText: after })).toBeVisible();
  await host
    .getByTestId(/^NotesNoteRow-/)
    .first()
    .hover();
  await host.getByTestId('NotesRowOverflowTrigger').click();
  host.once('dialog', async (dialog) => {
    if (
      dialog.type() === 'confirm' &&
      dialog.message().includes('This note will be removed from the notebook.')
    ) {
      await dialog.accept();
    } else {
      await dialog.dismiss();
    }
  });
  await host.getByTestId(/^NotesDeleteNoteAction-/).click();
  await indexed(after).toBe(0);
  await expect(empty).toBeVisible({ timeout: 15000 });
  await expect(input).toHaveValue(after);
});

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
  const input = await openSearch(page);
  await input.fill('qvjzbfxwk');
  await expect(
    page.getByText('No matches. Try another search or change the filters.')
  ).toBeVisible();
  const result = page
    .getByTestId('universalSearchResult')
    .filter({ hasText: reply });
  // Hold the index response until a corrected reply is readable locally.
  const pending = await holdFirstPage(page, 'sampels');
  await expect(result).toBeVisible();
  await pending.continue();
  expect((await pending.request().response())?.ok()).toBeTruthy();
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
  await helpers.createGroup(host);
  await joinWorkspace(host, reader);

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

async function setUpRestrictedChannel(host: Page, reader: Page) {
  const role = 'Archive readers';
  const word = 'paperfern';
  const general = word + ' general';
  const restricted = word + ' private';

  await helpers.createGroup(host);
  await helpers.openGroupSettings(host);
  await host.getByTestId('GroupRoles').click();
  await helpers.createRole(host, role, 'Can read the archive');
  await helpers.navigateBack(host);
  await joinWorkspace(host, reader);
  await helpers.sendMessage(host, general);
  await check(reader, word, [general]);

  const toggleReaderRole = async () => {
    await host.getByTestId('GroupMembers').click();
    await host.getByTestId('MemberRow').filter({ hasText: '~ten' }).click();
    await host.getByText('Assign role').click();
    await host.getByRole('dialog').getByText(role).click();
    await expect(host.getByRole('dialog').getByText(role)).toBeHidden();
  };
  await helpers.openGroupSettings(host);
  await toggleReaderRole();
  await expect(host.getByText(role, { exact: true })).toBeVisible();
  await helpers.navigateBack(host);
  await host.getByTestId('GroupChannels').click();
  await host.getByText('New', { exact: true }).click();
  await host.getByTestId('ActionSheetAction-New channel').click();
  await helpers.fillFormField(host, 'ChannelTitleInput', 'Archive');
  await host.getByTestId('PrivateChannelToggle').click();
  await host.getByText('Next', { exact: true }).click();
  await helpers.expectAccessLevel(host, 'Everyone', 'No access');
  await helpers.setAccessLevel(host, role, 'Can view');
  await host.getByTestId('CreateChannelButton').click();
  await expect(
    host.getByTestId('ChannelHeaderTitle').getByText('Archive')
  ).toBeVisible({ timeout: 10000 });
  await helpers.navigateToChannel(reader, 'Archive');
  await helpers.sendMessage(host, restricted);
  await check(reader, word, [general, restricted]);

  await helpers.openGroupSettings(host);
  return { word, general, restricted, revoke: toggleReaderRole };
}

test('revoking a channel role removes its hits from an open search', async ({
  zodSetup,
  tenSetup,
}) => {
  test.setTimeout(150_000);
  const host = zodSetup.page;
  const reader = tenSetup.page;
  const { word, general, restricted, revoke } = await setUpRestrictedChannel(
    host,
    reader
  );
  const input = await openSearch(reader);
  // Capture a real pre-revocation response. The reader sees both cached
  // messages while this request is still in flight.
  const pending = await holdFirstPage(reader, word);
  const before = await pending.fetch();
  expect(await before.text()).toContain(restricted);
  const rows = reader.getByTestId('universalSearchResult');
  await expect(rows.filter({ hasText: general })).toBeVisible();
  await expect(rows.filter({ hasText: restricted })).toBeVisible();
  await revoke();
  await check(reader, word, [general]);
  await expect(rows.filter({ hasText: restricted })).toHaveCount(0);
  await expect(rows.filter({ hasText: general })).toBeVisible();

  // A late response must not put a forbidden snippet back on screen.
  await pending.fulfill({ response: before });
  expect((await pending.request().response())?.ok()).toBeTruthy();
  await expect(reader.getByText('Searching…', { exact: true })).toBeHidden();
  await expect(input).toHaveValue(word);
  await expect(rows.filter({ hasText: general })).toBeVisible();
  await expect(rows.filter({ hasText: restricted })).toHaveCount(0);
  const preview = reader
    .getByTestId(/^GroupListItem-/)
    .filter({ hasText: '~ten' });
  await expect(preview).toContainText(general);
  await expect(preview).not.toContainText(restricted);
  await check(host, word, [general, restricted]);

  // Init must replace an old cached seat even when its new roles are empty.
  await reader.getByTestId('HomeNavIcon').click();
  await reader.reload();
  await expect(preview).toContainText(general, { timeout: 20000 });
  const reopened = await openSearch(reader);
  await reopened.fill(word);
  await expect(rows.filter({ hasText: general })).toBeVisible();
  await expect(rows.filter({ hasText: restricted })).toHaveCount(0);
});

test('losing access to the selected channel returns search to its workspace', async ({
  zodSetup,
  tenSetup,
}) => {
  test.setTimeout(150_000);
  const host = zodSetup.page;
  const reader = tenSetup.page;
  const { word, general, restricted, revoke } = await setUpRestrictedChannel(
    host,
    reader
  );
  await reader.getByTestId('channel-search').click();
  // Widen immediately, before the first response arrives.
  await reader.getByPlaceholder('Search Archive').fill(word);
  await reader.getByText('This workspace', { exact: true }).click();
  const input = reader
    .getByTestId('universalSearchInput')
    .filter({ visible: true });
  const rows = reader
    .getByTestId('universalSearchResult')
    .filter({ visible: true });
  const workspace = reader.getByText('~ten, ~zod ▾', { exact: true });
  const picker = reader.getByLabel('Search locations');
  await expect(input).toHaveValue(word);
  await workspace.click();
  await picker.getByText('Archive', { exact: true }).click();
  await expect(reader.getByText('Archive ▾')).toBeVisible();
  await expect(rows.filter({ hasText: restricted })).toBeVisible();
  await expect(rows.filter({ hasText: general })).toHaveCount(0);

  await revoke();
  await expect(workspace).toBeVisible();
  await expect(input).toHaveValue(word);
  await expect(rows.filter({ hasText: general })).toBeVisible();
  await expect(rows.filter({ hasText: restricted })).toHaveCount(0);
  await workspace.click();
  await expect(picker.getByText('General', { exact: true })).toBeVisible();
  await expect(picker.getByText('Archive', { exact: true })).toHaveCount(0);
});

test('losing a reader role clears an open channel search and its preview', async ({
  zodSetup,
  tenSetup,
}) => {
  test.setTimeout(150_000);
  const host = zodSetup.page;
  const reader = tenSetup.page;
  const { word, general, restricted, revoke } = await setUpRestrictedChannel(
    host,
    reader
  );
  await reader.getByTestId('channel-search').click();
  const firstPage = reader.waitForResponse(/\/search\/v1\/matches\/channels\//);
  await reader.getByPlaceholder('Search Archive').fill(word);
  const response = await firstPage;
  expect(await response.text()).toContain(restricted);
  const result = reader
    .getByTestId('universalSearchResult')
    .filter({ hasText: restricted, visible: true });
  await expect(result).toBeVisible();

  await revoke();
  await check(reader, word, [general]);
  const replay = await reader.request.get(response.url());
  expect(replay.ok()).toBeTruthy();
  expect(await replay.json()).toMatchObject({ hits: [], total: 0 });
  await expect(
    reader
      .getByTestId('read-only-notice-no-longer-read')
      .filter({ visible: true })
  ).toBeVisible();
  await expect(result).toHaveCount(0);
  await expect(reader.getByTestId('ChannelListItem-Archive')).toBeHidden();
  await reader.getByTestId('WorkspaceListToggle').click();
  const workspaces = reader.getByTestId('HomeSidebarChatScroller');
  await expect(workspaces).toContainText(general);
  await expect(workspaces).not.toContainText(restricted);
});
