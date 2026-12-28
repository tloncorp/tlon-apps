import { ConsoleMessage, Page, expect } from '@playwright/test';

import * as helpers from './helpers';
import shipManifest from './shipManifest.json';
import { test } from './test-fixtures';

const SQLiteContentIdbConfig = {
  databaseName: 'keyValueStorage',
  storeName: 'keyValueStorage',
  key: 'sqliteContent',
};

test.describe('Database persistence error handling', () => {
  test('should gracefully handle corrupted database on load', async ({
    zodSetup,
  }) => {
    const zodPage = zodSetup.page;
    const consoleMsgs = captureConsole(zodPage);

    // Wait for initial load
    await expect(zodPage.getByTestId('HomeSidebarHeader')).toBeVisible();

    // Create some initial data to verify recovery starts fresh
    await helpers.createGroup(zodPage);
    const MESSAGE_TEXT_BEFORE_CORRUPT = 'Message before corruption';
    await helpers.sendMessage(zodPage, MESSAGE_TEXT_BEFORE_CORRUPT);
    await expect(zodPage.getByTestId('ChatMessageDeliveryStatus')).toHaveCount(
      0
    );

    // Check the real binary snapshot in the same transaction that corrupts it.
    await expect.poll(() => corruptSavedSnapshot(zodPage)).toBeGreaterThan(0);

    // Navigate to home page to trigger DB load with corrupted data
    // (We need to `goto()` to trigger the load-from-file)
    const zodUrl = `${shipManifest['~zod'].webUrl}/apps/groups/`;
    await zodPage.goto(zodUrl);

    // Wait for app to recover - should load successfully despite corruption
    await expect(zodPage.getByTestId('HomeSidebarHeader')).toBeVisible({
      timeout: 30000,
    });

    await expect
      .poll(() =>
        consoleMsgs.some(
          (log) =>
            log.includes('Failed to load DB from file') ||
            log.includes('continuing with empty DB')
        )
      )
      .toBe(true);

    // The ship still has the original history after the corrupt cache is discarded.
    await helpers.navigateToGroupByTestId(zodPage);
    await expect(
      zodPage
        .getByTestId('Post')
        .getByText(MESSAGE_TEXT_BEFORE_CORRUPT, { exact: true })
    ).toBeVisible({ timeout: 10000 });
    await helpers.sendMessage(zodPage, 'Message after recovery');
  });

  test('should handle storage quota exceeded during save', async ({
    zodSetup,
  }) => {
    const zodPage = zodSetup.page;

    await expect(zodPage.getByTestId('HomeSidebarHeader')).toBeVisible();

    // Set up console monitoring to catch save errors
    const consoleMsgs = captureConsole(zodPage);

    // Mock IndexedDB to throw QuotaExceededError on put operations for sqliteContent
    await zodPage.evaluate(() => {
      const originalPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        // Only intercept sqliteContent saves (the large DB file)
        if (args.length >= 2 && args[1] === 'sqliteContent') {
          const error = new DOMException(
            'The quota has been exceeded.',
            'QuotaExceededError'
          );
          const request = {} as IDBRequest;
          setTimeout(() => {
            if (request.onerror) {
              request.onerror(new Event('error'));
            }
          }, 0);
          Object.defineProperty(request, 'error', {
            get() {
              return error;
            },
          });
          return request;
        }
        return originalPut.apply(this, args);
      };
    });

    // Trigger activity that would cause a DB save
    await helpers.createGroup(zodPage);
    await helpers.sendMessage(zodPage, 'Trigger a snapshot save');

    await expect
      .poll(() =>
        consoleMsgs.some((log) => log.includes('Failed to save to file'))
      )
      .toBe(true);

    // Verify app still works despite save failure
    await helpers.sendMessage(zodPage, 'Message after quota failure');
  });
});

function corruptSavedSnapshot(page: Page) {
  return page.evaluate(
    (config) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open(config.databaseName, 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(config.storeName, 'readwrite');
          const store = tx.objectStore(config.storeName);
          const read = store.get(config.key);
          let size = 0;
          read.onsuccess = () => {
            const file = read.result as Blob | ArrayBuffer | undefined;
            size = file instanceof Blob ? file.size : (file?.byteLength ?? 0);
            if (size > 0) store.put('CORRUPTED DATA '.repeat(10), config.key);
          };
          tx.oncomplete = () => resolve(size);
          tx.onabort = () => reject(tx.error);
          db.close();
        };
      }),
    SQLiteContentIdbConfig
  );
}

function captureConsole(page: Page) {
  const messages: ConsoleMessage[] = [];
  page.on('console', (msg) => {
    messages.push(msg);
  });
  return {
    messages,
    some(predicate: (text: string) => boolean) {
      return messages.some((m) => predicate(m.text()));
    },
  };
}
