import { emit } from '@tauri-apps/api/event';
import { mockIPC } from '@tauri-apps/api/mocks';
import * as api from '@tloncorp/api';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';

import { setupReactTestEnvironment } from '../test/sheetTestUtils';
import useDesktopNotifications from './useDesktopNotifications';

vi.mock('@tloncorp/api', () => ({
  subscribeToActivity: vi.fn().mockResolvedValue(1),
  unsubscribe: vi.fn(),
  markChatRead: vi.fn(),
  onActivityCapabilitiesChange: () => () => {},
  getActivityCapabilitiesEpoch: () => 0,
}));
vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ log: vi.fn() }),
  AnalyticsEvent: { ActionTappedPushNotif: 'tap' },
  trackEvent: vi.fn(),
  notesNotebookFlagFromChannelId: () => null,
}));
vi.mock('@tloncorp/shared/db', () => ({
  getChannelWithRelations: async () => ({ title: 'General' }),
}));
vi.mock('@tloncorp/shared/logic', () => ({}));
vi.mock('@tloncorp/shared/store', () => ({}));
vi.mock('../ui/components/Activity/ActivitySummaryMessage', () => ({}));

setupReactTestEnvironment();

test('desktop notification clicks mark activity read only for the original ship', async () => {
  vi.stubGlobal('window', { crypto, our: '~zod' });
  vi.stubGlobal('isTauri', true);
  const invoke = vi.fn();
  mockIPC(invoke, { shouldMockEvents: true });
  function Probe() {
    useDesktopNotifications(true);
    return null;
  }

  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<Probe />);
  });
  const channelId = 'chat/~zod/general';
  const [onActivity] = vi.mocked(api.subscribeToActivity).mock.calls[0];
  await act(async () => {
    onActivity({
      type: 'addActivityEvent',
      events: [
        {
          id: '1',
          type: 'post',
          timestamp: 1,
          bucketId: 'all',
          sourceId: channelId,
          channelId,
          shouldNotify: true,
        },
      ],
    });
  });
  expect(invoke).toHaveBeenCalledWith(
    'show_notification',
    expect.objectContaining({ title: 'General' })
  );
  const { data } = invoke.mock.calls[0][1];
  await emit('notification-clicked', data);
  expect(api.markChatRead).toHaveBeenCalledWith(channelId);
  window.our = '~nec';
  await emit('notification-clicked', data);
  expect(api.markChatRead).toHaveBeenCalledOnce();
  await act(async () => tree.unmount());
});
