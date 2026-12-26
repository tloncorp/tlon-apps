import { expect } from '@playwright/test';

import * as helpers from './helpers';
import shipManifest from './shipManifest.json';
import { test } from './test-fixtures';

// Tests that scroll position is preserved when navigating away from and back to a channel.

test.describe('Scroll position preservation', () => {
  test.use({ viewport: { width: 1280, height: 500 } });

  test('should maintain scroll position when viewing profile and returning', async ({
    zodPage,
  }) => {
    const page = zodPage;

    await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();
    await helpers.createGroup(page);

    // Send enough messages to create scrollable content
    for (let i = 0; i < 25; i++) {
      await helpers.sendMessage(
        page,
        `ProfileScrollMsg-${i.toString().padStart(2, '0')}`
      );
    }

    await expect(
      page.getByText('ProfileScrollMsg-24', { exact: true })
    ).toBeVisible();

    // Scroll up to show older messages
    const messageElement = page.getByText('ProfileScrollMsg-24', {
      exact: true,
    });
    await messageElement.hover();
    for (let i = 0; i < 30; i++) {
      await page.mouse.wheel(0, -500);
      await page.waitForTimeout(50);
    }
    await page.waitForTimeout(500);

    // Verify we scrolled to older messages
    await expect(
      page.getByText('ProfileScrollMsg-00', { exact: true })
    ).toBeInViewport();
    await expect(
      page.getByText('ProfileScrollMsg-05', { exact: true })
    ).toBeInViewport();

    // Click on an author to open their profile
    const firstVisiblePost = page
      .getByTestId('Post')
      .filter({ hasText: 'ProfileScrollMsg-00' });
    await firstVisiblePost.locator('text=~zod').first().click();
    await page.waitForTimeout(2000);

    // Navigate back
    await helpers.navigateBack(page);
    await helpers.channelIsLoaded(page);
    await page.waitForTimeout(500);

    // Scroll position should be preserved
    await expect(
      page.getByText('ProfileScrollMsg-05', { exact: true }),
      'Scroll position should be preserved after viewing profile'
    ).toBeInViewport();

    await expect(
      page.getByText('ProfileScrollMsg-24', { exact: true }),
      'Should not have scrolled to bottom'
    ).not.toBeInViewport();
  });

  test('should maintain scroll position when opening thread and returning', async ({
    zodPage,
  }) => {
    const page = zodPage;

    await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();
    await helpers.createGroup(page);

    // Send messages and create a thread on an early one
    for (let i = 0; i < 15; i++) {
      await helpers.sendMessage(
        page,
        `ThreadScrollMsg-${i.toString().padStart(2, '0')}`
      );
    }

    await helpers.startThread(page, 'ThreadScrollMsg-02');
    await helpers.sendThreadReply(page, 'Reply to early message');
    await helpers.navigateBack(page);

    // Send more messages to push the threaded message up
    for (let i = 15; i < 25; i++) {
      await helpers.sendMessage(
        page,
        `ThreadScrollMsg-${i.toString().padStart(2, '0')}`
      );
    }

    await expect(
      page.getByText('ThreadScrollMsg-24', { exact: true })
    ).toBeVisible();

    // Scroll up to show the message with thread
    const messageElement = page.getByText('ThreadScrollMsg-24', {
      exact: true,
    });
    await messageElement.hover();
    for (let i = 0; i < 30; i++) {
      await page.mouse.wheel(0, -500);
      await page.waitForTimeout(50);
    }
    await page.waitForTimeout(500);

    // Verify we scrolled to older messages
    await expect(
      page.getByText('ThreadScrollMsg-02', { exact: true })
    ).toBeInViewport();
    await expect(
      page.getByText('ThreadScrollMsg-05', { exact: true })
    ).toBeInViewport();

    // Open the thread
    await page.getByText('1 reply').click();
    await expect(page.getByText('Reply to early message')).toBeVisible({
      timeout: 10000,
    });

    // Navigate back
    await helpers.navigateBack(page);
    await helpers.channelIsLoaded(page);
    await page.waitForTimeout(5000);

    const newestMessage = page.getByText('ThreadScrollMsg-24', { exact: true });

    // Scroll position should be preserved
    await expect(
      newestMessage,
      'Should not have scrolled to bottom'
    ).not.toBeInViewport({ timeout: 3000 });

    await expect(
      page.getByText('ThreadScrollMsg-05', { exact: true }),
      'Scroll position should be preserved after viewing thread'
    ).toBeInViewport({ timeout: 3000 });

    // Verify scroll remains stable
    await page.waitForTimeout(1000);
    await expect(
      newestMessage,
      'Scroll should remain stable'
    ).not.toBeInViewport({ timeout: 1000 });
  });
});

// A member's local cache can hold only a channel's newest post. The list then
// opens with a short first page, sitting inside both its top and bottom load
// thresholds, and has to keep loading history from the top.
test('a member opening a channel in a fresh session can scroll back to its first message', async ({
  zodSetup,
  tenSetup,
}) => {
  test.setTimeout(180_000);
  const zodPage = zodSetup.page;
  const tenPage = tenSetup.page;
  await tenPage.setViewportSize({ width: 1280, height: 800 });

  await helpers.createGroup(zodPage);
  await helpers.inviteMembersToGroup(zodPage, ['ten']);
  await helpers.acceptGroupInvite(tenPage, '~ten, ~zod');
  await helpers.navigateToGroupByTestId(zodPage);

  const input = zodPage.getByTestId('MessageInput');
  for (let i = 0; i < 45; i++) {
    await input.fill(`HistoryBackfill-${i.toString().padStart(2, '0')}`);
    await input.press('Enter');
    await expect(input).toHaveValue('');
  }
  await expect(
    tenPage.getByText('HistoryBackfill-44', { exact: true })
  ).toBeVisible({ timeout: 20000 });

  // A fresh browser session starts from an empty local cache.
  const url = tenPage.url();
  const freshContext = await tenSetup.context.browser()!.newContext({
    storageState: shipManifest['~ten'].authFile,
    viewport: { width: 1280, height: 800 },
  });
  try {
    await freshContext.addInitScript(() => {
      (globalThis as any).TLON_IS_E2E = true;
    });
    const freshPage = await freshContext.newPage();
    await freshPage.goto(url);
    const newest = freshPage.getByText('HistoryBackfill-44', { exact: true });
    await expect(newest).toBeVisible({ timeout: 20000 });
    await newest.hover();
    const oldest = freshPage.getByText('HistoryBackfill-00', { exact: true });
    await expect(async () => {
      await freshPage.mouse.wheel(0, -2000);
      await expect(oldest).toBeInViewport({ timeout: 1000 });
    }).toPass({ timeout: 20000 });
  } finally {
    await freshContext.close();
  }
});
