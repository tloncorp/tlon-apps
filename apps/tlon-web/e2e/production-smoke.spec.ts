import { expect } from '@playwright/test';

import { test } from './test-fixtures';

// Skip this test unless explicitly running production tests
test.skip(
  process.env.USE_PRODUCTION_BUILD !== 'true',
  'Production test - run with USE_PRODUCTION_BUILD=true'
);

// Set explicit timeout for production build testing
test.setTimeout(30000);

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
  // The app shell can answer a missing chunk with HTTP 200 and HTML.
  // Check the actual responses as well as the service worker manifest.
  for (const [pattern, contentType] of [
    [/assets\/bucketslivechannel-[a-z0-9]+\.js/, 'javascript'],
    [/assets\/bucketslivechannel-[a-z0-9]+\.css/, 'text/css'],
    [/assets\/bucketslivefile-[a-z0-9]+\.js/, 'javascript'],
    [/assets\/highlightedcode-[a-z0-9]+\.js/, 'javascript'],
  ] as const) {
    const path = assets.match(pattern)?.[0];
    if (!path) throw new Error('Missing deferred asset for ' + pattern);
    const response = await page.request.get(
      new URL('/apps/groups/' + path, page.url()).href
    );
    expect(response.ok(), path).toBe(true);
    expect(response.headers()['content-type'], path).toContain(contentType);
  }
  expect(
    await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .some(({ name }) =>
          /\/(bucketslivechannel|highlightedcode)-/.test(name)
        )
    )
  ).toBe(false);

  // A broken worker bundle can still reach Home via the main-thread retry.
  // Chromium should load SQLite in a dedicated worker.
  const databaseWorker = page
    .workers()
    .find((worker) => worker.url().includes('webdb.worker'));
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

test('installs the app shell and caches onboarding images only when viewed', async ({
  zodPage,
}) => {
  await zodPage.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The first page may have loaded before the worker took control.
  const page = await zodPage.context().newPage();
  await page.goto(new URL('/apps/groups/manifest.json', zodPage.url()).href);
  const cached = (file: string) =>
    page.evaluate(async (file) => {
      const url = new URL(file, location.href);
      return !!(await caches.match(url, { ignoreSearch: true }));
    }, file);

  expect(await cached('icon-192.png')).toBe(true);
  expect(await cached('garden-party-invite.png')).toBe(false);
  await page.evaluate(async () => {
    const image = new Image();
    image.src = './garden-party-invite.png';
    await image.decode();
  });
  await expect.poll(() => cached('garden-party-invite.png')).toBe(true);
  expect(await cached('garden-party-invite-dark.png')).toBe(false);
});

test('loads the phone picker on demand from the profile', async ({
  zodPage: page,
}) => {
  await expect(page.getByTestId('HomeSidebarHeader')).toBeVisible();
  const pickerLoaded = () =>
    page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .some(({ name }) => name.includes('/phonenumberinput-'))
    );
  expect(await pickerLoaded()).toBe(false);
  await page.getByTestId('AvatarNavIcon').click();
  await page.getByText('You', { exact: true }).click();
  await page.getByTestId('ContactEditButton').click();
  await page.getByTestId('ProfileAttestation-phone').click();
  await expect(page.locator('input[type="tel"]')).toBeVisible();
  expect(await pickerLoaded()).toBe(true);
});
