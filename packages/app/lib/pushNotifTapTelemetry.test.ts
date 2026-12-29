import { afterEach, expect, test, vi } from 'vitest';

import {
  reportPushNotifChannelRendered,
  startPushNotifTapMeasurement,
} from './pushNotifTapTelemetry';

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(async () => 'cached'),
  trackEvent: vi.fn(),
}));
vi.mock('@tloncorp/shared', () => ({ createDevLogger: () => mocks }));
vi.mock('@tloncorp/shared/store', () => ({
  fetchPushTapHead: async () => ({
    postId: '38',
    newestSequenceNum: 38,
    refresh: mocks.refresh,
  }),
}));
vi.mock('@react-native-community/netinfo', () => ({ fetch: async () => ({}) }));

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

test.each(['render first', 'server first'])(
  'repairs only a stale newest view once (%s)',
  async (order) => {
    vi.useFakeTimers();
    startPushNotifTapMeasurement({
      channelId: 'chat',
      initialLastPostId: '37',
    });
    const render = (channelMode: string, seq: number) =>
      reportPushNotifChannelRendered('chat', [String(seq)], {
        newestSequenceNum: seq,
        oldestSequenceNum: seq,
        cursorSequenceNum: null,
        channelMode,
      });
    if (order === 'server first') await vi.advanceTimersByTimeAsync(0);
    render('around', 37);
    expect(mocks.refresh).not.toHaveBeenCalled();
    render('newest', 37);
    await vi.advanceTimersByTimeAsync(0);
    render('newest', 37);
    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(mocks.trackEvent).not.toHaveBeenCalled();
    render('newest', 38);
    expect(mocks.trackEvent).toHaveBeenCalledWith(
      'Push Tap Correctness Check',
      expect.objectContaining({ outcome: 'success', refreshSource: 'cached' })
    );
  }
);
