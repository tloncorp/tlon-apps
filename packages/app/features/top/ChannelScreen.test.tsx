import type * as db from '@tloncorp/shared/db';
import { createDeferred } from '@tloncorp/shared/utils/deferred';
import React from 'react';
import { Pressable } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';

import { startPushNotifTapMeasurement } from '../../lib/pushNotifTapTelemetry';
import { useRootNavigation } from '../../navigation/utils';
import {
  Passthrough,
  setupReactTestEnvironment,
} from '../../test/sheetTestUtils';
import { Channel } from '../../ui';
import ChannelScreen from './ChannelScreen';

const navigation = { navigate: vi.fn() };
const mocks = vi.hoisted(() => ({
  platform: { OS: 'ios' },
  fetchPushTapHead: vi.fn(),
  trackEvent: vi.fn(),
  prefetchChannel: vi.fn(),
  getCachedChannelUnread: vi.fn(),
  fetchChannelUnread: vi.fn(),
  useChannelPosts: vi.fn(),
}));

vi.mock('react-native', () => ({
  Platform: mocks.platform,
  Pressable: 'Pressable',
}));
vi.mock('@react-navigation/native', () => ({
  useNavigation: () => navigation,
  useIsFocused: () => true,
  useFocusEffect: (effect: React.EffectCallback) =>
    React.useEffect(effect, [effect]),
}));
vi.mock('@react-navigation/elements', () => ({
  HeaderHeightContext: React.createContext(0),
}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0 }),
}));
vi.mock('@tloncorp/api', () => ({
  getCurrentUserId: () => '~zod',
  getActivityCapabilitiesEpoch: () => 0,
  onActivityCapabilitiesChange: () => () => {},
}));
vi.mock('@tloncorp/shared', async () => ({
  ...(await import('@tloncorp/shared/logic/utilHooks')),
  configurationFromChannel: () => ({}),
  createDevLogger: () => ({
    sensitiveCrumb: vi.fn(),
    trackEvent: mocks.trackEvent,
  }),
  isChatChannel: () => true,
  useChannelContext: ({ channelId }: { channelId: string }) => ({
    channel: channelId === bucket.id ? bucket : { ...channel, id: channelId },
    negotiationStatus: {},
  }),
}));
vi.mock('@tloncorp/shared/db', () => ({
  lastVisitedChannelId: () => ({ setValue: vi.fn() }),
}));
vi.mock('@tloncorp/shared/store', () => ({
  ...mocks,
  SyncPriority: { High: 1 },
  syncChannelThreadUnreads: async () => {},
  markChannelVisited: vi.fn(),
  markPotentialWayfindingChannelVisit: vi.fn(),
  useChannelUnread: () => null,
  useOwnBotResolver: () => () => null,
  useDeskCompatibility: () => null,
  useShowDeleteMarkers: () => ({}),
  usePostWithRelations: () => ({}),
}));
vi.mock('@tloncorp/ui', () => ({
  DESKTOP_CHAT_MAX_WIDTH: 896,
  useToast: vi.fn(),
  useGlobalSearch: () => ({}),
  useIsWindowNarrow: () => true,
}));
vi.mock('tamagui', () => ({}));
vi.mock('../../utils/botSettings', () => ({}));
vi.mock('../../hooks/useChannelNavigation', () => ({
  useChannelNavigation: () => ({}),
}));
vi.mock('../../hooks/useChannelProject', () => ({
  useChannelProject: vi.fn(),
}));
vi.mock('../../hooks/useChatSettingsNavigation', () => ({
  useChatSettingsNavigation: () => ({}),
}));
vi.mock('../../hooks/useGroupActions', () => ({ useGroupActions: () => ({}) }));
vi.mock('@react-native-community/netinfo', () => ({
  fetch: async () => ({}),
}));
vi.mock('../../navigation/useFloatingHeaderHeight', () => ({}));
vi.mock('../../navigation/nativeHeaderHost', () => ({
  useNativeHeaderHost: () => ({}),
}));
vi.mock('../../navigation/useTopLevelTabBarContentInset', () => ({
  useTopLevelTabBarClearance: () => 0,
}));
vi.mock('../../ui/components/ScreenHeader', () => ({}));
vi.mock('../../ui/components/Channel/ConversationSkeleton', () => ({}));
vi.mock('../../ui/components/ProjectPanelDrawer', () => ({
  usesProjectPanelDrawer: false,
}));
vi.mock('./ProjectPanelContent', () => ({}));
vi.mock('./useAgentOnboardingChannel', () => ({
  useAgentOnboardingChannel: () => ({ agentOnboarding: {} }),
}));
vi.mock('./useAgentOnboardingFirstEntry', () => ({
  useAgentOnboardingFirstEntry: vi.fn(),
}));
vi.mock('../automations/useScheduledTasksEntry', () => ({
  useOpenScheduledTasks: vi.fn(),
  useScheduledTasksEntry: () => ({ visible: false }),
}));
vi.mock('../../ui', () => ({
  Channel: () => null,
  channelHasPosts: (value: db.Channel) => value.id !== bucket.id,
  ChatOptionsProvider: Passthrough,
  InviteUsersSheet: () => null,
  useIsWindowNarrow: () => mocks.platform.OS !== 'web',
}));
vi.mock('../../ui/contexts/attachment', () => ({
  EditingAttachmentProvider: Passthrough,
  ScopedAttachmentProvider: Passthrough,
}));

