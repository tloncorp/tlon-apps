import * as api from '@tloncorp/api';
import { afterEach, expect, test, vi } from 'vitest';

import * as db from '../db';
import { setupDatabaseTestSuite } from '../test/helpers';
import { setGroupVolumeLevel } from './activityActions';

setupDatabaseTestSuite();
afterEach(() => {
  vi.restoreAllMocks();
});

test('a rejected group volume change restores the previous override or its absence', async () => {
  const group = {
    id: '~zod/chat',
    hostUserId: '~zod',
    currentUserIsMember: true,
    currentUserIsHost: true,
  };
  await db.insertGroups({ groups: [group] });
  vi.spyOn(api, 'adjustVolumeSetting').mockRejectedValue(new Error('offline'));
  expect(await setGroupVolumeLevel({ group, level: 'soft' })).toBe(false);
  expect(await db.getVolumeSetting(group.id)).toBeUndefined();
  const previous = {
    itemId: group.id,
    itemType: 'group',
    level: 'soft',
  } as const;
  await db.setVolumes({ volumes: [previous] });
  expect(await setGroupVolumeLevel({ group, level: null })).toBe(false);
  expect(await db.getVolumeSetting(group.id)).toEqual(previous);
});
