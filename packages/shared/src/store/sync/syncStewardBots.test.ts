import * as api from '@tloncorp/api';
import { scry } from '@tloncorp/api';
import { afterEach, expect, test, vi } from 'vitest';

import * as db from '../../db';
import { setScryOutput, setupDatabaseTestSuite } from '../../test/helpers';
import { syncStewardBots } from './sync';

setupDatabaseTestSuite();

afterEach(() => {
  api.setDeskSupportsStewardBots(null);
  vi.mocked(scry).mockReset();
  vi.restoreAllMocks();
});

test('stores the trusted bots the ship serves', async () => {
  api.setDeskSupportsStewardBots(true);
  setScryOutput(['~pinser-botter-sampel-palnet']);
  const setValue = vi.spyOn(db.stewardBots, 'setValue');

  await syncStewardBots();

  expect(scry).toHaveBeenCalledWith(
    expect.objectContaining({ app: 'steward', path: '/v1/bots' })
  );
  expect(setValue).toHaveBeenCalledWith(['~pinser-botter-sampel-palnet']);
});

test('does not ask a desk that cannot serve them', async () => {
  api.setDeskSupportsStewardBots(false);
  const setValue = vi.spyOn(db.stewardBots, 'setValue');

  await syncStewardBots();

  expect(scry).not.toHaveBeenCalled();
  expect(setValue).not.toHaveBeenCalled();
});

test('records that the ship answered, even with an empty set', async () => {
  api.setDeskSupportsStewardBots(true);
  setScryOutput([]);
  const setRead = vi.spyOn(db.stewardBotsRead, 'setValue');

  await syncStewardBots();

  expect(setRead).toHaveBeenCalledWith(true);
});

test('a failed read records no answer', async () => {
  api.setDeskSupportsStewardBots(true);
  vi.mocked(scry).mockRejectedValue(new Error('offline'));
  const setRead = vi.spyOn(db.stewardBotsRead, 'setValue');

  await expect(syncStewardBots()).rejects.toThrow('offline');

  expect(setRead).not.toHaveBeenCalled();
});
