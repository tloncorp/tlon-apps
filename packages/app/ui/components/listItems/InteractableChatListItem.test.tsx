import type * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../../test/sheetTestUtils';
import { InteractableChatListItem } from './InteractableChatListItem';

vi.mock('react-native', () => ({ StyleSheet: { create: (s: unknown) => s } }));
vi.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  default: ({
    children,
    renderLeftActions,
    renderRightActions,
  }: {
    children: React.ReactNode;
    renderLeftActions: () => React.ReactNode;
    renderRightActions: () => React.ReactNode;
  }) => (
    <>
      {renderLeftActions()}
      {children}
      {renderRightActions()}
    </>
  ),
}));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'AnimatedView' },
  useAnimatedStyle: () => ({}),
}));
vi.mock('tamagui', () => ({
  isWeb: false,
  View: 'View',
  getTokenValue: () => 8,
  useTheme: () => ({
    background: { val: 'white' },
    secondaryBackground: { val: 'gray' },
  }),
}));
vi.mock('@tloncorp/ui', () => ({ Icon: 'Icon' }));
vi.mock('@tloncorp/shared/logic', () => ({
  isMuted: (level?: string) => level === 'hush',
  useMutableCallback: (callback: unknown) => callback,
}));
vi.mock('@tloncorp/shared/store', () => ({
  pinChat: vi.fn(),
  unpinItem: vi.fn(),
  muteChat: vi.fn(),
  unmuteChat: vi.fn(),
  markGroupRead: vi.fn(),
  markChannelRead: vi.fn(),
}));
vi.mock('../../utils', () => ({ triggerHaptic: vi.fn() }));
vi.mock('./GroupListItem', () => ({ GroupListItem: 'GroupListItem' }));
vi.mock('./ChannelListItem', () => ({ ChannelListItem: 'ChannelListItem' }));

setupReactTestEnvironment();
beforeEach(() => {
  vi.clearAllMocks();
});

function renderRow(model: db.Chat) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<InteractableChatListItem model={model} onPress={vi.fn()} />);
  });
  const row = tree.root.find(
    (node) => typeof node.type === 'string' && !!node.props.accessibilityActions
  );
  const buttons = tree.root.findAll(
    (node) => node.props.accessibilityRole === 'button'
  );
  return {
    labels: row.props.accessibilityActions.map(
      ({ label }: { label: string }) => label
    ),
    buttons: buttons.map((node) => node.props.accessibilityLabel),
    dispatch: (actionName: string) =>
      row.props.onAccessibilityAction({ nativeEvent: { actionName } }),
    press: (label: string) =>
      buttons
        .find((node) => node.props.accessibilityLabel === label)!
        .props.onPress(),
    unmount: () => act(() => tree.unmount()),
  };
}

describe('native chat list accessibility actions', () => {
  it('names the actions on an unread workspace and invokes each handler once', () => {
    const model = {
      type: 'group',
      id: '~zod/team',
      group: { id: '~zod/team' },
      unreadCount: 2,
    } as db.Chat;
    const row = renderRow(model);
    expect(row.labels).toEqual(['Pin', 'Mute', 'Mark read']);
    expect(row.buttons).toEqual(['Mark read', 'Pin', 'Mute']);
    row.dispatch('pin');
    row.dispatch('mute');
    row.dispatch('markRead');
    expect(vi.mocked(store.pinChat).mock.calls).toEqual([[model]]);
    expect(vi.mocked(store.muteChat).mock.calls).toEqual([[model]]);
    expect(vi.mocked(store.markGroupRead).mock.calls).toEqual([
      [model.id, true],
    ]);
    row.unmount();
  });
  it('offers the inverse actions on an already read, pinned and muted chat', () => {
    const model = {
      type: 'channel',
      id: '~nec',
      channel: { id: '~nec' },
      unreadCount: 0,
      pin: { itemId: '~nec' },
      volumeSettings: { level: 'hush' },
    } as db.Chat;
    const row = renderRow(model);
    expect(row.labels).toEqual(['Unpin', 'Unmute']);
    expect(row.buttons).toEqual(['Unpin', 'Unmute']);
    row.press('Unpin');
    row.press('Unmute');
    row.dispatch('markRead');
    expect(vi.mocked(store.unpinItem).mock.calls).toEqual([[model.pin]]);
    expect(vi.mocked(store.unmuteChat).mock.calls).toEqual([[model]]);
    expect(store.markChannelRead).not.toHaveBeenCalled();
    row.unmount();
  });
});
