import { expect, test } from 'vitest';

import * as db from '../db';
import { getCachedChannelUnread } from './dbHooks';
import { keyFromQueryDeps } from './useKeyFromQueryDeps';

test('a cached read channel can be previewed only until invalidation', async () => {
  const channelId = 'chat/~zod/harbor';
  const queryKey = [
    'channelUnread',
    keyFromQueryDeps(db.getChannelUnread),
    channelId,
  ];
  try {
    expect(getCachedChannelUnread(channelId)).toBeUndefined();
    db.queryClient.setQueryData(queryKey, null);
    expect(getCachedChannelUnread(channelId)).toBeNull();
    expect(getCachedChannelUnread('chat/~zod/park')).toBeUndefined();
    await db.queryClient.invalidateQueries({ queryKey });
    expect(getCachedChannelUnread(channelId)).toBeUndefined();
  } finally {
    db.queryClient.removeQueries({ queryKey });
  }
});
