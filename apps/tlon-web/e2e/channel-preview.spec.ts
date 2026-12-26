import { type Browser, expect, type Locator } from '@playwright/test';

import * as helpers from './helpers';
import shipManifest from './shipManifest.json';
import { withErrorDetection } from './runtime-error-detector';
import { markContextAsE2E, test } from './test-fixtures';

test('opens on the latest message while the ship fills in older history', async ({
  browser,
  zodPage,
}) => {
  await helpers.createGroup(zodPage);
  await helpers.sendMessage(zodPage, 'Earlier message');
  await helpers.sendMessage(zodPage, 'Newest message');
  await checkPreview(browser, async (posts) => {
    await expect(posts).toHaveCount(1);
  });
});

test('fills a tall viewport when the preview ends without resizing', async ({
  browser,
  zodPage,
}) => {
  await helpers.createGroup(zodPage);
  await helpers.sendMessage(zodPage, 'Earlier message');
  // More than one page of short posts, all within one tall viewport. The
  // history boundary must fire when the preview ends without a resize.
  const composer = zodPage.getByTestId('MessageInput');
  for (let i = 0; i < 62; i++) {
    await composer.fill(`Preview history ${i}`);
    await composer.press('Enter');
    await expect(composer).toHaveValue('');
  }
  await helpers.sendMessage(zodPage, 'Newest message');

  await expect(zodPage.getByTestId('ChatMessageDeliveryStatus')).toHaveCount(
    0,
    {
      timeout: 30000,
    }
  );
  await checkPreview(
    browser,
    async (posts) => {
      await expect(posts.filter({ hasText: 'Earlier message' })).toHaveCount(0);
    },
    { width: 1280, height: 3200 }
  );
});

async function checkPreview(
  browser: Browser,
  checkInitialPosts: (posts: Locator) => Promise<void>,
  viewport?: { width: number; height: number }
) {
  const ship = shipManifest['~zod'];
  const reader = await browser.newPage({
    storageState: ship.authFile,
    serviceWorkers: 'block',
    viewport,
  });
  let releaseHistory!: () => void;
  const history = new Promise<void>((resolve) => {
    releaseHistory = resolve;
  });
  try {
    await markContextAsE2E(reader.context());
    await withErrorDetection(reader, async () => {
      await reader.goto(`${ship.webUrl}/apps/groups/`);
      await expect(reader.getByTestId('HomeSidebarHeader')).toBeVisible({
        timeout: 15000,
      });
      const workspace = reader.getByTestId(
        'GroupListItem-Untitled workspace-unpinned'
      );
      await expect(workspace).toContainText('Newest message');
      const range = '**/posts/range/**';
      await reader.route(range, async (route) => {
        await history;
        await route.continue();
      });
      const request = reader.waitForRequest(range);
      await workspace.click();
      await request;
      const posts = reader.getByTestId('Post');
      const newest = posts.filter({ hasText: 'Newest message' });
      // Check before the three-second fallback for an unreachable host.
      await expect(newest).toBeInViewport({ timeout: 1500 });
      await checkInitialPosts(posts);
      const input = reader.getByTestId('MessageInput');
      await expect(input).toBeFocused();
      await reader.keyboard.type('In progress');
      releaseHistory();
      await expect(posts.filter({ hasText: 'Earlier message' })).toBeVisible();
      await expect(newest).toBeInViewport();
      await expect(input).toHaveValue('In progress');
      await expect(input).toBeFocused();

      await reader.getByTestId('HomeNavIcon').click();
      await expect(workspace).toBeVisible();
      await expect(newest).toHaveCount(0);
      // A locator assertion after the click misses a one-frame loader.
      const sawLoader = await reader.evaluateHandle(() => {
        let seen = false;
        const observer = new MutationObserver(() => {
          seen ||= !!document.querySelector(
            '[data-testid="ConversationLoading"]'
          );
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => {
          observer.disconnect();
          return seen;
        };
      });
      await workspace.click();
      await expect(newest).toBeInViewport();
      expect(await sawLoader.evaluate((stop) => stop())).toBe(false);
    });
  } finally {
    releaseHistory();
    await reader.unrouteAll({ behavior: 'ignoreErrors' });
    await reader.close();
  }
}
