import * as api from '@tloncorp/api';
import { scry } from '@tloncorp/api';
import { afterEach, expect, test, vi } from 'vitest';

import * as db from '../../db';
import { setupDatabaseTestSuite } from '../../test/helpers';
import { syncAppInfo, syncReactionSupport } from './sync';

setupDatabaseTestSuite();

afterEach(() => {
  api.setDeskSupportsBotModels(null);
  vi.mocked(scry).mockReset();
  vi.restoreAllMocks();
});

test('a stored version decides the bot models until one is fetched', async () => {
  vi.spyOn(db.appInfo, 'getValue').mockResolvedValue({
    groupsVersion: '12.6.0',
    groupsHash: '',
    groupsSyncNode: '',
  });

  await syncReactionSupport();

  expect(api.getDeskSupportsBotModelsState()).toBe(true);
});

test('the version fetched now decides them', async () => {
  vi.mocked(scry).mockImplementation(async ({ app }) =>
    app === 'docket'
      ? { initial: { groups: { version: '12.6.0', hash: '' } } }
      : null
  );

  await syncAppInfo();
  expect(api.getDeskSupportsBotModelsState()).toBe(true);

  vi.mocked(scry).mockImplementation(async ({ app }) =>
    app === 'docket'
      ? { initial: { groups: { version: '12.5.0', hash: '' } } }
      : null
  );
  await syncAppInfo();
  expect(api.getDeskSupportsBotModelsState()).toBe(false);
});
