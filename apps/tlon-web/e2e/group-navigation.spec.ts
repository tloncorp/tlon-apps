import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('Home restores the workspace channel editor after switching tabs', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await page.getByTestId('edit-channels').click();
  const channel = page.getByTestId('ChannelItem-General-0');
  await expect(channel).toBeVisible();
  const editorPath = new URL(page.url()).pathname;

  for (const tab of ['Settings', 'Messages']) {
    await page.getByTestId(`${tab}NavIcon`).click();
    await expect(channel).not.toBeVisible();
    await page.getByTestId('HomeNavIcon').click();
    await expect(channel).toBeVisible();
    await expect(page.getByTestId('GroupChannelsHeaderTrigger')).toContainText(
      'Untitled workspace'
    );
    await expect(page).toHaveURL((url) => url.pathname === editorPath);
  }
});

test('workspace menu opens from the overflow button and right-click', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await helpers.setupMultiChannelGroup(page);
  await helpers.navigateToHomeAndVerifyGroup(page, 'unpinned');

  const workspace = page.getByTestId(
    'GroupListItem-Untitled workspace-unpinned'
  );
  await workspace.getByRole('button').first().focus();
  await page.keyboard.press('Tab');
  const actions = page.getByRole('button', {
    name: 'Actions for Untitled workspace',
  });
  await expect(actions).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Sort channels', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(actions).toBeFocused();
  await workspace.hover();
  await workspace.getByTestId('GroupOptionsSheetTrigger').click();
  await expect(page.getByText('Sort channels', { exact: true })).toBeVisible();
  await page.getByText('Workspace notifications', { exact: true }).click();
  await page.getByText('Back', { exact: true }).click();
  await page.getByText('Pin', { exact: true }).click();

  await page
    .getByTestId('GroupListItem-Untitled workspace-pinned')
    .click({ button: 'right' });
  await page.getByText('Unpin', { exact: true }).click();
  await expect(workspace).toBeVisible();
});

test('returning to a group preserves the last selected channel instead of reopening a notebook', async ({
  zodPage,
}) => {
  const page = zodPage;

  await helpers.createGroup(page);
  await helpers.openGroupSettings(page);
  await page.getByTestId('GroupChannels').getByText('Channels').click();

  await page.getByText('New', { exact: true }).click();
  await page.getByTestId('ActionSheetAction-New channel').click();
  await helpers.fillFormField(page, 'ChannelTitleInput', 'Project Notebook');
  await page.getByText('Notebook', { exact: true }).click();
  await page.getByText('Create channel').click();

  const notebook = page.getByTestId('ChannelListItem-Project Notebook');
  await expect(notebook).toBeVisible({ timeout: 15_000 });
  await notebook.click();
  await expect(page.getByTestId('NotesSidebarHeader')).toBeVisible({
    timeout: 10_000,
  });
  // The notebook's tree sits inside the channel pane, so the group's channel
  // list stays in the app sidebar beside it.
  await expect(page.getByTestId('ChannelListItem-General')).toBeVisible();

  await page.getByTestId('ChannelListItem-General').click();
  await expect(page.getByTestId('MessageInput')).toBeVisible({
    timeout: 10_000,
  });

  await page.getByTestId('HomeNavIcon').click();
  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();
  await page.getByTestId('GroupListItem-Untitled workspace-unpinned').click();

  await expect(page.getByTestId('MessageInput')).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByTestId('NotesSidebarHeader')).not.toBeVisible();
  await expect(page).toHaveTitle('General');

  const viewport = page.viewportSize()!;
  // The desktop navigator also puts its nested route params in the query.
  const channelPath = new URL(page.url()).pathname;
  const sameChannel = (url: URL) => url.pathname === channelPath;
  await page.setViewportSize({ ...viewport, width: 390 });
  await expect(page.getByTestId('HomeNavIcon')).toHaveCount(0);
  await expect(page.getByTestId('MessageInput')).toBeVisible();
  await expect(page).toHaveURL(sameChannel);

  await page.setViewportSize(viewport);
  await expect(page.getByTestId('HomeNavIcon')).toBeVisible();
  await expect(page.getByTestId('MessageInput')).toBeVisible();
  await expect(page).toHaveURL(sameChannel);
  await expect(page).toHaveTitle('General');

  await page.reload();
  await expect(page.getByTestId('MessageInput')).toBeVisible();
  await expect(page).toHaveURL(sameChannel);
  await expect(page).toHaveTitle('General');
});

test('opening a workspace channel from the command palette shows the workspace sidebar', async ({
  zodPage,
}) => {
  const page = zodPage;

  await helpers.createGroup(page);
  await helpers.openGroupSettings(page);
  await page.getByTestId('GroupChannels').getByText('Channels').click();

  await page.getByText('New', { exact: true }).click();
  await page.getByTestId('ActionSheetAction-New channel').click();
  await helpers.fillFormField(page, 'ChannelTitleInput', 'Palette Target');
  await page.getByText('Create channel').click();
  await expect(page.getByTestId('ChannelListItem-Palette Target')).toBeVisible({
    timeout: 15_000,
  });

  // From the Messages tab, the palette used to open the channel in the
  // Messages tree, with DMs in the sidebar.
  await page.getByTestId('MessagesNavIcon').click();
  await expect(
    page.getByTestId('ChannelListItem-Palette Target')
  ).not.toBeVisible();

  await page.keyboard.press('ControlOrMeta+k');
  const paletteInput = page.getByPlaceholder(
    /Navigate to workspaces, DMs, or channels/
  );
  await paletteInput.fill('Palette Target');
  // The result row shares the sidebar row's testID.
  await expect(page.getByTestId('ChannelListItem-Palette Target')).toBeVisible({
    timeout: 5_000,
  });
  await expect(paletteInput).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(paletteInput).not.toBeVisible();

  await expect(page.getByTestId('MessageInput')).toBeVisible({
    timeout: 10_000,
  });
  await expect(
    page.getByTestId('ChannelListItem-Palette Target')
  ).toBeVisible();
  await expect(page.getByTestId('ChannelListItem-General')).toBeVisible();
});
