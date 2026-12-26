import type * as db from '@tloncorp/shared/db';
import { expect, test } from 'vitest';

import { buildRailItems } from './ChatList.helpers';

const chat = (type: 'group' | 'channel', id: string) =>
  ({ type, id }) as db.Chat;

test('the rail holds only workspaces, with a line between sections', () => {
  const items = buildRailItems([
    { title: 'Pinned', data: [chat('channel', '~ten'), chat('group', 'a')] },
    { title: 'All', data: [chat('group', 'b'), chat('group', 'c')] },
  ]);
  expect(items.map((item) => item.id)).toEqual(['a', 'All', 'b', 'c']);
});

test('a section with no workspaces draws no line', () => {
  const items = buildRailItems([
    { title: 'Pinned', data: [chat('channel', '~ten')] },
    { title: 'All', data: [chat('group', 'b')] },
  ]);
  expect(items.map((item) => item.id)).toEqual(['b']);
});
