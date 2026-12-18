import { expect } from '@playwright/test';

import shipManifest from './shipManifest.json';
import { markContextAsE2E, test } from './test-fixtures';

// Skip this test unless explicitly running production tests
test.skip(
  process.env.USE_PRODUCTION_BUILD !== 'true',
  'Production test - run with USE_PRODUCTION_BUILD=true'
);

// Set explicit timeout for production build testing
test.setTimeout(30000);

test.describe('startup recovery', () => {
  // Intercept the first request before the authenticated page reaches Home.
  // A service worker could otherwise serve the chunk from its precache.
  const ship = shipManifest['~zod'];
  test.use({ storageState: ship.authFile, serviceWorkers: 'block' });

  for (const chunk of ['bootstrap', 'app']) {
    test(`retries a failed ${chunk} import on user request`, async ({
      page,
    }) => {
      await markContextAsE2E(page.context());
      const errors: Error[] = [];
      page.on('pageerror', (error) => errors.push(error));
      await page.route(
        `**/assets/${chunk}-*.js`,
        (route) => route.fulfill({ status: 503 }),
        { times: 1 }
      );
      await page.goto(`${ship.webUrl}/apps/groups/`);
      await expect(page.getByRole('alert')).toContainText('Tlon');
      await page.getByRole('button', { name: 'Try again' }).click();
      await expect(page.getByText('Home')).toBeVisible({ timeout: 15000 });
      expect(errors).toEqual([]);
    });
  }
});

/**
 * Minimal smoke test to verify production builds work correctly.
 * This test will catch runtime errors like the Expo 52 issue
 * where "Cannot assign to read only property" errors occur in production.
 *
 * This test is automatically skipped during normal test runs and only executes
 * when USE_PRODUCTION_BUILD=true is set (via pnpm e2e:prod:smoke).
 */
test('production build loads without runtime errors', async ({
  zodPage: page,
}) => {
  // The error detector in test-fixtures will automatically catch any runtime errors
  // when USE_PRODUCTION_BUILD=true

  await expect(page.getByText('Home')).toBeVisible({ timeout: 15000 });

  // Vite also inserts links at runtime. Only a link in the initial HTML
  // starts downloading the store and screens before the entry script executes.
  const entry = await page.request.get(
    new URL('/apps/groups/', page.url()).href
  );
  const html = await entry.text();
  expect(html).toMatch(
    /<link rel="modulepreload"[^>]+\/assets\/bootstrap-[^"]+\.js"/
  );
  expect(html).toMatch(
    /<link rel="modulepreload"[^>]+\/assets\/app-[^"]+\.js"/
  );
  // A static import could remove the chunk and still pass the startup check.
  const manifest = await page.request.get(
    new URL('/apps/groups/sw-1.js', page.url()).href
  );
  expect(manifest.ok()).toBe(true);
  const assets = await manifest.text();
  expect(assets).toMatch(/assets\/BucketsLiveChannel-[\w-]+\.js/);
  expect(assets).toMatch(/assets\/HighlightedCode-[\w-]+\.js/);
  expect(
    await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .some(({ name }) =>
          /\/(BucketsLiveChannel|HighlightedCode)-/.test(name)
        )
    )
  ).toBe(false);

  // A broken worker bundle can still reach Home via the main-thread retry.
  // Chromium should load SQLite in a dedicated worker.
  const databaseWorker = page
    .workers()
    .find((worker) => worker.url().includes('webDb.worker'));
  expect(databaseWorker).toBeDefined();
  expect(
    await databaseWorker!.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .some(({ name }) => /sqlite3-.*\.wasm$/.test(name))
    )
  ).toBe(true);

  // Navigate to trigger different module loading
  await page.getByTestId('MessagesNavIcon').click();
  await expect(
    page.getByTestId('ScreenHeaderTitle').getByText('Messages')
  ).toBeVisible();

  // If we get here without the error detector throwing, the production build works
  console.log(
    '✅ Production build smoke test passed - no runtime errors detected'
  );
});

test('loads the phone picker on demand from the profile', async ({
  zodPage: page,
}) => {
  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();
  const pickerLoaded = () =>
    page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .some(({ name }) => name.includes('/PhoneNumberInput-'))
    );
  expect(await pickerLoaded()).toBe(false);
  await page.getByTestId('AvatarNavIcon').click();
  await page.getByText('You', { exact: true }).click();
  await page.getByTestId('ContactEditButton').click();
  await page.getByTestId('ProfileAttestation-phone').click();
  await expect(page.locator('input[type="tel"]')).toBeVisible();
  expect(await pickerLoaded()).toBe(true);
});
