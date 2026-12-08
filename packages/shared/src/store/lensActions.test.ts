import * as api from '@tloncorp/api';
import { afterEach, expect, test, vi } from 'vitest';

import * as db from '../db';
import { setupDatabaseTestSuite } from '../test/helpers';
import { ensureContextLensRun } from './lensActions';

setupDatabaseTestSuite();
afterEach(() => {
  vi.restoreAllMocks();
});

const key = { botShip: '~nec', lensId: '0v1' };
const final = {
  ...key,
  complete: true,
  receivedAt: 1,
  payload: { lens: { lensId: key.lensId, status: 'completed' } },
};
const observed = {
  ...final,
  receivedAt: 2,
  payload: {
    lens: {
      ...final.payload.lens,
      thinkingStream: [
        { client: 'browser', seq: 1, step: 'shown', text: 'Reading the CSV' },
      ],
    },
  },
};

test('opening a cached final run imports browser text that arrived offline', async () => {
  await db.insertContextLensRuns([final]);
  vi.spyOn(api, 'getLensRun').mockResolvedValue(observed);
  expect(await ensureContextLensRun(key)).toEqual(observed);
  expect(await db.getContextLensRun(key)).toEqual(observed);
});

test('a later owner feed update wins over a stale in-flight detail read', async () => {
  vi.spyOn(api, 'getLensRun').mockImplementation(async () => {
    await db.insertContextLensRuns([observed]);
    return final;
  });
  expect(await ensureContextLensRun(key)).toEqual(observed);
});

test('an offline reader can still open the last synced entry', async () => {
  await db.insertContextLensRuns([observed]);
  vi.spyOn(api, 'getLensRun').mockRejectedValue(new Error('offline'));
  expect(await ensureContextLensRun(key)).toEqual(observed);
});

test('a reply from an old login is never cached in the new account', async () => {
  const account = vi.spyOn(api, 'getClientGeneration').mockReturnValue(1);
  vi.spyOn(api, 'getLensRun').mockImplementation(async () => {
    account.mockReturnValue(2);
    return observed;
  });
  expect(await ensureContextLensRun(key)).toBeNull();
  expect(await db.getContextLensRun(key)).toBeNull();
});
