import { Page, expect } from '@playwright/test';
import * as path from 'path';

import shipManifest from './shipManifest.json';

/**
 * Which ship a page is showing, derived from its web port via the manifest.
 *
 * Parallel shards offset every web port by a multiple of 20 (see
 * rube/parallel-runner.sh), so the port is matched modulo 20 rather than
 * exactly. This was an inline `port % 10` chain that knew three ships and
 * resolved every other port to '~bus', so ~mug and the N-1 ship both came back
 * as ~bus and the caller failed to skip its own ship.
 */
const SHIP_BY_WEB_PORT = new Map<number, string>(
  Object.entries(shipManifest).map(([key, ship]: [string, any]) => [
    parseInt(ship.webUrl.match(/:(\d+)/)?.[1] ?? '0', 10) % 20,
    key,
  ])
);

export function ownShipForPage(page: Page): string | undefined {
  const port = parseInt(page.url().match(/:(\d+)/)?.[1] ?? '0', 10);
  return SHIP_BY_WEB_PORT.get(port % 20);
}

export async function channelIsLoaded(page: Page) {
  await expect(
    page.getByTestId('ScreenHeaderTitle').getByText('Loading…')
  ).not.toBeVisible();
}

export async function navigateToChannel(page: Page, channelName: string) {
  await expect(page.getByTestId(`ChannelListItem-${channelName}`)).toBeVisible({
    timeout: 10000,
  });
  const row = page.getByTestId(`ChannelListItem-${channelName}`);
  // Pressing a row that hasn't joined yet joins it, without opening it.
  await expect(row.getByText('Join', { exact: true })).toBeHidden();
  await row.click();
  await channelIsLoaded(page);
}

export async function createGroup(page: Page) {
  // Ensure session is stable before creating group
  await waitForSessionStability(page);

  await page.getByTestId('CreateChatSheetTrigger').click();
  await page.getByText('New custom workspace', { exact: true }).click();

  // Select "Quick workspace" from the GroupTypeSelectionSheet
  await expect(page.getByText('Quick workspace')).toBeVisible({
    timeout: 5000,
  });
  await page.getByText('Quick workspace').click();

  await expect(page.getByText('Select contacts to invite')).toBeVisible({
    timeout: 5000,
  });
  await page.getByText('Create workspace').click();

  if (await isMobileViewport(page)) {
    // The root stack opens the new workspace's only channel, not its list.
    await expect(
      page.getByTestId('ChannelHeaderTitle').getByText('Untitled workspace')
    ).toBeVisible({ timeout: 10000 });
    return;
  }

  try {
    // Wait briefly to see if we're automatically navigated to the group
    await expect(page.getByTestId('ChannelListItem-General')).toBeVisible({
      timeout: 3000,
    });
  } catch {
    // If not automatically navigated, go to the group manually
    await page.getByTestId('HomeNavIcon').click();

    // Wait for navigation to complete
    await page.waitForTimeout(500);

    // Ensure we're actually on Home before proceeding
    await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible({
      timeout: 5000,
    });

    await expect(
      page.getByTestId('GroupListItem-Untitled workspace-unpinned')
    ).toBeVisible({ timeout: 10000 });
    await page.getByTestId('GroupListItem-Untitled workspace-unpinned').click();

    // Verify we're in the group by checking for the General channel
    await expect(page.getByTestId('ChannelListItem-General')).toBeVisible({
      timeout: 5000,
    });
  }

  // The workspace list slides shut behind the new workspace.
  await expect(page.getByTestId('HomeSidebarHeader')).toBeHidden();
}

/**
 * Creates a group using a specific template or group type
 */
export async function createGroupWithTemplate(
  page: Page,
  groupType: 'quick' | 'basic' | string
) {
  // Ensure session is stable before creating group
  await waitForSessionStability(page);

  await page.getByTestId('CreateChatSheetTrigger').click();
  await page.getByText('New custom workspace', { exact: true }).click();

  // Wait for group type selection sheet
  await expect(page.getByText('Create a workspace')).toBeVisible({
    timeout: 5000,
  });

  // Determine expected group title based on type
  let expectedGroupTitle: string;

  // Select the appropriate group type
  if (groupType === 'quick') {
    await expect(page.getByText('Quick workspace')).toBeVisible({
      timeout: 5000,
    });
    await page.getByText('Quick workspace').click();
    expectedGroupTitle = 'Untitled workspace'; // Quick groups have empty title
  } else if (groupType === 'basic') {
    await expect(page.getByText('Basic workspace')).toBeVisible({
      timeout: 5000,
    });
    await page.getByText('Basic workspace').click();

    // Basic group requires title input
    await expect(page.getByText('Name your workspace')).toBeVisible({
      timeout: 5000,
    });
    await page.getByPlaceholder('Workspace name').fill('Basic Group');
    await page.getByText('Next', { exact: true }).click();

    expectedGroupTitle = 'Basic Group';
  } else {
    // For template groups, find and click by title
    await expect(page.getByText(groupType)).toBeVisible({ timeout: 5000 });
    await page.getByText(groupType).click();
    expectedGroupTitle = groupType; // Template uses its title as group title
  }

  // Wait for contact selection
  await expect(page.getByText('Select contacts to invite')).toBeVisible({
    timeout: 5000,
  });
  await page.getByText('Create workspace').click();

  // Wait for group creation to complete and navigate to the group. Single-
  // channel groups open their channel directly, while multi-channel groups
  // without a remembered channel open the group channel list.
  //
  // `.first()` is required: on desktop the group channel-list pane and the
  // channel pane render side by side, so both testIDs are present and a bare
  // `.or()` trips strict mode instead of resolving.
  const groupDestination = page
    .getByTestId('ChannelHeaderTitle')
    .or(page.getByTestId('GroupChannelsHeaderTrigger'))
    .first();

  try {
    // Wait briefly to see if we're automatically navigated to the group
    await expect(groupDestination).toBeVisible({ timeout: 5000 });
    // Template groups don't show "Welcome to your workspace!" message
    await page.waitForTimeout(1000);
  } catch {
    // If not automatically navigated, go to the group manually
    await page.getByTestId('HomeNavIcon').click();
    await expect(
      page.getByTestId(`ChatListItem-${expectedGroupTitle}-unpinned`)
    ).toBeVisible({ timeout: 10000 });
    await page
      .getByTestId(`ChatListItem-${expectedGroupTitle}-unpinned`)
      .click();
    await expect(groupDestination).toBeVisible({ timeout: 5000 });
    await page.waitForTimeout(1000);
  }
}

/**
 * Verifies that a group has the expected channels
 */
export async function verifyGroupChannels(
  page: Page,
  expectedChannels: Array<{
    title: string;
    type: 'chat' | 'notes' | 'gallery';
  }>
) {
  // Navigate to group settings
  await openGroupSettings(page);
  await expect(page.getByText('Workspace info')).toBeVisible({ timeout: 5000 });

  // Navigate to Channels
  await page.getByTestId('GroupChannels').getByText('Channels').click();

  // Verify we're on the Channels screen by checking for the Sort and New buttons
  await expect(page.getByText('Sort', { exact: true })).toBeVisible({
    timeout: 5000,
  });
  await expect(page.getByText('New', { exact: true })).toBeVisible({
    timeout: 5000,
  });

  // Count the channels rather than pinning the last one to an index. A
  // template's %notes notebook is created after the group rather than in the
  // group-creation poke, so it doesn't land in template order.
  await expect(page.getByTestId(/^ChannelItem-/)).toHaveCount(
    expectedChannels.length,
    { timeout: 15000 }
  );

  // Verify each expected channel exists with correct title and type
  // Use regex to match any index since order may vary
  for (const channel of expectedChannels) {
    const typeLabel = CHANNEL_TYPE_LABELS[channel.type];

    // Check that the channel exists (regardless of index)
    const channelItem = page.getByTestId(
      new RegExp(`^ChannelItem-${escapeForRegExp(channel.title)}-`)
    );
    await expect(channelItem).toBeVisible({ timeout: 5000 });

    // Verify the channel type is displayed correctly within the channel item
    const channelPattern = new RegExp(`^${channel.title}${typeLabel}$`);
    await expect(
      page.locator('div').filter({ hasText: channelPattern }).first()
    ).toBeVisible({ timeout: 5000 });
  }
}

// Mirrors `getChannelTypeLabel` in packages/app, where %notes owns the
// 'Notebook' name. The legacy %diary type isn't here because it can't be
// created any more, so no spec builds a group containing one.
const CHANNEL_TYPE_LABELS = {
  chat: 'Chat',
  notes: 'Notebook',
  gallery: 'Gallery',
} as const;

async function clickVisibleTestId(page: Page, testId: string, timeout = 1000) {
  const locator = page.locator(`[data-testid="${testId}"]:visible`);
  try {
    await locator.waitFor({ state: 'visible', timeout });
  } catch {
    return false;
  }
  const count = await locator.count();
  if (count !== 1) {
    throw new Error(
      `Expected exactly one visible element for testID "${testId}", found ${count}`
    );
  }
  await locator.click();
  return true;
}

async function clickFirstVisibleTestId(
  page: Page,
  testIds: string[],
  timeout = 1000
) {
  for (const testId of testIds) {
    if (await clickVisibleTestId(page, testId, timeout)) {
      return true;
    }
  }
  return false;
}

export async function leaveGroup(page: Page, groupName: string) {
  await page.getByTestId('HomeNavIcon').click();
  if (await page.getByText(groupName).first().isVisible()) {
    await page.getByText(groupName).first().click();
    await openGroupSettings(page);
    await page.waitForSelector('text=Workspace Info');

    // Set up dialog handler to accept the confirmation
    page.once('dialog', async (dialog) => {
      expect(dialog.type()).toBe('confirm');
      expect(dialog.message()).toContain('Leave');
      expect(dialog.message()).toContain('invalidate any invitations');
      await dialog.accept();
    });

    await page.getByText('Leave workspace').click();
  }
}

export async function openGroupOptionsSheet(page: Page) {
  // The open workspace's panel first: a hovered row's trigger goes away with
  // the workspace list as the workspace opens.
  const clicked = await clickFirstVisibleTestId(page, [
    'GroupChannelsHeaderTrigger',
    'GroupOptionsSheetTrigger',
  ]);
  if (!clicked) {
    throw new Error('Could not find a visible group options trigger');
  }
}