setupReactTestEnvironment();
const channel = { id: 'chat/~zod/general', type: 'chat' } as db.Channel;
const bucket = {
  id: 'bucket/~zod/files',
  type: 'buckets',
  groupId: '~zod/test',
  currentUserIsMember: false,
};
const cached = [{ id: 'cached' }];
let tree: ReactTestRenderer;
afterEach(() => {
  act(() => tree.unmount());
  mocks.platform.OS = 'ios';
  vi.clearAllMocks();
});

function page(posts: { id: string }[], isPlaceholderData: boolean) {
  return {
    posts,
    hasCachedInitialPage: true,
    query: { data: { pages: [{ posts }] }, isPlaceholderData },
  };
}

function ChatRow() {
  const { navigateToChannel } = useRootNavigation();
  return <Pressable onPress={() => navigateToChannel(channel)} />;
}

function tapChatRow() {
  act(() => tree.root.findByType(Pressable).props.onPress());
  expect(mocks.prefetchChannel).toHaveBeenCalledWith(channel.id);
  return navigation.navigate.mock.calls[0];
}

function reopen(cachedUnread: null | undefined, platform = 'ios') {
  mocks.platform.OS = platform;
  const unread = createDeferred<db.ChannelUnread | null>();
  mocks.getCachedChannelUnread.mockReturnValue(cachedUnread);
  mocks.fetchChannelUnread.mockReturnValue(unread.promise);
  // React Query supplies the previous page even while the new query is disabled.
  mocks.useChannelPosts.mockReturnValue(page(cached, true));

  act(() => {
    tree = create(platform === 'ios' ? <ChatRow /> : <></>);
  });
  const [name, params] =
    platform === 'ios'
      ? tapChatRow()
      : ['ChannelRoot', { channelId: channel.id }];
  const props = {
    route: { key: channel.id, name, params },
    navigation,
  } as unknown as React.ComponentProps<typeof ChannelScreen>;
  act(() => tree.update(<ChannelScreen {...props} />));
  expect(mocks.fetchChannelUnread).toHaveBeenCalledWith(channel.id);
  expect(mocks.useChannelPosts).toHaveBeenLastCalledWith(
    expect.objectContaining({ channelId: channel.id, enabled: false })
  );
  return {
    unread,
    props,
    view: () => ({ ...tree.root.findByType(Channel).props }),
  };
}

it('lets an unjoined Bucket render its own compatibility notice', () => {
  mocks.useChannelPosts.mockReturnValue(page([], false));
  const props = {
    route: {
      key: bucket.id,
      name: 'ChannelRoot',
      params: { channelId: bucket.id },
    },
    navigation,
  } as unknown as React.ComponentProps<typeof ChannelScreen>;
  act(() => {
    tree = create(<ChannelScreen {...props} />);
  });
  expect(tree.root.findByType(Channel).props.channel).toEqual(bucket);
});

