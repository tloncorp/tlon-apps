import { Page, expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

/**
 * Turns the flag on for a page already loaded as the ship. The app clears
 * storage the first time it sees an account, so this can't be set beforehand.
 */
async function enableProjectWorkspaces(page: Page) {
  await page.evaluate(() =>
    localStorage.setItem(
      'featureFlags',
      JSON.stringify({ projectWorkspaces: true })
    )
  );
  await page.reload();
  await page.waitForSelector('text=Home', { state: 'visible' });
}

/**
 * Makes the open workspace a project by poking the layout into its blob.
 *
 * The New project row needs a hosted Tlonbot to invite, which the test ships
 * don't have, so it isn't offered here. `projectWorkspaceActions.test.ts`
 * covers what it does.
 */
async function makeProject(page: Page) {
  const groupId = helpers.groupIdFromUrl(page);
  const match = decodeURIComponent(page.url()).match(
    /chat\/~[a-z-]+\/[^/?&#]+/i
  );
  if (!match) {
    throw new Error(`No chat channel in URL: ${page.url()}`);
  }

  const status = await page.evaluate(
    async ([flag, mainChat]) => {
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
            ship: (window as unknown as { ship: string }).ship,
            app: 'groups',
            mark: 'group-action-5',
            json: {
              group: {
                flag,
                'a-group': {
                  blob: JSON.stringify({
                    version: 2,
                    layout: 'project',
                    mainChat,
                  }),
                },
              },
            },
          },
        ]),
      });
      return response.status;
    },
    [groupId, match[0]] as const
  );
  expect(status, 'group blob poke was not accepted by eyre').toBe(204);
}

const headerTitle = (page: Page, title: string) =>
  page.getByTestId('ChannelHeaderTitle').getByText(title).last();

async function openPanel(page: Page) {
  // Covered screens stay in the DOM, so the last button is the top screen's.
  await page.getByTestId('ProjectPanelButton').last().click();
  await expect(page.getByTestId('ProjectPanelClose')).toBeVisible();
}

test('a project opens on its main chat, with its channels in a panel and pins', async ({
  zodPage: page,
}) => {
  test.setTimeout(120_000);
  await enableProjectWorkspaces(page);
  // Narrow before navigating: crossing the breakpoint swaps the desktop
  // navigator for the root stack, which starts over at the chat list.
  await page.setViewportSize({ width: 390, height: 844 });

  await helpers.createGroup(page);
  await makeProject(page);
  await expect(page.getByTestId('ProjectPanelButton')).toBeVisible({
    timeout: 10000,
  });

  await expect(page.getByTestId('ProjectEmptyChat')).toBeVisible();

  // A channel made from the panel opens over the main chat.
  await openPanel(page);
  await expect(page.getByTestId('ProjectPanelChannel-Main chat')).toBeVisible();
  await page.getByTestId('ProjectPanelAdd-Chats').click();
  await helpers.fillFormField(page, 'ChannelTitleInput', 'Flooring');
  await page.getByText('Create channel').click();
  await expect(headerTitle(page, 'Flooring')).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('ProjectCaption').last()).toHaveText(
    'Untitled workspace'
  );
  await helpers.navigateBack(page);
  await expect(headerTitle(page, 'Untitled workspace')).toBeVisible();
  await expect(page.getByText('Flooring', { exact: true })).not.toBeVisible();

  // So does one picked from the panel.
  await openPanel(page);
  await page.getByTestId('ProjectPanelChannel-Flooring').click();
  await expect(headerTitle(page, 'Flooring')).toBeVisible();
  await helpers.navigateBack(page);
  await expect(headerTitle(page, 'Untitled workspace')).toBeVisible();

  // A panel row's menu, which is a hold on a phone, pins it under the main
  // chat's header.
  await openPanel(page);
  await page
    .getByTestId('ProjectPanelChannel-Flooring')
    .click({ button: 'right' });
  await page.getByTestId('HoldMenuItem-Pin to main chat').click();
  await expect(page.getByTestId('HoldMenuDim')).not.toBeVisible();
  await page.getByTestId('ProjectPanelClose').click();
  await expect(page.getByTestId('ProjectPanelClose')).not.toBeVisible();
  await page.getByTestId('ProjectPin-Flooring').last().click();
  await expect(headerTitle(page, 'Flooring')).toBeVisible();

  // Back goes to the main chat and then home, never a channel list.
  await helpers.navigateBack(page);
  await expect(headerTitle(page, 'Untitled workspace')).toBeVisible();
  await helpers.navigateBack(page);
  await expect(page.getByTestId('CreateChatSheetTrigger')).toBeVisible();

  // Opening the workspace lands on the main chat, pins and all.
  await page.getByText('Untitled workspace').first().click();
  await expect(headerTitle(page, 'Untitled workspace')).toBeVisible();
  await expect(page.getByTestId('ProjectPin-Flooring').last()).toBeVisible();
  await expect(
    page.getByTestId('GroupChannelsHeaderTrigger')
  ).not.toBeVisible();

  // Cleanup starts from home.
  await helpers.navigateBack(page);
  await expect(page.getByTestId('CreateChatSheetTrigger')).toBeVisible();
});