export async function inviteMembersToGroup(page: Page, memberIds: string[]) {
  // Ensure session is stable before inviting members
  await waitForSessionStability(page);

  await openGroupOptionsSheet(page);
  await expect(page.getByTestId('GroupQuickAction-Invite')).toBeVisible({
    timeout: 5000,
  });
  await page.getByTestId('GroupQuickAction-Invite').click();

  for (const memberId of memberIds) {
    const filterInput = page.getByPlaceholder('Filter by nickname');
    await expect(filterInput).toBeVisible({ timeout: 5000 });
    await filterInput.fill(memberId);

    // Wait for contact to appear in search results
    await expect(
      page.getByTestId('ContactRow').getByText(`~${memberId}`, { exact: true })
    ).toBeVisible({
      timeout: 10000,
    });
    await page
      .getByTestId('ContactRow')
      .getByText(`~${memberId}`, { exact: true })
      .click();
  }

  // Wait for continue button to update with selection count and click
  const continueButton = page.getByText(/continue|Invite \d+ and continue/);
  await expect(continueButton).toBeVisible({ timeout: 5000 });
  await continueButton.click();

  // Wait for the invite sheet to close (confirms action dispatched)
  await expect(page.getByText('Select contacts to invite')).not.toBeVisible({
    timeout: 10000,
  });

  // Stabilization wait for cross-ship sync
  await page.waitForTimeout(2000);
}

/**
 * Navigates to a group from the Home screen using the stable testID pattern.
 * Groups created without an explicit name have testID 'GroupListItem-Untitled workspace-unpinned'
 * regardless of their computed display name (which depends on members).
 */
export async function navigateToGroupByTestId(
  page: Page,
  options: {
    expectedDisplayName?: string;
    pinned?: boolean;
    timeout?: number;
  } = {}
) {
  const { expectedDisplayName, pinned = false, timeout = 10000 } = options;
  const testId = `GroupListItem-Untitled workspace-${pinned ? 'pinned' : 'unpinned'}`;

  // Navigate to Home screen first
  await page.getByTestId('HomeNavIcon').click();

  // Wait for navigation to complete
  await page.waitForTimeout(500);

  // Ensure we're on the Home screen
  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible({
    timeout: 5000,
  });

  // Navigate using stable testID
  await expect(page.getByTestId(testId)).toBeVisible({ timeout });
  await page.getByTestId(testId).click();

  // Optionally verify the computed display name after entering the group
  if (expectedDisplayName) {
    await expect(page.getByText(expectedDisplayName).first()).toBeVisible({
      timeout: 15000,
    });
  }
}

export async function acceptGroupInvite(page: Page, groupName?: string) {
  // Ensure session is stable before accepting invite
  await waitForSessionStability(page);

  // Prefer a row containing the expected display name when provided,
  // but fall back to the stable untitled-group testID used by quick groups.
  const namedInviteRow = groupName
    ? page.getByTestId(/^GroupListItem-/).filter({ hasText: groupName })
    : null;
  const untitledInviteRow = page.getByTestId(
    'GroupListItem-Untitled workspace-unpinned'
  );

  let inviteRow = untitledInviteRow.first();
  if (
    namedInviteRow &&
    (await namedInviteRow.first().isVisible({ timeout: 30000 }))
  ) {
    inviteRow = namedInviteRow.first();
  }
  await expect(inviteRow).toBeVisible({ timeout: 30000 });
  const inviteGroupId = await inviteRow.getAttribute('data-group-id');
  if (!inviteGroupId) {
    throw new Error('Group invite row is missing its stable group ID');
  }
  await inviteRow.click();
  await page.waitForTimeout(500);

  // Click accept
  const acceptButton = page.getByText('Accept invite');
  await expect(acceptButton).toBeVisible({ timeout: 10000 });
  await acceptButton.click();

  // A completed join closes the preview and returns to Home. "Go to workspace"
  // can appear during that transition, but clicking it races the sheet closing.
  // Wait for every non-terminal preview state to disappear instead.
  await expect(async () => {
    await expect(acceptButton).not.toBeVisible();
    await expect(
      page.getByText('Joining, please wait...', { exact: true })
    ).not.toBeVisible();
    await expect(
      page.getByText('Go to workspace', { exact: true })
    ).not.toBeVisible();
    await expect(
      page.getByText('Joining failed', { exact: true })
    ).not.toBeVisible();
  }).toPass({
    timeout: 45000,
    intervals: [500, 1000],
  });

  // Enter the joined group through its stable Home row. Besides proving that
  // the join is usable, this clears the transient NEW state that otherwise
  // masks unread counts in subsequent assertions.
  const joinedGroupRow = page.locator(
    `[data-group-id=${JSON.stringify(inviteGroupId)}]`
  );
  await expect(joinedGroupRow).toBeVisible({ timeout: 15000 });
  await joinedGroupRow.click();
  await expect(page.getByTestId('ChannelListItem-General')).toBeVisible({
    timeout: 15000,
  });
}

export async function rejectGroupInvite(page: Page) {
  if (
    await page.getByText('Workspace invitation').isVisible({ timeout: 10000 })
  ) {
    await page.getByText('Workspace invitation').click();
  }

  // If there's a reject invitation button, click it
  if (await page.getByText('Reject invite').isVisible({ timeout: 10000 })) {
    await page.getByText('Reject invite').click();
  }
}

export async function deleteGroup(page: Page, groupName?: string) {
  // Ensure session is stable before deleting group
  await waitForSessionStability(page);
  await expect(
    page.getByTestId('GroupLeaveAction-Delete workspace')
  ).toBeVisible({
    timeout: 10000,
  });

  await page.getByTestId('GroupLeaveAction-Delete workspace').click();
  await expect(page.getByText('This action cannot be undone.')).toBeVisible({
    timeout: 10000,
  });
  await page
    .getByRole('dialog')
    .getByText('Delete workspace', { exact: true })
    .click();
  await expect(
    page.getByText(groupName || 'Untitled workspace')
  ).not.toBeVisible({
    timeout: 20000,
  });
}

export async function openGroupSettings(page: Page) {
  // If we're already in settings, no action needed.
  if (
    await page
      .getByText('Workspace info & settings')
      .isVisible({ timeout: 1000 })
      .catch(() => false)
  ) {
    return;
  }

  await openGroupOptionsSheet(page);
  const clicked = await clickFirstVisibleTestId(
    page,
    [
      'GroupOptionsGroupInfoButton',
      'ActionSheetAction-Workspace info & settings',
    ],
    3000
  );

  if (clicked) {
    return;
  }

  // Some layouts navigate directly to settings from the trigger.
  if (
    await page
      .getByText('Workspace info & settings')
      .isVisible({ timeout: 3000 })
      .catch(() => false)
  ) {
    return;
  }

  const groupSettingsByText = page.getByText('Workspace info & settings', {
    exact: true,
  });
  if (
    await groupSettingsByText.isVisible({ timeout: 1000 }).catch(() => false)
  ) {
    await groupSettingsByText.click();
    return;
  }

  throw new Error('Could not find the "Workspace info & settings" action');
}

/**
 * Opens the invite people flow from a group screen.
 * Uses stable testIDs across multiple UI entry points.
 */
export async function openInvitePeople(page: Page) {
  // Some paths land on "Edit workspace info"; return to Group info first.
  if (
    await page
      .getByText('Edit workspace info')
      .isVisible({ timeout: 1000 })
      .catch(() => false)
  ) {
    await navigateBack(page);
  }

  const inviteButtonIds = [
    'GroupQuickAction-Invite',
    'GroupMembersInvitePeopleButton',
    'GroupOptionsInvitePeopleButton',
    'ActionSheetAction-Invite people',
    'EmptyChannelInviteButton',
  ];

  let clicked = await clickFirstVisibleTestId(page, inviteButtonIds, 1500);
  if (!clicked) {
    await openGroupSettings(page);
    clicked = await clickFirstVisibleTestId(page, inviteButtonIds, 3000);
  }
  if (!clicked) {
    throw new Error('Could not find any visible invite button');
  }

  await expect(page.getByText('Select people to invite')).toBeVisible({
    timeout: 5000,
  });
}

/**
 * Creates a second channel in a group, makes it the main chat, and navigates
 * to the General channel. Use this to set up a multi-channel group for testing
 * channel-specific behavior: a workspace's main chat stands for the workspace,
 * so General has to stop being it to act as an ordinary channel.
 *
 * @param page - Playwright page object
 * @param secondChannelName - Name for the second channel to create (defaults to 'Second Channel')
 */
export async function setupMultiChannelGroup(
  page: Page,
  secondChannelName = 'Second Channel'
) {
  await openGroupSettings(page);
  await expect(page.getByText('Workspace info')).toBeVisible({ timeout: 5000 });
  await page.getByTestId('GroupChannels').getByText('Channels').click();
  await expect(page.getByText('New', { exact: true })).toBeVisible({
    timeout: 5000,
  });
  await createChannel(page, secondChannelName);
  await expect(page.getByTestId('ChannelListItem-General')).toBeVisible({
    timeout: 10000,
  });
  await expect(
    page.getByTestId(`ChannelListItem-${secondChannelName}`)
  ).toBeVisible({ timeout: 10000 });
  await page
    .getByTestId(`ChannelListItem-${secondChannelName}`)
    .click({ button: 'right' });
  await page.getByText('Set as home', { exact: true }).click();
  await page.getByTestId('ChannelListItem-General').click();
  await expect(page.getByTestId('MessageInput')).toBeVisible({ timeout: 5000 });
  // The main chat is headed by the workspace's name, so General's own title
  // shows once the new main chat has landed.
  await expect(
    page.getByTestId('ChannelHeaderTitle').getByText('General', { exact: true })
  ).toBeVisible({ timeout: 10000 });
}

export async function navigateToHomeAndVerifyGroup(
  page: Page,
  expectedStatus: 'pinned' | 'unpinned'
) {
  await page.getByTestId('HomeNavIcon').click();
  if (await page.getByTestId('HomeSidebarHeader').isVisible()) {
    await expect(
      page.getByTestId(`GroupListItem-Untitled workspace-${expectedStatus}`)
    ).toBeVisible();
  }
}

