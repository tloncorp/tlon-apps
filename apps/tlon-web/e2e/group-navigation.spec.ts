import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('returning to a group preserves the last selected channel instead of reopening a notebook', async ({
  zodPage,
}) => {
  const page = zodPage;

  await helpers.createGroup(page);
  await helpers.openGroupSettings(page);
  await page.getByTestId('GroupChannels').getByText('Channels').click();

  await page.getByText('New', { exact: true }).click();
  await page.getByText('New channel').first().click();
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
});

test('opening a workspace channel from the command palette shows the workspace sidebar', async ({
  zodPage,
}) => {
  const page = zodPage;

  await helpers.createGroup(page);
  await helpers.openGroupSettings(page);
  await page.getByTestId('GroupChannels').getByText('Channels').click();

  await page.getByText('New', { exact: true }).click();
  await page.getByText('New channel').first().click();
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