it('holds cached iOS posts behind the skeleton until a missing unread snapshot arrives', async () => {
  const { unread, props, view } = reopen(undefined);
  expect(view()).toMatchObject({
    posts: null,
    showConversationSkeleton: true,
    showingPreview: false,
    shouldMarkRead: false,
  });
  await act(async () => unread.resolve(null));
  expect(mocks.useChannelPosts).toHaveBeenLastCalledWith(
    expect.objectContaining({ mode: 'newest', enabled: true })
  );
  expect(view()).toMatchObject({
    posts: cached,
    showingPreview: true,
    showConversationSkeleton: false,
    onFirstScreenShown: undefined,
  });

  const fresh = [{ id: 'fresh' }, ...cached];
  mocks.useChannelPosts.mockReturnValue(page(fresh, false));
  act(() => tree.update(<ChannelScreen {...props} />));
  expect(view()).toMatchObject({
    posts: fresh,
    showingPreview: false,
    showConversationSkeleton: false,
    onFirstScreenShown: expect.any(Function),
    shouldMarkRead: true,
  });
});

it('previews the channel picked in the drawer while its short page fills', async () => {
  const { unread, props, view } = reopen(null);
  await act(async () => unread.resolve(null));

  // The drawer changes the params on the same screen without remounting it.
  const channelId = 'chat/~zod/other';
  const route = {
    ...props.route,
    params: { ...props.route.params, channelId },
  };
  const nextUnread = createDeferred<db.ChannelUnread | null>();
  mocks.fetchChannelUnread.mockReturnValue(nextUnread.promise);
  const posts = [{ id: 'other-post' }];
  const preview = page(posts, true);
  mocks.useChannelPosts.mockImplementation((options) =>
    options.channelId === channelId ? preview : page(cached, false)
  );
  act(() => tree.update(<ChannelScreen {...props} route={route} />));
  expect(mocks.fetchChannelUnread).toHaveBeenLastCalledWith(channelId);
  expect(view()).toMatchObject({ posts: null, showConversationSkeleton: true });

  await act(async () => nextUnread.resolve(null));
  expect(view()).toMatchObject({ posts, showingPreview: true });

  const firstRead = page(posts, false);
  const loadOlder = vi.fn();
  mocks.useChannelPosts.mockReturnValue({
    ...firstRead,
    query: { ...firstRead.query, hasNextPage: true },
    loadOlder,
  });
  act(() => tree.update(<ChannelScreen {...props} route={route} />));
  expect(loadOlder).toHaveBeenCalled();
  expect(view()).toMatchObject({
    posts,
    showingPreview: true,
    showConversationSkeleton: false,
  });
});

it.each(['ios', 'web'])('%s honors a fresh unread anchor', async (os) => {
  const { unread, view } = reopen(null, os);
  expect(view()).toMatchObject({
    posts: cached,
    isLoadingPosts: false,
    showingPreview: true,
    showConversationSkeleton: false,
    shouldMarkRead: false,
  });
  const fresh = {
    countWithoutThreads: 1,
    firstUnreadPostId: 'anchor',
  } as db.ChannelUnread;
  await act(async () => unread.resolve(fresh));
  expect(mocks.useChannelPosts).toHaveBeenLastCalledWith(
    expect.objectContaining({
      enabled: true,
      mode: 'around',
      cursorPostId: 'anchor',
    })
  );
  expect(view()).toMatchObject({
    initialChannelUnread: fresh,
    posts: null,
    showingPreview: false,
  });
});

it('repairs a newest page containing only a hidden deletion after a push tap', async () => {
  const refresh = vi.fn(async () => 'inserted');
  mocks.fetchPushTapHead.mockResolvedValue({
    postId: 'live',
    newestSequenceNum: 2,
    refresh,
  });
  startPushNotifTapMeasurement({
    channelId: channel.id,
    initialLastPostId: 'deleted',
  });
  const { unread, props } = reopen(undefined);
  const deleted = { id: 'deleted', isDeleted: true, sequenceNum: 1 };
  mocks.useChannelPosts.mockReturnValue({
    ...page([deleted], true),
    posts: [],
  });
  await act(async () => unread.resolve(null));
  expect(refresh).not.toHaveBeenCalled();

  mocks.useChannelPosts.mockReturnValue({
    ...page([deleted], false),
    posts: [],
  });
  await act(async () => tree.update(<ChannelScreen {...props} />));
  expect(refresh).toHaveBeenCalledOnce();
  expect(mocks.trackEvent).not.toHaveBeenCalled();

  const live = { id: 'live', sequenceNum: 2 };
  mocks.useChannelPosts.mockReturnValue(page([live], false));
  act(() => tree.update(<ChannelScreen {...props} />));
  expect(mocks.trackEvent).toHaveBeenCalledWith(
    'Push Tap Correctness Check',
    expect.objectContaining({
      outcome: 'success',
      renderedNewestSequenceNum: 2,
    })
  );
});
