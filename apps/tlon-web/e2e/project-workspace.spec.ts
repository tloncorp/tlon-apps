import { Page, expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

const headerTitle = (page: Page, title: string) =>
  page.getByTestId('ChannelHeaderTitle').getByText(title).last();

async function openPanel(page: Page) {
  // Covered screens stay in the DOM, so the last button is the top screen's.
  await page.getByTestId('ProjectPanelButton').last().click();
  await expect(page.getByTestId('ProjectPanelInfo')).toBeVisible();
}

// The channels page is a screen of its own, so Back leaves it.
async function closePanel(page: Page) {
  await helpers.navigateBack(page);
  await expect(page.getByTestId('ProjectPanelInfo')).not.toBeVisible();
}

test('wide web lists workspace channels in the sidebar and preserves drafts across channel switches', async ({
  zodPage: page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });

  await helpers.createGroup(page);
  await helpers.openGroupSettings(page);
  await page.getByTestId('GroupChannels').getByText('Channels').click();
  await helpers.createChannel(page, 'Flooring');

  await page.getByTestId('ChannelListItem-General').click();
  await expect(headerTitle(page, 'Untitled workspace')).toBeVisible();
  await expect(page.getByTestId('ChannelListItem-Flooring')).toBeVisible();
  await expect(page.getByTestId('ProjectPins')).toHaveCount(0);

  const sidebarOrder = () =>
    page.evaluate(() => {
      const testIds = [
        'GroupChannelsActivity',
        'ChannelListItem-General',
        'ChannelListItem-Flooring',
      ];
      return testIds
        .map((id) => ({
          id,
          top:
            document
              .querySelector(`[data-testid="${id}"]`)
              ?.getBoundingClientRect().top ?? -1,
        }))
        .sort((a, b) => a.top - b.top)
        .map((entry) => entry.id);
    });

  // The workspace's main chat sits directly below Activity in the sidebar.
  await expect
    .poll(sidebarOrder)
    .toEqual([
      'GroupChannelsActivity',
      'ChannelListItem-General',
      'ChannelListItem-Flooring',
    ]);

  // Wide web keeps Set as main chat and omits mobile pin-bar and tab-bar options.
  await page.getByTestId('ChannelListItem-Flooring').click({ button: 'right' });
  await expect(
    page.getByText('Set as main chat', { exact: true })
  ).toBeVisible();
  await expect(page.getByText('Pin to main chat', { exact: true })).toHaveCount(
    0
  );
  await expect(
    page.getByText('Unpin from main chat', { exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByText('Move to front of main chat pins', { exact: true })
  ).toHaveCount(0);
  await expect(page.getByText('Add to tab bar', { exact: true })).toHaveCount(
    0
  );
  await expect(
    page.getByText('Remove from tab bar', { exact: true })
  ).toHaveCount(0);

  // Making Flooring the main chat moves it directly below Activity.
  await page.getByText('Set as main chat', { exact: true }).click();
  await expect
    .poll(sidebarOrder)
    .toEqual([
      'GroupChannelsActivity',
      'ChannelListItem-Flooring',
      'ChannelListItem-General',
    ]);

  // Restore General as the main chat before checking draft preservation.
  await page.getByTestId('ChannelListItem-General').click({ button: 'right' });
  await page.getByText('Set as main chat', { exact: true }).click();
  await expect
    .poll(sidebarOrder)
    .toEqual([
      'GroupChannelsActivity',
      'ChannelListItem-General',
      'ChannelListItem-Flooring',
    ]);

  const composer = page.getByRole('textbox', { name: 'Message', exact: true });
  const draft = '  **First** and **second**\n```';
  const filename = 'floor-plan.txt';
  const file = page.getByText(filename, { exact: true });
  const remove = page.getByRole('button', { name: 'Remove attachment' });
  await composer.fill(draft);
  const storageConfigured =
    !!process.env.E2E_S3_ENDPOINT &&
    !!process.env.E2E_S3_ACCESS_KEY_ID &&
    !!process.env.E2E_S3_SECRET_ACCESS_KEY &&
    !!process.env.E2E_S3_BUCKET_NAME;
  if (storageConfigured) {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Add attachment' }).click(),
    ]);
    await chooser.setFiles({
      name: filename,
      mimeType: 'text/plain',
      buffer: Buffer.from('Floor plan draft'),
    });
    await expect(file).toBeVisible();
  }

  await page.getByTestId('ChannelListItem-Flooring').click();
  await expect(headerTitle(page, 'Flooring')).toBeVisible();
  await expect(composer).toHaveValue('');
  await expect(file).not.toBeVisible();
  await expect(remove).toHaveCount(0);

  await page.getByTestId('ChannelListItem-General').click();
  await expect(headerTitle(page, 'Untitled workspace')).toBeVisible();
  await expect(composer).toHaveValue(draft);
  if (storageConfigured) {
    await expect(file).toBeVisible();
    await expect(remove).toHaveCount(1);
    await remove.click();
  }
  await composer.fill('');
});

