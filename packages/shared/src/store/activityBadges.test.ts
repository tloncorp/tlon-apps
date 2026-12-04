import { describe, expect, it } from 'vitest';

import { countUnseenActivity } from './activityBadges';

const BOT_DM = '~pinser-botter-ten';
const rows = [
  { activity_events: { channelId: BOT_DM } },
  { activity_events: { channelId: 'chat/~ten/general' } },
  { activity_events: { channelId: BOT_DM } },
];

describe('countUnseenActivity', () => {
  it('counts every unseen event by default', () => {
    expect(countUnseenActivity(rows)).toBe(3);
  });

  it('leaves the excluded channel out so one message lights one badge', () => {
    expect(countUnseenActivity(rows, { excludeChannelId: BOT_DM })).toBe(1);
  });

  it('leaves out pinned channels and groups', () => {
    const pinned = [
      { activity_events: { channelId: 'chat/~ten/a', groupId: '~ten/a' } },
      { activity_events: { channelId: 'chat/~ten/b', groupId: '~ten/b' } },
      { activity_events: { channelId: 'chat/~ten/c', groupId: '~ten/c' } },
    ];
    expect(
      countUnseenActivity(pinned, { excludeIds: ['~ten/a', 'chat/~ten/b'] })
    ).toBe(1);
  });

  it('counts an event stored under several buckets once', () => {
    // A mentioned reply lands in `all`, `mentions` and `replies`; the key
    // includes the bucket, so the query returns three rows for one event.
    const mentionedReply = [
      { activity_events: { id: 'ev-1', channelId: 'chat/~ten/general' } },
      { activity_events: { id: 'ev-1', channelId: 'chat/~ten/general' } },
      { activity_events: { id: 'ev-1', channelId: 'chat/~ten/general' } },
      { activity_events: { id: 'ev-2', channelId: 'chat/~ten/general' } },
    ];
    expect(countUnseenActivity(mentionedReply)).toBe(2);
  });

  it('is zero for nothing', () => {
    expect(countUnseenActivity(undefined)).toBe(0);
    expect(countUnseenActivity([])).toBe(0);
    expect(countUnseenActivity([], { excludeChannelId: BOT_DM })).toBe(0);
  });

  it('does not exclude when there is nothing to exclude by', () => {
    expect(countUnseenActivity(rows, { excludeChannelId: null })).toBe(3);
  });
});
