import { type Page, expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

const workspaceList = (page: Page) => page.getByTestId('HomeSidebarHeader');
const workspaceRow = (page: Page) =>
  page.getByTestId('GroupListItem-Untitled workspace-unpinned');
const panel = (page: Page) => page.getByTestId('GroupChannelsHeaderTrigger');
const railIcon = (page: Page) =>
  page.getByTestId('WorkspaceRailIcon-Untitled workspace');
const toggle = (page: Page) => page.getByTestId('WorkspaceListToggle');

test('a workspace puts its panel on the right and swaps the list for a rail', async ({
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
  await expect(railIcon(page)).toBeVisible();
  await toggle(page).click();
  await expect(workspaceRow(page)).toBeVisible();
  await expect(panel(page)).toBeVisible();
  await expect(railIcon(page)).not.toBeVisible();
  await toggle(page).click();
  await expect(workspaceList(page)).not.toBeVisible();

  // Hovering an icon names its workspace.
  await railIcon(page).hover();
  await expect(page.getByTestId('WorkspaceRailTooltip')).toHaveText(
    'Untitled workspace'
  );

  // Its menu has no button to hand focus back to, so the icon takes it.
  await railIcon(page).click({ button: 'right' });
  const menu = page.getByRole('dialog', {
    name: 'Actions for Untitled workspace',
  });
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).not.toBeVisible();
  await expect(railIcon(page)).toBeFocused();

  // Hovering the button shows the list over the workspace, which stays put.
  const messageInput = page.getByTestId('MessageInput');
  const beforeHover = await messageInput.boundingBox();
  await toggle(page).hover();
  await expect(workspaceRow(page)).toBeVisible();
  await expect(railIcon(page)).not.toBeVisible();
  expect(await messageInput.boundingBox()).toEqual(beforeHover);
  await messageInput.hover();
  await expect(workspaceList(page)).not.toBeVisible();

  // The rail's icon returns to the workspace's chat.
  await page.getByTestId('GroupChannelsSearch').click();
  await expect(page.getByTestId('MessageInput')).not.toBeVisible();
  await railIcon(page).click();
  await expect(page.getByTestId('MessageInput')).toBeVisible();

  // Choosing a workspace puts it away too, even the one already open.
  await toggle(page).click();
  await workspaceRow(page).click();
  await expect(workspaceList(page)).not.toBeVisible();
  await expect(page.getByTestId('MessageInput')).toBeVisible();

  // Home leaves the workspace.
  await page.getByTestId('HomeNavIcon').click();
  await expect(workspaceList(page)).toBeVisible();
  await expect(panel(page)).not.toBeVisible();
  await expect(railIcon(page)).not.toBeVisible();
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

  // The welcome notice starts at the column's left edge and the send button
  // ends at its right edge, as far from the rails as from the panel.
  const rail = 48 + 68;
  const panelWidth = 260;
  const columnLeft = rail + (1920 - rail - panelWidth - 896) / 2;
  const columnRight = columnLeft + 896;
  const sendButton = page.getByTestId('MessageInputSendButton');
  await expect
    .poll(async () => {
      const { x, width } = (await sendButton.boundingBox())!;
      return x + width;
    })
    .toBeLessThanOrEqual(columnRight);
  const send = (await sendButton.boundingBox())!;
  expect(send.x + send.width).toBeGreaterThan(columnRight - 40);

  const notice = (await page.getByText('Invite people').boundingBox())!;
  expect(notice.x).toBeGreaterThanOrEqual(columnLeft);
  expect(notice.x).toBeLessThan(columnLeft + 40);
});

/** How many alerts ~ten's ship holds for ~zod's workspaces. */
async function zodWorkspaceAlerts(page: Page) {
  const url = new URL('/~/scry/activity/v6/activity.json', page.url());
  const response = await page.request.get(url.href);
  expect(response.ok()).toBeTruthy();
  const activity: Record<string, { 'notify-count': number }> =
    await response.json();
  return Object.entries(activity)
    .filter(([source]) => source.startsWith('group/~zod/'))
    .reduce((total, [, summary]) => total + summary['notify-count'], 0);
}

test('an invitation stays unread until the workspace list shows it', async ({
  zodPage,
  tenPage,
}) => {
  const filter = (name: string) => tenPage.getByText(name, { exact: true });
  const invitation = tenPage.getByText('Workspace invitation');

  await helpers.createGroup(tenPage);
  await toggle(tenPage).click();
  await filter('Just me').click();
  await toggle(tenPage).click();
  await expect(workspaceList(tenPage)).not.toBeVisible();

  await helpers.createGroup(zodPage);
  await helpers.inviteMembersToGroup(zodPage, ['ten']);
  await expect(tenPage.getByTestId(/^WorkspaceRailIcon-/)).toHaveCount(2, {
    timeout: 30_000,
  });
  expect(await zodWorkspaceAlerts(tenPage)).toBe(1);

  // The list kept its filter, and neither of these shows the invitation.
  await tenPage.clock.install();
  await toggle(tenPage).click();
  await expect(workspaceRow(tenPage)).toBeVisible();
  await expect(invitation).toBeHidden();
  await tenPage.clock.runFor(5000);
  await helpers.sendMessage(tenPage, 'Just me in the list');
  expect(await zodWorkspaceAlerts(tenPage)).toBe(1);

  await filter('Messages').click();
  await expect(workspaceRow(tenPage)).toBeHidden();
  await tenPage.clock.runFor(5000);
  await helpers.sendMessage(tenPage, 'Only messages in the list');
  expect(await zodWorkspaceAlerts(tenPage)).toBe(1);

  // Opening the app on a workspace shows only the rail.
  await tenPage.reload();
  await expect(toggle(tenPage)).toBeVisible({ timeout: 15_000 });
  await expect(tenPage.getByTestId('MessageInput')).toBeVisible();
  await tenPage.clock.runFor(5000);
  await helpers.sendMessage(tenPage, 'Still in my workspace');
  expect(await zodWorkspaceAlerts(tenPage)).toBe(1);

  await toggle(tenPage).click();
  await expect(invitation).toBeVisible();
  await expect
    .poll(() => zodWorkspaceAlerts(tenPage), { timeout: 15_000 })
    .toBe(0);
});