test('a workspace opens on its main chat, with its channels on a page and pins', async ({
  zodPage: page,
}) => {
  test.setTimeout(120_000);
  // Narrow before navigating: crossing the breakpoint swaps the desktop
  // navigator for the root stack, which starts over at the chat list.
  await page.setViewportSize({ width: 390, height: 844 });

  await helpers.createGroup(page);
  await expect(page.getByTestId('ProjectPanelButton')).toBeVisible({
    timeout: 10000,
  });

  await expect(page.getByTestId('ProjectEmptyChat')).toBeVisible();

  // A channel made from the channels page opens over the main chat.
  await openPanel(page);
  await expect(page.getByTestId('ProjectPanelChannel-Main chat')).toBeVisible();
  await page.getByTestId('ProjectPanelAddChannel').click();
  await helpers.fillFormField(page, 'ChannelTitleInput', 'Flooring');
  await page.getByText('Create channel').click();
  await expect(headerTitle(page, 'Flooring')).toBeVisible({ timeout: 10000 });
  await helpers.navigateBack(page);
  await expect(headerTitle(page, 'Untitled workspace')).toBeVisible();
  // The main chat stays put, and the new channel shows in its pins because it
  // was just added.
  await expect(page.getByTestId('ProjectPin-Flooring').last()).toBeVisible();
  const pin = page.getByTestId('ProjectPin-Flooring').last();
  await expect
    .poll(() =>
      pin.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const row = element
          .closest('[data-testid="ProjectPins"]')
          ?.getBoundingClientRect();
        return (
          row != null &&
          bounds.top >= row.top - 1 &&
          bounds.bottom <= row.bottom + 1
        );
      })
    )
    .toBe(true);

  // Picking a channel on the channels page swaps the chat under it and
  // closes the page, as a sidebar does; picking Main chat swaps it back.
  await openPanel(page);
  await page.getByTestId('ProjectPanelChannel-Flooring').click();
  await expect(headerTitle(page, 'Flooring')).toBeVisible();
  await expect(page.getByTestId('ProjectPanelInfo')).not.toBeVisible();
  await openPanel(page);
  await page.getByTestId('ProjectPanelChannel-Main chat').click();
  await expect(headerTitle(page, 'Untitled workspace')).toBeVisible();
  await expect(page.getByTestId('ProjectPanelInfo')).not.toBeVisible();

  // A row's menu, which is a hold on a phone, pins it under the main chat's
  // header.
  await openPanel(page);
  await page
    .getByTestId('ProjectPanelChannel-Flooring')
    .click({ button: 'right' });
  await page.getByTestId('HoldMenuItem-Pin to main chat').click();
  await expect(page.getByTestId('HoldMenuDim')).not.toBeVisible();
  await closePanel(page);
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
