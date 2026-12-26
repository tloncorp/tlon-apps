import { type Page, expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

const workspaceList = (page: Page) => page.getByTestId('HomeSidebarHeader');
const workspaceRow = (page: Page) =>
  page.getByTestId('GroupListItem-Untitled workspace-unpinned');
const panel = (page: Page) => page.getByTestId('GroupChannelsHeaderTrigger');
const toggle = (page: Page) => page.getByTestId('WorkspaceListToggle');

test('a workspace puts its panel on the right and the workspace list away', async ({
  zodPage: page,
}) => {
  await expect(toggle(page)).not.toBeVisible();
  await helpers.createGroup(page);

  await expect(panel(page)).toBeVisible();
  await expect(workspaceList(page)).not.toBeVisible();
  const input = await page.getByTestId('MessageInput').boundingBox();
  const channel = await page
    .getByTestId('ChannelListItem-General')
    .boundingBox();
  expect(input!.x + input!.width).toBeLessThanOrEqual(channel!.x);

  // The list comes back beside the workspace, and leaves again.
  await toggle(page).click();
  await expect(workspaceRow(page)).toBeVisible();
  await expect(panel(page)).toBeVisible();
  await toggle(page).click();
  await expect(workspaceList(page)).not.toBeVisible();

  // Choosing a workspace puts it away too, even the one already open.
  await toggle(page).click();
  await workspaceRow(page).click();
  await expect(workspaceList(page)).not.toBeVisible();
  await expect(page.getByTestId('MessageInput')).toBeVisible();

  // Home leaves the workspace.
  await page.getByTestId('HomeNavIcon').click();
  await expect(workspaceList(page)).toBeVisible();
  await expect(panel(page)).not.toBeVisible();
  await expect(toggle(page)).not.toBeVisible();
});

test('the workspace panel searches the workspace and adds a channel', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);

  await page.getByTestId('GroupChannelsSearch').click();
  await expect(
    page.getByPlaceholder('Messages, files and notes')
  ).toBeVisible();
  await expect(panel(page)).toBeVisible();

  await page.getByTestId('GroupChannelsNewChannel').click();
  await helpers.fillFormField(page, 'ChannelTitleInput', 'Panel channel');
  await page.getByText('Create channel', { exact: true }).click();
  await expect(
    page.getByTestId('ChannelHeaderTitle').getByText('Panel channel')
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('ChannelListItem-Panel channel')).toBeVisible();

  await page.getByTestId('ChannelListItem-General').click();
  await expect(
    page.getByTestId('ChannelHeaderTitle').getByText('Untitled workspace')
  ).toBeVisible();
});

test('the reopened list takes the panel’s place when both do not fit', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await page.setViewportSize({ width: 1024, height: 720 });
  await expect(panel(page)).toBeVisible();

  await toggle(page).click();
  await expect(workspaceRow(page)).toBeVisible();
  await expect(panel(page)).not.toBeVisible();
  await expect(page.getByTestId('MessageInput')).toBeVisible();

  await workspaceRow(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(workspaceList(page)).not.toBeVisible();
});

test('a workspace chat sits in a centered column on a very wide window', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await page.setViewportSize({ width: 1920, height: 900 });

  // The composer's row, send button included, is as far from the icon rail as
  // from the panel.
  const input = page.getByTestId('MessageInput');
  await expect
    .poll(async () => (await input.boundingBox())!.width)
    .toBeLessThan(896);
  const rail = 48;
  const panelWidth = 260;
  const columnLeft = rail + (1920 - rail - panelWidth - 896) / 2;
  const { x } = (await input.boundingBox())!;
  expect(x).toBeGreaterThanOrEqual(columnLeft);
  expect(x).toBeLessThan(columnLeft + 40);
});