export async function fillFormField(
  page: Page,
  testId: string,
  value: string,
  shouldClear = false
) {
  await page.getByTestId(testId).click();
  if (shouldClear) {
    await page.getByTestId(testId).fill('');
  }
  await page.fill(`[data-testid="${testId}"]`, value);
  await expect(page.getByTestId(testId)).toHaveValue(value);
}

// New helper functions to extract common patterns

/**
 * Waits for an element to be visible with optional timeout and executes callback if visible
 */
export async function waitForElementAndAct(
  page: Page,
  selector: string,
  callback?: () => Promise<void>,
  timeout = 2000
) {
  try {
    const element = page.getByText(selector);
    if (await element.isVisible({ timeout })) {
      if (callback) {
        await callback();
      }
      return true;
    }
  } catch (error) {
    // Element not visible within timeout
  }
  return false;
}

/**
 * Handles cleanup of existing "Untitled workspace" if present
 */
export async function cleanupExistingGroup(page: Page, groupName?: string) {
  if (
    await page
      .getByText(groupName || 'Untitled workspace')
      .first()
      .isVisible()
  ) {
    await page
      .getByText(groupName || 'Untitled workspace')
      .first()
      .click();
    await openGroupSettings(page);
    await deleteGroup(page, groupName);
  }
}

/**
 * Leaves whatever is open for the workspace list. From another tab, Home first
 * returns to the workspace that was open there, and only then to the list.
 */
export async function goHome(page: Page) {
  const list = page.getByTestId('HomeSidebarHeader');
  // Only there with a workspace open, whose list may still be sliding shut.
  const listToggle = page.getByTestId('WorkspaceListToggle');
  await expect(async () => {
    if (!(await list.isVisible()) || (await listToggle.isVisible())) {
      await page.getByTestId('HomeNavIcon').click();
    }
    await expect(listToggle).toBeHidden({ timeout: 1000 });
    await expect(list).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
}

/**
 * Navigates back using header back button with fallback logic.
 * NativeStack on web renders all stacked screens in the DOM, so there can be
 * many HeaderBackButton elements. We click the last visible one (the topmost screen).
 */
export async function navigateBack(page: Page, preferredIndex = -1) {
  const backButtons = page.getByTestId('HeaderBackButton');
  if (
    preferredIndex !== -1 &&
    (await backButtons.nth(preferredIndex).isVisible())
  ) {
    await backButtons.nth(preferredIndex).click();
    return;
  }
  const count = await backButtons.count();
  for (let i = count - 1; i >= 0; i--) {
    if (await backButtons.nth(i).isVisible()) {
      await backButtons.nth(i).click();
      return;
    }
  }
}

/**
 * Creates a new role with title and description
 */
export async function createRole(
  page: Page,
  title: string,
  description: string
) {
  // Ensure session is stable before creating role
  await waitForSessionStability(page);

  await page.getByTestId('GroupRolesNewButton').click();
  await expect(page.getByText('Add role')).toBeVisible();

  await fillFormField(page, 'RoleTitleInput', title);
  await fillFormField(page, 'RoleDescriptionInput', description);

  await page.getByText('Save').click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
}

/**
 * Assigns a role to a member
 */
export async function assignRoleToMember(
  page: Page,
  roleName: string,
  memberIndex = 0
) {
  // Ensure session is stable before assigning role
  await waitForSessionStability(page);

  const memberRow = page.getByTestId('MemberRow').nth(memberIndex);
  await expect(memberRow).toBeVisible();
  await memberRow.click();

  await expect(page.getByText('Assign role')).toBeVisible();
  await page.getByText('Assign role').click();
  await page.getByRole('dialog').getByText(roleName).click();

  await page.waitForTimeout(2000); // Wait for assignment to complete
}

/**
 * Unassigns a role from a member
 */
export async function unassignRoleFromMember(
  page: Page,
  roleName: string,
  memberIndex = 0
) {
  // Ensure session is stable before unassigning role
  await waitForSessionStability(page);

  const memberRow = page.getByTestId('MemberRow').nth(memberIndex);
  await memberRow.click();

  await page.getByText('Assign role').click();
  await page.getByRole('dialog').getByText(roleName).click(); // This should unassign the role

  await page.waitForTimeout(2000);
}

/**
 * Bans a user from a group
 */
export async function banUserFromGroup(page: Page, memberName: string) {
  // Navigate to members page - always navigate since we might be in wrong context
  await openGroupSettings(page);
  await page.getByTestId('GroupMembers').click();

  // Wait for members page to load - wait for member rows to appear
  await page.waitForTimeout(2000);
  await expect(page.getByTestId('MemberRow').first()).toBeVisible({
    timeout: 5000,
  });

  // Find and click on the member
  await page.getByTestId('MemberRow').filter({ hasText: memberName }).click();

  await expect(page.getByText('Ban User')).toBeVisible();
  await page.getByText('Ban User').click();

  // Wait for the action to complete and sheet to close
  await page.waitForTimeout(3000);

  // Close sheet if still open by pressing Escape
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
}

/**
 * Unbans a user from a group
 */
export async function unbanUserFromGroup(page: Page, memberName: string) {
  // Navigate to members page - always navigate since we might be in wrong context
  await openGroupSettings(page);
  await page.getByTestId('GroupMembers').click();

  // Wait for members page to load - wait for member rows to appear
  await page.waitForTimeout(2000);
  await expect(page.getByTestId('MemberRow').first()).toBeVisible({
    timeout: 5000,
  });

  // Scroll down to find banned users section
  await page.getByTestId('MemberRow').filter({ hasText: memberName }).click();

  await expect(page.getByText('Unban User')).toBeVisible();
  await page.getByText('Unban User').click();

  await page.waitForTimeout(2000); // Wait for unban to complete
}

/**
 * Kicks a user from a group
 */
export async function kickUserFromGroup(page: Page, memberName: string) {
  // Navigate to members page - always navigate since we might be in wrong context
  await openGroupSettings(page);
  await page.getByTestId('GroupMembers').click();

  // Wait for members page to load - wait for member rows to appear
  await page.waitForTimeout(2000);
  await expect(page.getByTestId('MemberRow').first()).toBeVisible({
    timeout: 5000,
  });

  // Find and click on the member
  await page.getByTestId('MemberRow').filter({ hasText: memberName }).click();

  await expect(page.getByText('Kick User')).toBeVisible();

  // Set up dialog handler to accept the confirmation
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toContain('Kick');
    expect(dialog.message()).toContain('invalidate all the invitations');
    await dialog.accept();
  });

  await page.getByText('Kick User').click();

  await page.waitForTimeout(2000); // Wait for kick to complete
}

/**
 * Forwards a message to a specific contact via DM
 */
export async function forwardMessageToDM(
  page: Page,
  messageText: string,
  contactId: string
) {
  // Ensure session is stable before forwarding message
  await waitForSessionStability(page);

  await longPressMessage(page, messageText);
  await page.getByText('Forward', { exact: true }).click();

  // Verify forward sheet opened
  await expect(page.getByText('Forward to channel')).toBeVisible();

  // Search for the contact's DM
  await page.getByPlaceholder('Search channels').fill(contactId);
  await page.waitForTimeout(2000); // Wait longer for search results

  // Try to click on the contact using a more specific selector
  try {
    // First try with test ID if available
    const contactRow = page.getByTestId(`ChannelListItem-${contactId}`);
    if (await contactRow.isVisible({ timeout: 2000 })) {
      await contactRow.click();
    } else {
      // Fallback to text-based selection with force click to handle overlays
      await page.getByText(contactId).first().click({ force: true });
    }
  } catch (error) {
    // Final fallback: try clicking with force
    await page.getByText(contactId).first().click({ force: true });
  }

  // Confirm forward
  await page.getByText(`Forward to ${contactId}`).click();
}

/**
 * Forwards a group reference to a specified channel
 */
export async function forwardGroupReference(page: Page, channelName: string) {
  // Ensure session is stable before forwarding group reference
  await waitForSessionStability(page);

  // Click the Forward button in group info
  await page.getByTestId('GroupQuickAction-Forward reference').click();

  // Verify forward sheet opened
  await expect(page.getByText('Forward workspace')).toBeVisible();
  const forwardDialog = page.getByRole('dialog').filter({
    hasText: 'Forward workspace',
  });

  // Search for the channel
  await forwardDialog.getByPlaceholder('Search channels').fill(channelName);
  await page.waitForTimeout(2000);

  // Click on the channel in the modal (not the sidebar)
  const channelRow = forwardDialog.getByTestId(
    `ChannelListItem-${channelName}`
  );
  await expect(channelRow).toBeVisible({ timeout: 5000 });
  await channelRow.click();

  // Wait for the confirm button to appear and become clickable
  const confirmButton = forwardDialog.getByText(`Forward to ${channelName}`);
  await expect(confirmButton).toBeVisible({ timeout: 5000 });
  await confirmButton.click();

  // Verify toast appears
  await expect(page.getByText('Forwarded')).toBeVisible({ timeout: 5000 });

  // Verify modal closes
  await expect(page.getByText('Forward to channel')).not.toBeVisible({
    timeout: 3000,
  });
}

/**
 * Creates a new channel with title and type
 */
export async function createChannel(
  page: Page,
  title: string,
  type: 'chat' | 'notes' | 'gallery' = 'chat'
) {
  // Ensure session is stable before creating channel
  await waitForSessionStability(page);

  // Click the "New" button in the header
  await page.getByText('New', { exact: true }).click();

  // Click "New channel" from the action sheet, not the workspace panel
  await expect(page.getByTestId('ActionSheetAction-New channel')).toBeVisible({
    timeout: 5000,
  });
  await page.getByTestId('ActionSheetAction-New channel').click();

  await expect(
    page.getByText('Create a new channel', { exact: true })
  ).toBeVisible();

  await fillFormField(page, 'ChannelTitleInput', title);

  if (type === 'notes') {
    await page.getByText('Notebook', { exact: true }).click();
  } else if (type === 'gallery') {
    await page.getByText('Gallery', { exact: true }).click();
  }

  await page.getByText('Create channel').click();

  // Wait for the sheet to close
  await expect(
    page.getByText('Create a new channel', { exact: true })
  ).not.toBeVisible({
    timeout: 5000,
  });

  // Wait a bit longer for the channel to be created on the backend
  await page.waitForTimeout(2000);
}

