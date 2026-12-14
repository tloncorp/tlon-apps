import { expect } from '@playwright/test';

import * as helpers from './helpers';
import shipManifest from './shipManifest.json';
import { test } from './test-fixtures';

test('opens on the latest message while the ship fills in older history', async ({
  browser,
  zodPage,
}) => {
  await helpers.createGroup(zodPage);
  await helpers.sendMessage(zodPage, 'Earlier message');
  await helpers.sendMessage(zodPage, 'Newest message');

  // A fresh client starts with just the last post from the workspace list.
  const ship = shipManifest['~zod'];
  const reader = await browser.newPage({
    storageState: ship.authFile,
    serviceWorkers: 'block',
  });
  let releaseHistory!: () => void;
  const history = new Promise<void>((resolve) => {
    releaseHistory = resolve;
  });
  try {
    await reader.goto(`${ship.webUrl}/apps/groups/`);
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
    await expect(posts).toHaveCount(1);
    const input = reader.getByTestId('MessageInput');
    await expect(input).toBeFocused();
    await reader.keyboard.type('In progress');
    releaseHistory();
    await expect(posts.filter({ hasText: 'Earlier message' })).toBeVisible();
    await expect(newest).toBeInViewport();
    await expect(input).toHaveValue('In progress');
    await expect(input).toBeFocused();
  } finally {
    releaseHistory();
    await reader.close();
  }
});