/**
 * Creates a legacy %diary ("bulletin") channel by poking %channels directly.
 *
 * The create-channel sheet no longer offers the diary type — %notes replaced it
 * and new diary channels are refused (TLON-6480). Legacy diary reading and
 * writing still has to work, so the specs that cover it build their fixture out
 * of band rather than through a UI affordance that no longer exists.
 *
 * Must be called from a screen whose URL carries the group id (e.g. the group's
 * manage-channels screen). Returns the new channel's nest.
 */
export async function createDiaryChannel(page: Page, title: string) {
  const groupId = groupIdFromUrl(page);
  const name = `bulletin-${Date.now().toString(36)}`;

  const { status, channelId } = await page.evaluate(
    async ([group, channelName, channelTitle]) => {
      const our = (window as unknown as { ship: string }).ship;
      const uid = `${Math.floor(Date.now() / 1000)}-${Math.random()
        .toString(16)
        .slice(2, 8)}`;
      const response = await fetch(`/~/channel/${uid}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify([
          {
            id: 1,
            action: 'poke',
            ship: our,
            app: 'channels',
            mark: 'channel-action-2',
            json: {
              create: {
                kind: 'diary',
                group,
                name: channelName,
                title: channelTitle,
                description: '',
                meta: null,
                readers: [],
                writers: [],
              },
            },
          },
        ]),
      });
      return {
        status: response.status,
        channelId: `diary/~${our}/${channelName}`,
      };
    },
    [groupId, name, title] as const
  );

  expect(status, 'diary create poke was not accepted by eyre').toBe(204);

  // The app is already subscribed to %channels, so the new channel arrives over
  // the existing stream and shows up in the list it was created from.
  await expect(
    page.getByTestId(new RegExp(`^ChannelItem-${escapeForRegExp(title)}-`))
  ).toBeVisible({ timeout: 15000 });

  return channelId;
}

/**
 * Reads the group id out of the current URL (`.../group/<id>/...`).
 *
 * The id is a flag (`~ship/name`). React Navigation percent-encodes it into the
 * path, but the unencoded form is matched too so this doesn't silently capture
 * just the host.
 */
export function groupIdFromUrl(page: Page) {
  const match = page.url().match(/\/group\/(~[a-z-]+(?:%2F|\/)[^/?#]+)/i);
  if (!match) {
    throw new Error(`No group id in URL: ${page.url()}`);
  }
  return decodeURIComponent(match[1]);
}

function escapeForRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Edits a channel's title and description
 */
export async function editChannel(
  page: Page,
  channelName: string,
  newTitle?: string,
  newDescription?: string,
  channelIndex = 0
) {
  // Ensure session is stable before editing channel
  await waitForSessionStability(page);

  // Navigate to Channel info screen
  await page
    .getByTestId(`ChannelItem-${channelName}-${channelIndex}`)
    .getByTestId('EditChannelButton')
    .first()
    .click();
  await expect(
    page
      .getByTestId('ChatDetailsHeader')
      .getByText('Channel info', { exact: true })
      .first()
  ).toBeVisible();

  // Click edit button to go to Edit channel info screen
  await page.getByTestId('DetailsEditButton').first().click();
  await expect(page.getByText('Edit channel info')).toBeVisible();

  if (newTitle) {
    await fillFormField(page, 'ChannelTitleInput', newTitle, true);
  }
  if (newDescription) {
    await fillFormField(page, 'ChannelDescriptionInput', newDescription);
  }

  await page.getByText('Save').click();

  // Wait for save to complete - returns to Channel info screen
  // Use specific selector to avoid matching sidebar title
  await expect(
    page
      .getByTestId('ChatDetailsHeader')
      .getByText('Channel info', { exact: true })
      .first()
  ).toBeVisible({ timeout: 5000 });

  // Navigate back to Channels view (ManageChannels screen title is "Channels")
  // Use specific selector to click the back button in ChatDetailsHeader, not the sidebar's back button
  await page
    .getByTestId('ChatDetailsHeader')
    .getByTestId('HeaderBackButton')
    .first()
    .click();
  await expect(
    page.getByTestId('ScreenHeaderTitle').getByText('Channels')
  ).toBeVisible({ timeout: 5000 });
}

/**
 * Deletes a channel
 */
export async function deleteChannel(
  page: Page,
  channelName: string,
  channelIndex = 0
) {
  // Ensure session is stable before deleting channel
  await waitForSessionStability(page);

  // Navigate to Channel info screen
  await page
    .getByTestId(`ChannelItem-${channelName}-${channelIndex}`)
    .getByTestId('EditChannelButton')
    .first()
    .click();
  await expect(
    page
      .getByTestId('ChatDetailsHeader')
      .getByText('Channel info', { exact: true })
      .first()
  ).toBeVisible();

  // Click delete channel button
  await page.getByText('Delete channel', { exact: true }).first().click();
  await expect(page.getByText('This action cannot be undone.')).toBeVisible();
  await page
    .getByRole('dialog')
    .getByText('Delete channel', { exact: true })
    .click();
}

const accessLevelValues = {
  'No access': '0',
  'Can view': '1',
  'Can post': '2',
  'Can view and edit': '2',
} as const;

type AccessLevel = keyof typeof accessLevelValues;

/**
 * Picks an access level on the channel permissions screen, for 'Everyone' or
 * a role by its title. A role only has a choice while everyone has less than
 * full access, so set Everyone first.
 */
export async function setAccessLevel(
  page: Page,
  who: string,
  level: AccessLevel
) {
  const picker = page.getByTestId(`AccessLevel-${who}`);
  await expect(picker).toBeVisible();
  await picker.selectOption(accessLevelValues[level]);
  await expect(picker).toHaveValue(accessLevelValues[level]);
}

/** Checks the access level picked for 'Everyone' or a role. */
export async function expectAccessLevel(
  page: Page,
  who: string,
  level: AccessLevel
) {
  await expect(page.getByTestId(`AccessLevel-${who}`)).toHaveValue(
    accessLevelValues[level]
  );
}

/**
 * Toggles group/chat pin/unpin status
 */
export async function toggleChatPin(page: Page) {
  // Ensure session is stable before toggling pin
  await waitForSessionStability(page);

  try {
    if (await page.getByText('Unpin').isVisible({ timeout: 1000 })) {
      await page.getByText('Unpin').click();
      await page.getByText('Pin').waitFor({ state: 'visible', timeout: 2000 });
      return 'unpinned';
    } else if (await page.getByText('Pin').isVisible({ timeout: 1000 })) {
      await page.getByText('Pin').click();
      await page
        .getByText('Unpin')
        .waitFor({ state: 'visible', timeout: 2000 });
      return 'pinned';
    }
  } catch (error) {
    console.warn('Could not determine pin state or toggle pin status');
  }
  return null;
}

/**
 * Changes group privacy setting
 */
export async function setGroupPrivacy(
  page: Page,
  privacy: 'public' | 'private' | 'secret'
) {
  // Ensure session is stable before changing privacy
  await waitForSessionStability(page);

  await page.getByTestId('GroupPrivacy').click();

  await expect(page.getByText('Workspace privacy')).toBeVisible();

  await page.getByTestId(`GroupPrivacyOption-${privacy}`).click();

  // Wait for the privacy change to be processed
  await page.waitForTimeout(2000);

  // Navigate back to close the privacy screen
  await navigateBack(page);

  // Wait for navigation and verify we're back on group settings
  await expect(page.getByText('Workspace info')).toBeVisible({ timeout: 5000 });

  // Wait additional time for the privacy change to sync
  await page.waitForTimeout(1000);
}

/**
 * Changes group notification settings
 */
export async function setGroupNotifications(
  page: Page,
  level:
    | 'All activity'
    | 'Posts and mentions'
    | 'Mentions and replies'
    | 'Nothing'
) {
  // Ensure session is stable before changing notifications
  await waitForSessionStability(page);

  await page.getByTestId('GroupNotifications').click();
  await expect(
    page.getByText('Workspace posts, mentions, and replies', { exact: true })
  ).toBeVisible();
  await page.getByText(level, { exact: true }).click();
}

/**
 * Creates a channel section
 */
export async function createChannelSection(page: Page, sectionName: string) {
  // Ensure session is stable before creating channel section
  await waitForSessionStability(page);

  // Click the "New" button in the header
  await page.getByText('New', { exact: true }).click();

  // Click "New section" from the action sheet (use .first() to avoid strict mode violation)
  await expect(page.getByText('New section').first()).toBeVisible({
    timeout: 5000,
  });
  await page.getByText('New section').first().click();

  await expect(page.getByText('Add section')).toBeVisible();

  await fillFormField(page, 'SectionNameInput', sectionName, true);
  await page.getByText('Save').click();

  // Wait for section creation (optional)
  try {
    await expect(page.getByText(sectionName)).toBeVisible({
      timeout: 10000,
    });
  } catch (e) {
    // Optional assertion - continue if it fails
  }
}

/**
 * Verifies element count in a container
 */
export async function verifyElementCount(
  page: Page,
  containerTestId: string,
  expectedCount: number
) {
  await page.waitForTimeout(500);
  await expect(page.getByTestId(containerTestId)).toContainText(
    expectedCount.toString()
  );
}

/**
 * Opens the group customization screen
 */
export async function openGroupCustomization(page: Page) {
  const customizationButtonIds = [
    'EmptyChannelEditGroupButton',
    'GroupOptionsEditGroupInfoButton',
    'ActionSheetAction-Edit group info',
  ];
  let clicked = await clickFirstVisibleTestId(
    page,
    customizationButtonIds,
    3000
  );

  if (!clicked) {
    const headerEditButton = page.locator(
      '[data-testid="ChatDetailsHeader"] [data-testid="DetailsEditButton"]:visible'
    );
    if ((await headerEditButton.count()) === 1) {
      await headerEditButton.click();
      clicked = true;
    }
  }
  if (!clicked) {
    throw new Error('Could not find any visible group customization button');
  }
  await expect(page.getByText('Edit workspace info')).toBeVisible();
}

/**
 * Changes the group name
 */
export async function changeGroupName(page: Page, newName: string) {
  // Ensure session is stable before changing group name
  await waitForSessionStability(page);

  await page.getByTestId('GroupTitleInput').click();
  await fillFormField(page, 'GroupTitleInput', newName, true);
  await page.getByText('Save').click();
}

/**
 * Changes the group description
 */
export async function changeGroupDescription(page: Page, description: string) {
  // Ensure session is stable before changing group description
  await waitForSessionStability(page);

  await page.getByTestId('GroupDescriptionInput').click();
  await fillFormField(page, 'GroupDescriptionInput', description, true);
  await page.getByText('Save').click();
}

/**
 * Attempts to change group icon (handles web file picker behavior)
 */
export async function changeGroupIcon(page: Page, imagePath?: string) {
  // On web, the icon opens the picker sheet.
  const icon = page.getByTestId('ImageInputPreview');
  await expect(icon).toBeVisible({ timeout: 5000 });
  await icon.click();

  // Wait for the attachment dialog to appear
  await expect(page.getByText('Attach a file')).toBeVisible({ timeout: 5000 });

  // Use provided image path or default to test image
  const imageToUpload =
    imagePath || path.join(__dirname, 'assets', 'test-group-icon.jpg');

  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByText('Photo Library', { exact: true }).click(),
  ]);

  // Set the files on the file chooser
  await fileChooser.setFiles(imageToUpload);

  // Wait for upload to complete and dialog to close
  // The AttachmentSheet should close automatically after file selection
  await page.waitForTimeout(3000);
}

// Notebook-related helper functions

/**
 * Creates a new notebook post
 */
export async function createNotebookPost(
  page: Page,
  title: string,
  content: string
) {
  // Wait for add button to be ready and click
  await expect(page.getByTestId('AddNotebookPost')).toBeVisible({
    timeout: 10000,
  });
  await page.getByTestId('AddNotebookPost').click();

  // Fill in title with deterministic wait
  const titleInput = page.getByRole('textbox', { name: 'New Title' });
  await expect(titleInput).toBeVisible({ timeout: 5000 });
  await titleInput.click();
  await titleInput.fill(title);

  // Wait for iframe to be properly loaded and accessible
  const iframe = page.locator('iframe');
  await expect(iframe).toBeVisible({ timeout: 10000 });

  // Wait for iframe content to be ready
  await iframe.waitFor({ state: 'attached' });
  const contentFrame = iframe.contentFrame();
  if (!contentFrame) {
    throw new Error('Iframe content frame not available');
  }

  // Wait for editor to be initialized with placeholder text (with ellipsis)
  await expect(contentFrame.getByRole('paragraph')).toBeVisible({
    timeout: 5000,
  });

  // Click in the editor area to focus
  await contentFrame.getByRole('paragraph').click();

  // Use more stable selector - target the paragraph element directly
  const editorParagraph = contentFrame.getByRole('paragraph');
  await expect(editorParagraph).toBeVisible({ timeout: 3000 });
  await editorParagraph.fill(content);

  // Wait for post button to be enabled and click
  const postButton = page.getByTestId('BigInputPostButton');
  await expect(postButton).toBeVisible({ timeout: 5000 });

  // Ensure session is stable before posting
  await waitForSessionStability(page);

  await postButton.click();

  // Wait for post to appear in the channel with the correct title
  await expect(page.getByText(title).first()).toBeVisible({ timeout: 15000 });

  // Wait for backend to sync the post data to prevent 500 "hosed" errors
  // This prevents race conditions when immediately clicking the post
  await page.waitForTimeout(3000);
}

// Gallery-related helper functions

/**
 * Creates a new gallery post
 */
export async function createGalleryPost(page: Page, content: string) {
  await page.getByTestId('AddGalleryPost').click();
  await page.getByTestId('AddGalleryPostText').click();

  // Wait for iframe to be properly loaded and accessible
  const iframe = page.locator('iframe');
  await expect(iframe).toBeVisible({ timeout: 10000 });

  // Wait for iframe content to be ready
  await iframe.waitFor({ state: 'attached' });
  const contentFrame = iframe.contentFrame();
  if (!contentFrame) {
    throw new Error('Iframe content frame not available');
  }

  // Wait for editor to be initialized
  await expect(contentFrame.getByRole('paragraph')).toBeVisible({
    timeout: 5000,
  });

  // Click in the editor area to focus
  await contentFrame.getByRole('paragraph').click();

  // Use more stable selector - target the paragraph element directly
  const editorParagraph = contentFrame.getByRole('paragraph');
  await expect(editorParagraph).toBeVisible({ timeout: 3000 });
  await editorParagraph.fill(content);

  // Ensure session is stable before posting
  await waitForSessionStability(page);

  await page.getByTestId('BigInputPostButton').click();
  await page.waitForTimeout(1500);
  await expect(page.getByText(content).first()).toBeVisible();
}

/**
 * Creates a new gallery image post.
 */
export async function createGalleryImagePost(
  page: Page,
  caption?: string,
  imagePath?: string
) {
  const imageToUpload =
    imagePath || path.join(__dirname, 'assets', 'test-group-icon.jpg');

  await page.getByTestId('AddGalleryPost').click();

  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('AddGalleryPostImage').click(),
  ]);

  await fileChooser.setFiles(imageToUpload);

  await expect(page.getByTestId('GalleryPostButton')).toBeVisible({
    timeout: 10000,
  });

  if (caption) {
    await page.getByPlaceholder('Add a caption...').fill(caption);
  }

  await page.getByTestId('GalleryPostButton').click();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('GalleryPostContentPreview')).toBeVisible({
    timeout: 15000,
  });

  if (caption) {
    await expect(page.getByText(caption).first()).toBeVisible({
      timeout: 45000,
    });
  }
}

// Chat-related helper functions

/**
 * Sends a message in the current channel
 */
export async function sendMessage(page: Page, message: string) {
  // Ensure session is stable before sending message
  await waitForSessionStability(page);

  await page.getByTestId('MessageInput').click();
  await page.fill('[data-testid="MessageInput"]', message);
  await expect(page.getByTestId('MessageInputSendButton')).toBeVisible({
    timeout: 10000,
  });
  await page.getByTestId('MessageInputSendButton').click();
  // Wait for message to appear
  await expect(
    page.getByTestId('Post').getByText(message, { exact: true }).first()
  ).toBeVisible({ timeout: 10000 });
  // Wait for input to be cleared to prevent race conditions
  await expect(async () => {
    const inputValue = await page.getByTestId('MessageInput').inputValue();
    return inputValue === '';
  }).toPass({ timeout: 5000, intervals: [100, 200, 500] });
}

type ExpectedMentionInline = { ship: string } | { sect: string | null };

type SendMentionMessageOptions = {
  inputText: string;
  suggestionTestId: string;
  selectedMentionTestId: string;
  expectedInputText: RegExp;
  expectedPostText: string | RegExp;
  expectedMentionInline: ExpectedMentionInline;
  postMentionTestId: string;
};

async function expectMentionSelected(
  page: Page,
  expectedText: RegExp,
  selectedMentionTestId: string
) {
  const messageInput = page.getByTestId('MessageInput');
  await expect
    .poll(async () => (await messageInput.inputValue()).trim())
    .toMatch(expectedText);
  await expect(page.getByTestId(selectedMentionTestId)).toBeVisible();
}

async function expectMessageInputReady(page: Page) {
  const messageInput = page.getByTestId('MessageInput');
  const selectedMentions = page.locator('[data-testid^="SelectedMention-"]');
  let readySince = 0;

  await expect
    .poll(
      async () => {
        const [value, selectedMentionCount] = await Promise.all([
          messageInput.inputValue(),
          selectedMentions.count(),
        ]);

        if (value.trim() !== '' || selectedMentionCount > 0) {
          readySince = 0;
          return 'busy';
        }

        readySince ||= Date.now();
        return Date.now() - readySince >= 250 ? 'ready' : 'settling';
      },
      { timeout: 10000, intervals: [50, 100, 100, 250] }
    )
    .toBe('ready');
}

function waitForChannelPost(page: Page) {
  return page.waitForResponse(
    (response) => {
      const request = response.request();
      const postData = request.postData();

      return (
        request.method() === 'PUT' &&
        response.status() === 204 &&
        response.url().includes('/~/channel/') &&
        (!postData ||
          (postData.includes('"post"') && postData.includes('"add"')))
      );
    },
    { timeout: 10000 }
  );
}

function getPostAddFromChannelAction(postData: string | null) {
  expect(postData).toBeTruthy();

  const events = JSON.parse(postData ?? '[]') as {
    json?: {
      channel?: {
        action?: {
          post?: {
            add?: { content?: unknown };
            reply?: {
              action?: {
                add?: { content?: unknown };
              };
            };
          };
        };
      };
    };
  }[];
  const event = events.find(
    (event) =>
      event.json?.channel?.action?.post?.add ||
      event.json?.channel?.action?.post?.reply?.action?.add
  );
  const post = event?.json?.channel?.action?.post;
  const postAdd = post?.add ?? post?.reply?.action?.add;

  expect(postAdd).toBeTruthy();
  return postAdd;
}

/**
 * Sends a message containing a rich mention and verifies the selected,
 * serialized, and rendered mention state.
 */
export async function sendMentionMessage(
  page: Page,
  {
    inputText,
    suggestionTestId,
    selectedMentionTestId,
    expectedInputText,
    expectedPostText,
    expectedMentionInline,
    postMentionTestId,
  }: SendMentionMessageOptions
) {
  await waitForSessionStability(page);
  await expectMessageInputReady(page);

  await page.getByTestId('MessageInput').click();
  await page.fill('[data-testid="MessageInput"]', inputText);
  await expect(page.getByTestId(suggestionTestId)).toBeVisible();
  await page.getByTestId(suggestionTestId).click();
  await expectMentionSelected(page, expectedInputText, selectedMentionTestId);

  const postResponse = waitForChannelPost(page);
  await page.getByTestId('MessageInputSendButton').click();
  const response = await postResponse;
  const postAdd = getPostAddFromChannelAction(response.request().postData());
  expect(postAdd?.content).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        inline: expect.arrayContaining([
          expect.objectContaining(expectedMentionInline),
        ]),
      }),
    ])
  );

  const post = page
    .getByTestId('Post')
    .filter({
      has: page.getByTestId(postMentionTestId),
      hasText: expectedPostText,
    })
    .first();
  await expect(post).toBeVisible({ timeout: 10000 });
  await expect(post.getByTestId(postMentionTestId)).toBeVisible();
  await expectMessageInputReady(page);
}

function flattenInlineText(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(flattenInlineText).join('');
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('inline' in obj) {
      return flattenInlineText(obj.inline);
    }
    if (typeof obj.text === 'string') {
      return obj.text;
    }
    return Object.values(obj).map(flattenInlineText).join('');
  }
  return '';
}

function containsRichMentionInline(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(containsRichMentionInline);
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('ship' in obj || 'sect' in obj) {
      return true;
    }
    return Object.values(obj).some(containsRichMentionInline);
  }
  return false;
}

/**
 * Types an active mention query, clicks the send button without selecting
 * the suggestion, and asserts that the message sends as literal text and
 * the mention popup dismisses.
 */
export async function sendUnselectedMentionMessage(
  page: Page,
  {
    inputText,
    suggestionTestId,
    expectedLiteralText,
    containerSelector,
  }: {
    inputText: string;
    suggestionTestId: string;
    expectedLiteralText: string | RegExp;
    containerSelector?: string;
  }
) {
  await waitForSessionStability(page);

  const root = containerSelector ? page.locator(containerSelector) : page;
  const messageInput = root.getByTestId('MessageInput');
  const sendButton = root.getByTestId('MessageInputSendButton');
  const suggestion = root.getByTestId(suggestionTestId);

  if (!containerSelector) {
    await expectMessageInputReady(page);
  }

  await messageInput.click();
  await messageInput.fill(inputText);
  await expect(suggestion).toBeVisible();

  const postResponse = waitForChannelPost(page);
  await sendButton.click();
  const response = await postResponse;
  const postAdd = getPostAddFromChannelAction(response.request().postData());

  const flattened = flattenInlineText(postAdd?.content);
  expect(flattened).toMatch(expectedLiteralText);
  expect(containsRichMentionInline(postAdd?.content)).toBe(false);

  const post = page
    .getByTestId('Post')
    .filter({ hasText: expectedLiteralText })
    .first();
  await expect(post).toBeVisible({ timeout: 10000 });

  await expect(suggestion).toBeHidden();
  await expect(messageInput).toHaveValue('');

  if (!containerSelector) {
    await expectMessageInputReady(page);
  }
}

/**
 * Long presses on a message to open the context menu
 */
export async function longPressMessage(page: Page, messageText: string) {
  // Check if page is still valid
  if (page.isClosed()) {
    throw new Error('Page has been closed');
  }

  try {
    await expect(
      page.getByTestId('ChatMessageDeliveryStatus').first()
    ).not.toBeVisible({ timeout: 10000 });

    const text = page.getByText(messageText, { exact: true });
    const post = page.getByTestId('Post').filter({ has: text }).first();
    await expect(post.locator(text).first()).toBeVisible({ timeout: 10000 });
    // Gallery preview text ignores pointer events. The post handles hover.
    await post.hover();

    // A new message can move a different row under the pointer.
    const actionsTrigger = post.getByTestId('MessageActionsTrigger');
    await expect(actionsTrigger).toBeVisible({ timeout: 5000 });
    await actionsTrigger.click();

    // Wait for the action menu to be visible by checking for context-specific menu items
    await page.getByTestId('ChatMessageActions').waitFor({
      state: 'visible',
      timeout: 5000,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (
      errorMessage?.includes('Target closed') ||
      errorMessage?.includes('Target page, context or browser has been closed')
    ) {
      console.error('Page was closed during operation');
      throw new Error('Test context was closed prematurely');
    }
    throw error;
  }
}

/**
 * Starts a thread from a message
 */
export async function startThread(page: Page, messageText: string) {
  // Ensure session is stable before starting thread
  await waitForSessionStability(page);

  await longPressMessage(page, messageText);
  // Menu is already visible from longPressMessage, click Reply to start thread
  await expect(page.getByText('Reply', { exact: true })).toBeVisible({
    timeout: 10000,
  });
  await page.getByText('Reply', { exact: true }).click();
  await page.waitForTimeout(500);
  await expect(page.getByRole('textbox', { name: 'Reply' })).toBeVisible();
}

/**
 * Sends a reply in a thread
 */
export async function sendThreadReply(page: Page, replyText: string) {
  // Ensure session is stable before sending thread reply
  await waitForSessionStability(page);

  await page.getByRole('textbox', { name: 'Reply' }).click();
  await page.getByRole('textbox', { name: 'Reply' }).fill(replyText);
  await page
    .locator('#reply-container')
    .getByTestId('MessageInputSendButton')
    .click();
  await page.waitForTimeout(1000);
  await expect(page.getByText(replyText, { exact: true })).toBeVisible();
  await page.waitForTimeout(1000);
}

/**
 * Reacts to a message with an emoji
 */
export async function reactToMessage(
  page: Page,
  messageText: string,
  emoji: 'thumb' | 'heart' | 'laughing' = 'thumb'
) {
  // Ensure session is stable before reacting to message
  await waitForSessionStability(page);

  await longPressMessage(page, messageText);
  const reactionAction = page.getByTestId(`EmojiToolbarButton-${emoji}`);
  // A visible popup can still place its reaction toolbar above the viewport.
  await expect(reactionAction).toBeInViewport({ ratio: 1 });
  await reactionAction.click();

  // Map emoji names to actual emoji characters
  const emojiMap = {
    thumb: '👍',
    heart: '❤️',
    laughing: '😆',
  };

  await expect(
    page.getByTestId('ReactionDisplay').getByText(emojiMap[emoji])
  ).toBeVisible();
}

/**
 * Removes a reaction from a message
 */
export async function removeReaction(page: Page, emoji: string = '👍') {
  // Ensure session is stable before removing reaction
  await waitForSessionStability(page);

  const reactionButton = page.getByText(emoji);
  await reactionButton.click();
  await page.waitForTimeout(1000);
  await expect(reactionButton).not.toBeVisible();
}

/**
 * Quote replies to a message
 */
export async function quoteReply(
  page: Page,
  originalMessage: string,
  replyText: string,
  isDM = false
) {
  // Ensure session is stable before quote reply
  await waitForSessionStability(page);

  await longPressMessage(page, originalMessage);
  await page.getByText('Quote', { exact: true }).click();

  // In DM context, there's no "Chat Post" text, just quoted content in input
  if (!isDM) {
    // The composer sits below the message list, so its quote preview is the
    // last match on screen. Anchoring to it rather than to the whole page
    // matters once the channel already holds a quote reply: that earlier reply
    // renders its own "Chat Post" reference in the feed, which used to make
    // these two locators resolve to several elements and fail strict mode.
    await expect(page.getByText('Chat Post').last()).toBeVisible();
    await expect(page.getByText(originalMessage).last()).toBeVisible(); // Quote shows original
  }

  const messageInput = page.getByTestId('MessageInput');
  await messageInput.click();

  if (isDM) {
    // In DMs, the quote is already inserted as "> originalMessage"
    // We need to append our reply text to the existing quoted content
    const currentValue = await messageInput.inputValue();
    await messageInput.fill(currentValue + '\n' + replyText);
  } else {
    // In group channels, we can just fill the reply text
    await messageInput.fill(replyText);
  }

  await page.getByTestId('MessageInputSendButton').click();

  await expect(
    page.getByText(replyText, { exact: true }).first()
  ).toBeVisible();
}

/**
 * Quote replies to a message in thread context
 */
export async function threadQuoteReply(
  page: Page,
  originalMessage: string,
  replyText: string,
  isDM = false
) {
  // Use the thread-specific message interaction
  await page.getByText(originalMessage).first().click();
  await page.waitForTimeout(500);
  await page.getByTestId('MessageActionsTrigger').click();
  await page.waitForTimeout(500);
  await page.getByText('Quote', { exact: true }).click();

  // In DM threads, there's no "Chat Post" text, just quoted content in reply input
  if (!isDM) {
    await expect(page.getByText('Chat Post')).toBeVisible();
    await expect(page.getByText(originalMessage).nth(1)).toBeVisible(); // Quote shows original
  }

  // Use thread-specific reply input
  const replyInput = page.getByPlaceholder('Reply');
  await replyInput.click();

  if (isDM) {
    // In DM threads, the quote is already inserted as "> originalMessage"
    // We need to append our reply text to the existing quoted content
    const currentValue = await replyInput.inputValue();
    await replyInput.fill(currentValue + '\n' + replyText);
  } else {
    // In group channels, we can just fill the reply text
    await replyInput.fill(replyText);
  }

  await page
    .locator('#reply-container')
    .getByTestId('MessageInputSendButton')
    .click();

  await page.waitForTimeout(1000);
  await expect(page.getByText(replyText, { exact: true })).toBeVisible();
}

/**
 * Hides a message
 */
export async function hideMessage(
  page: Page,
  messageText: string,
  isDM = false
) {
  // Ensure session is stable before hiding message
  await waitForSessionStability(page);

  await longPressMessage(page, messageText);
  await page.getByText('Hide message', { exact: true }).click();
  if (!isDM) {
    await expect(
      page.getByText(messageText, { exact: true })
    ).not.toBeVisible();
  } else {
    await expect(
      page.getByText('Message hidden or flagged').first()
    ).toBeVisible();
  }
}

/**
 * Reports a message
 */
export async function reportMessage(page: Page, messageText: string) {
  // Ensure session is stable before reporting message
  await waitForSessionStability(page);

  await longPressMessage(page, messageText);
  await page.getByText('Report message').click();
  await expect(page.getByText(messageText, { exact: true })).not.toBeVisible();
}

export function acceptDeleteConfirmation(
  page: Page,
  postTerm: 'message' | 'post'
) {
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toContain(`Delete ${postTerm}?`);
    expect(dialog.message()).toContain('This action cannot be undone.');
    await dialog.accept();
  });
}

export function dismissDeleteConfirmation(
  page: Page,
  postTerm: 'message' | 'post'
) {
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toContain(`Delete ${postTerm}?`);
    expect(dialog.message()).toContain('This action cannot be undone.');
    await dialog.dismiss();
  });
}

/**
 * Deletes a message
 */
export async function deleteMessage(page: Page, messageText: string) {
  // Ensure session is stable before deleting message
  await waitForSessionStability(page);

  await longPressMessage(page, messageText);
  acceptDeleteConfirmation(page, 'message');
  await page.getByText('Delete message').click();
  await expect(
    page.getByTestId('Post').getByText(messageText, { exact: true }).first()
  ).not.toBeVisible();
}

/**
 * Deletes a post
 */
export async function deletePost(page: Page, postText: string) {
  // Ensure session is stable before deleting post
  await waitForSessionStability(page);

  await longPressMessage(page, postText);
  acceptDeleteConfirmation(page, 'post');
  await page.getByText('Delete post').click();
  await expect(page.getByText(postText, { exact: true })).not.toBeVisible();
}

/**
 * Waits for the session to be stable and ready for operations
 */
export async function waitForSessionStability(page: Page) {
  await page.waitForTimeout(200);

  // Check if we're in a context where ScreenHeaderSubtitle exists (chat/channel context)
  const subtitleCount = await page.getByTestId('ScreenHeaderSubtitle').count();

  if (subtitleCount === 0) {
    // Not in a chat/channel context, skip stability checks
    return;
  }

  await page.waitForSelector('[data-testid="ScreenHeaderSubtitle"]', {
    state: 'attached',
    timeout: 5000,
  });

  const screenHeaderSubtitle = page.getByTestId('ScreenHeaderSubtitle');
  const screenHeaderLoadingText = page.getByTestId('ScreenHeaderLoadingText');

  const loadingStates = [
    'Loading…',
    'Connecting...',
    'Reconnecting...',
    'Initializing...',
    'Disconnected',
    'Syncing with node...',
    'Loading messages…',
  ];

  for (const state of loadingStates) {
    await Promise.all([
      expect(screenHeaderSubtitle.getByText(state))
        .not.toBeVisible({ timeout: 1000 })
        .catch(() => {}), // Element might not exist, that's okay
      expect(screenHeaderLoadingText.getByText(state))
        .not.toBeVisible({ timeout: 1000 })
        .catch(() => {}), // Element might not exist, that's okay
    ]);
  }

  // Check for message delivery status
  await expect(page.getByTestId('ChatMessageDeliveryStatus').first())
    .not.toBeVisible({ timeout: 1000 })
    .catch(() => {});
}

/**
 * Edits a message
 */
export async function editMessage(
  page: Page,
  originalText: string,
  newText: string,
  isThread = false
) {
  // Ensure session is stable before attempting edit
  await waitForSessionStability(page);

  await longPressMessage(page, originalText);
  await page.getByText('Edit message').click();

  // Wait for edit mode to be fully initialized
  await page.waitForTimeout(500);

  // Wait for the input to be populated with the original text
  const inputSelector = isThread
    ? page.getByTestId('MessageInput').nth(1)
    : page.getByTestId('MessageInput');

  // Wait for the input to contain the original text before editing
  // The input may have trailing whitespace, so we check if it contains the text
  await expect(async () => {
    const value = await inputSelector.inputValue();
    return value.trim() === originalText;
  }).toPass({ timeout: 5000, intervals: [100, 200, 500] });

  // Clear and fill with new text
  await inputSelector.fill(newText);

  // Click the send button
  const sendButton = isThread
    ? page.getByTestId('MessageInputSendButton').nth(1)
    : page.getByTestId('MessageInputSendButton');

  await sendButton.click();

  // Wait for the edited message to appear
  await expect(page.getByText(newText, { exact: true })).toBeVisible({
    timeout: 15000, // Increased timeout for CI environment
  });
}

/**
 * Sends a message whose body is a line of prose followed by a fenced code
 * block, opens it for editing, and re-sends it unchanged. Both the edit input
 * and the re-sent post must still carry the code block.
 */
export async function editMessageWithCodeBlock(
  page: Page,
  { lead, code }: { lead: string; code: string }
) {
  const fencedCode = ['```', code, '```'].join('\n');

  await waitForSessionStability(page);
  await page.getByTestId('MessageInput').click();
  await page.fill(
    '[data-testid="MessageInput"]',
    [lead, fencedCode].join('\n')
  );
  await page.getByTestId('MessageInputSendButton').click();

  const renderedCode = page.getByTestId('Post').getByText(code).first();
  await expect(renderedCode).toBeVisible({ timeout: 10000 });

  await longPressMessage(page, lead);
  await page.getByText('Edit message').click();

  await expect
    .poll(() => page.getByTestId('MessageInput').inputValue(), {
      timeout: 10000,
    })
    .toContain(fencedCode);

  // Re-send untouched: the code block should come back out the way it went in.
  await page.getByTestId('MessageInputSendButton').click();
  await expect(renderedCode).toBeVisible({ timeout: 15000 });
}

/**
 * Verifies the open chat's message preview in the chat list. A workspace puts
 * the list away, so it is opened for the check and closed again.
 */
export async function verifyMessagePreview(
  page: Page,
  messageText: string,
  isDM = false,
  channelTitle: string
) {
  if (isDM) {
    await expect(
      page.getByTestId(`ChannelListItem-${channelTitle}`).getByText(messageText)
    ).toBeVisible({ timeout: 15000 });
    return;
  }
  await page.getByLabel('Show workspaces').click();
  await expect(
    page.getByTestId('HomeSidebarChatScroller').getByText(messageText)
  ).toBeVisible({ timeout: 15000 });
  await page.getByLabel('Hide workspaces').click();
  await expect(page.getByTestId('HomeSidebarHeader')).toBeHidden();
}

/**
 * Verifies unread count badge on chat list item
 */
export async function verifyChatUnreadCount(
  page: Page,
  chatName: string,
  expectedCount: number,
  isPinned = false,
  isGroup = false
) {
  // Navigate to Home screen first
  await page.getByTestId('HomeNavIcon').click();

  // Wait for navigation to complete
  await page.waitForTimeout(500);

  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible({
    timeout: 5000,
  });

  await page.waitForTimeout(1000);
  const itemType = isGroup ? 'GroupListItem' : 'ChatListItem';
  const chatItem = page.getByTestId(
    `${itemType}-${chatName}-${isPinned ? 'pinned' : 'unpinned'}`
  );

  if (expectedCount === 0) {
    // When count is 0, the UnreadCount Stack component itself should have opacity controlled
    // Check that either the count shows "0" or the whole unread badge is not visible
    const unreadCount = chatItem.getByTestId('UnreadCount');

    // Try to check if the count text is "0"
    try {
      const countNumber = unreadCount.locator(
        '[data-testid="UnreadCountNumber"]'
      );
      await expect(countNumber).toContainText('0', { timeout: 2000 });
    } catch {
      // If we can't find the count number, check if the whole unread count is not visible
      await expect(unreadCount).not.toBeVisible({ timeout: 2000 });
    }
  } else {
    // Should show the expected count - look for text with the number
    const unreadCount = chatItem.getByTestId('UnreadCount');
    await expect(
      unreadCount.getByText(expectedCount.toString(), { exact: true })
    ).toBeVisible({ timeout: 10000 });
  }
}

/**
 * Creates a direct message with a specified contact
 */
export async function createDirectMessage(page: Page, contactId: string) {
  // Ensure session is stable before creating DM
  await waitForSessionStability(page);

  await page.getByTestId('CreateChatSheetTrigger').click();
  await expect(page.getByText('Create a private chat with one')).toBeVisible();
  await page.getByText('New Message', { exact: true }).click();

  await expect(page.getByText('Select a contact to chat with')).toBeVisible();
  await page.getByPlaceholder('Filter by nickname or id').click();
  await page.getByPlaceholder('Filter by nickname or id').fill(contactId);
  await page.waitForTimeout(2000);
  await page.getByTestId('ContactRow').first().click();

  // Wait for DM to open
  await expect(page.getByText(contactId).first()).toBeVisible();
  if (await isMobileViewport(page)) {
    console.log('header back button');
    await expect(page.getByTestId('HeaderBackButton')).toBeVisible();
  }
}

/**
 * Confirms the "Leave <channel>?" dialog that leaving a chat or channel opens
 */
export async function confirmLeaveChannel(page: Page) {
  const dialog = page.getByRole('dialog', { name: /^Leave .+\?$/ });
  await expect(
    dialog.getByText('You will no longer receive updates from this channel.')
  ).toBeVisible({ timeout: 5000 });
  await dialog.getByText('Leave', { exact: true }).click();
  await expect(dialog).not.toBeVisible({ timeout: 5000 });
}

/**
 * Leaves a direct message
 */
export async function leaveDM(page: Page, contactId: string) {
  // Ensure session is stable before leaving DM
  await waitForSessionStability(page);

  await page.getByTestId('HomeNavIcon').click();
  await page.getByTestId(`ChannelListItem-${contactId}`).first().click();
  await page.waitForTimeout(500);
  await page.getByTestId('ChannelOptionsSheetTrigger').first().click();
  await page.waitForTimeout(500);
  await page.getByTestId('ActionSheetAction-Leave chat').click();
  await confirmLeaveChannel(page);

  // Then wait for channel to be removed from list with longer timeout for cross-ship sync
  await expect(
    page.getByTestId(`ChannelListItem-${contactId}`)
  ).not.toBeVisible({ timeout: 20000 });
}

/**
 * Check if we're on a mobile viewport
 */
export async function isMobileViewport(page: Page) {
  const viewport = page.viewportSize();
  return viewport && viewport.width < 768;
}

/**
 * Retry an interaction with exponential backoff
 * Useful for handling DOM detachment and other transient failures
 */
export async function retryInteraction<T>(
  action: () => Promise<T>,
  options: {
    maxAttempts?: number;
    delayMs?: number;
    description?: string;
  } = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    delayMs = 1000,
    description = 'interaction',
  } = options;
  let lastError: Error = new Error('No attempts made');

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await action();
    } catch (error) {
      lastError = error as Error;
      if (attempt < maxAttempts) {
        console.log(`${description} attempt ${attempt} failed, retrying...`);
        // Use void to properly handle the promise without await
        await new Promise<void>((resolve) =>
          setTimeout(resolve, delayMs * attempt)
        ); // Exponential backoff
      }
    }
  }

  throw new Error(
    `Failed ${description} after ${maxAttempts} attempts: ${lastError.message}`
  );
}

/**
 * Interact with a hidden post element (which doesn't have data-testid="Post")
 */
export async function interactWithHiddenPost(
  page: Page,
  action: 'Show post' | 'Delete post' | 'Report post'
) {
  const hiddenPostMessage = page
    .getByText('You have hidden or reported this post')
    .first();
  await expect(hiddenPostMessage).toBeVisible({ timeout: 10000 });
  await hiddenPostMessage.hover({ force: true });

  // Wait for message actions trigger to appear
  const actionsTrigger = page.getByTestId('MessageActionsTrigger');
  await expect(actionsTrigger).toBeVisible({ timeout: 5000 });
  await actionsTrigger.click();

  // Click the requested action
  await expect(page.getByText(action)).toBeVisible({ timeout: 5000 });
  if (action === 'Delete post') {
    acceptDeleteConfirmation(page, 'post');
  }
  await page.getByText(action).click();

  // Wait for action to complete
  await page.waitForTimeout(500);
}

/**
 * Wait for navigation to complete and verify we're not on an unexpected page
 */
export async function verifyNavigation(
  page: Page,
  expectedNotVisible?: string,
  options: {
    timeout?: number;
    fallbackAction?: () => Promise<void>;
  } = {}
) {
  const { timeout = 2000, fallbackAction } = options;

  // Wait for navigation to settle
  await page.waitForLoadState('networkidle', { timeout }).catch(() => {
    // Network might not go idle in time, that's okay
  });

  // Check if we ended up on an unexpected page
  if (expectedNotVisible) {
    const unexpectedVisible = await page
      .getByTestId(expectedNotVisible)
      .isVisible()
      .catch(() => false);
    if (unexpectedVisible && fallbackAction) {
      console.log(
        `WARNING: Unexpected navigation to ${expectedNotVisible}, attempting recovery`
      );
      await fallbackAction();
    }
    return !unexpectedVisible;
  }

  return true;
}

/**
 * Clean up own profile by resetting nickname, status, and bio to empty values
 */
export async function cleanupOwnProfile(page: Page) {
  // Navigate to profile
  await page.getByTestId('AvatarNavIcon').click();
  await expect(page.getByText('Contacts')).toBeVisible({ timeout: 5000 });

  // Check if "You" is visible, if not we might already be on profile
  const youButton = page.getByText('You', { exact: true });
  if (await youButton.isVisible({ timeout: 2000 }).catch(() => false)) {
    await youButton.click();
  }

  // Wait for Profile to be visible
  await expect(page.getByTestId('UserProfileScreen')).toBeVisible({
    timeout: 5000,
  });

  // Click Edit button
  const editButton = page.getByTestId('ContactEditButton');
  if (await editButton.isVisible({ timeout: 2000 }).catch(() => false)) {
    await editButton.click();
    await expect(page.getByText('Edit Profile')).toBeVisible({
      timeout: 5000,
    });

    // Clear all profile fields
    // Clear nickname
    const nicknameInput = page.getByTestId('ProfileNicknameInput');
    if (await nicknameInput.isVisible({ timeout: 1000 }).catch(() => false)) {
      await nicknameInput.click();
      await nicknameInput.clear();
      await nicknameInput.fill('');
    }

    // Clear status
    const statusInput = page.getByTestId('ProfileStatusInput');
    if (await statusInput.isVisible({ timeout: 1000 }).catch(() => false)) {
      await statusInput.click();
      await statusInput.clear();
      await statusInput.fill('');
    }

    // Clear bio
    const bioInput = page.getByTestId('ProfileBioInput');
    if (await bioInput.isVisible({ timeout: 1000 }).catch(() => false)) {
      await bioInput.click();
      await bioInput.clear();
      await bioInput.fill('');
    }

    // Save stays unavailable when the profile was already empty.
    const saveButton = page.getByText('Save');
    if (await saveButton.isEnabled()) {
      await saveButton.click();
    }
    await page.waitForTimeout(1000);
  }
  // Navigate back to home
  await page.getByTestId('HomeNavIcon').click();
  await page.waitForTimeout(500);
}

/**
 * Clean up custom nicknames set for contacts and remove all contacts
 * This dynamically finds all contacts and clears nicknames/removes them
 */
export async function cleanupContactNicknames(page: Page) {
  // Get all contacts dynamically (returns ship IDs for reliable removal)
  const contacts = await getAllContacts(page);

  for (const contactId of contacts) {
    // First clear any custom nickname using ship ID
    await clearContactNickname(page, contactId);

    // Then remove the contact using ship ID
    await removeContact(page, contactId);
  }
}

/**
 * Get all contacts from the contacts list
 * Returns an array of ship IDs (e.g., "~zod", "~ten") for reliable removal
 */
export async function getAllContacts(page: Page): Promise<string[]> {
  const contacts: string[] = [];

  // Navigate to Contacts
  await page.getByTestId('AvatarNavIcon').click();
  await expect(page.getByText('Contacts')).toBeVisible({ timeout: 5000 });

  // Wait for contacts to load
  await page.waitForTimeout(1000);

  // Try to get ship IDs from aria-labels (more reliable than text content)
  const contactElements = await page
    .locator('[aria-label^="ContactListItem-"]')
    .all();

  for (const element of contactElements) {
    const ariaLabel = await element.getAttribute('aria-label');
    if (ariaLabel) {
      // Extract ship ID from aria-label (e.g., "ContactListItem-~zod" -> "~zod")
      const shipId = ariaLabel.replace('ContactListItem-', '');
      if (shipId && shipId.startsWith('~')) {
        // Skip own ship
        if (shipId !== ownShipForPage(page)) {
          contacts.push(shipId);
        }
      }
    }
  }

  // Navigate back to home to leave in clean state
  await page.getByTestId('HomeNavIcon').click();

  return contacts;
}

/**
 * Remove a specific contact from the contacts list
 * @param page - The page object
 * @param shipId - The ship ID (e.g., "~zod") of the contact to remove
 */
export async function removeContact(page: Page, shipId: string) {
  // Validate ship ID format
  if (!shipId.startsWith('~')) {
    console.log(
      `[CLEANUP] Invalid ship ID format: ${shipId} (must start with ~)`
    );
    return;
  }

  // Navigate to Contacts
  await page.getByTestId('AvatarNavIcon').click();
  await expect(page.getByText('Contacts')).toBeVisible({ timeout: 5000 });

  // Use aria-label selector for ship IDs (more reliable when nicknames change)
  const contactElement = page.locator(
    `[aria-label="ContactListItem-${shipId}"]`
  );

  if (await contactElement.isVisible({ timeout: 2000 }).catch(() => false)) {
    // Check if this is the "You" contact (skip removal)
    if (
      await contactElement
        .getByText('You', { exact: true })
        .isVisible({ timeout: 2000 })
        .catch(() => false)
    ) {
      return;
    }

    await contactElement.click();

    // Wait for Profile to load
    await expect(page.getByTestId('UserProfileScreen')).toBeVisible({
      timeout: 5000,
    });

    // Remove contact is in the profile's ⋯ menu
    await page.getByTestId('ProfileMoreButton').click();
    const removeButton = page.getByText('Remove contact', { exact: true });
    if (!(await removeButton.isVisible({ timeout: 2000 }).catch(() => false))) {
      await page.keyboard.press('Escape');
    } else {
      await removeButton.click();
      await page.waitForTimeout(1000);

      // Handle any confirmation dialog if present
      const confirmButton = page.getByText('Remove', { exact: true });
      if (await confirmButton.isVisible({ timeout: 1000 }).catch(() => false)) {
        await confirmButton.click();
      }
    }

    // Navigate back to home
    await page.getByTestId('HomeNavIcon').click();
    await page.waitForTimeout(500);
  }
}

/**
 * Remove all contacts from both ships
 * This is a comprehensive cleanup that removes all contacts
 */
export async function removeAllContacts(page: Page) {
  const contacts = await getAllContacts(page);

  for (const contact of contacts) {
    // Skip self references
    if (contact.includes('You')) {
      continue;
    }
    // Skip own ship
    const ownShip = ownShipForPage(page);
    if (
      ownShip &&
      (contact === ownShip || contact.includes(ownShip.substring(1)))
    ) {
      continue;
    }
    await removeContact(page, contact);
  }
}

/**
 * Clear custom nickname for a specific contact
 * @param page - The page object
 * @param contactNameOrId - The name, nickname, or ship ID (e.g., "~zod") of the contact
 */
export async function clearContactNickname(
  page: Page,
  contactNameOrId: string
) {
  // Navigate to Contacts
  await page.getByTestId('AvatarNavIcon').click();
  await expect(page.getByText('Contacts')).toBeVisible({ timeout: 5000 });

  // Determine if we have a ship ID or contact name
  const isShipId = contactNameOrId.startsWith('~');
  let contactElement;

  if (isShipId) {
    // Use aria-label selector for ship IDs (more reliable when nicknames change)
    contactElement = page.locator(
      `[aria-label="ContactListItem-${contactNameOrId}"]`
    );
  } else {
    // Fall back to text-based search for contact names
    contactElement = page.getByText(contactNameOrId).first();
  }

  if (await contactElement.isVisible({ timeout: 2000 }).catch(() => false)) {
    await contactElement.click();

    // Wait for Profile to load
    await expect(page.getByTestId('UserProfileScreen')).toBeVisible({
      timeout: 5000,
    });

    // Someone else's nickname is edited from the profile's ⋯ menu
    await page.getByTestId('ProfileMoreButton').click();
    await page.getByText('Edit profile', { exact: true }).click();
    await expect(page.getByText('Edit Profile')).toBeVisible({
      timeout: 5000,
    });

    // Clear the nickname field
    await page.getByTestId('ProfileNicknameInput').click();
    await page.getByTestId('ProfileNicknameInput').fill('');

    // Save stays unavailable when there was no nickname to clear.
    const saveButton = page.getByText('Save');
    if (await saveButton.isEnabled()) {
      await saveButton.click();
    }
    await page.waitForTimeout(1000);

    // Navigate back home
    await page.getByTestId('HomeNavIcon').click();
  }
}
