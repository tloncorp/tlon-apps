import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { HeaderHeightContext } from '@react-navigation/elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as api from '@tloncorp/api';
import { Story } from '@tloncorp/api/urbit';
import { DESKTOP_CHAT_MAX_WIDTH, LoadingSpinner } from '@tloncorp/ui';
import { View } from 'tamagui';
import {
  configurationFromChannel,
  createDevLogger,
  isChatChannel,
  useChannelContext,
  useMutableCallback,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Platform } from 'react-native';

import { useChannelNavigation } from '../../hooks/useChannelNavigation';
import { useChannelProject } from '../../hooks/useChannelProject';
import { useChatSettingsNavigation } from '../../hooks/useChatSettingsNavigation';
import { useGroupActions } from '../../hooks/useGroupActions';
import { usePushNotifTapTelemetry } from '../../hooks/usePushNotifTapTelemetry';
import type {
  ChannelScreenParamList,
  RootStackParamList,
} from '../../navigation/types';
import { isChannelTab } from '../../navigation/topLevelTabs';
import { floatingHeaderHeight } from '../../navigation/useFloatingHeaderHeight';
import { NativeHeaderHostProvider } from '../../navigation/nativeHeaderContext';
import { useNativeHeaderHost } from '../../navigation/nativeHeaderHost';
import { useTopLevelTabBarClearance } from '../../navigation/useTopLevelTabBarContentInset';
import { useRootNavigation, useUsesRootStack } from '../../navigation/utils';
import { InlineScreenHeaderProvider } from '../../ui/components/ScreenHeader';
import {
  useOpenScheduledTasks,
  useScheduledTasksEntry,
} from '../automations/useScheduledTasksEntry';
import {
  Channel,
  ChannelLoadingHeader,
  channelHasPosts,
  hasGroupChannelAccess,
  ChatOptionsProvider,
  InviteUsersSheet,
  useIsWindowNarrow,
} from '../../ui';
import {
  EditingAttachmentProvider,
  ScopedAttachmentProvider,
} from '../../ui/contexts/attachment';
import { ReadOnlyNotice } from '../../ui/components/Channel/ReadOnlyNotice';
import { ConversationSkeleton } from '../../ui/components/Channel/ConversationSkeleton';
import { isAgentGroupSetupActive } from '../../ui/components/Channel/postVisibility';
import {
  ProjectPanelDrawer,
  usesProjectPanelDrawer,
} from '../../ui/components/ProjectPanelDrawer';
import { ProjectPanelContent } from './ProjectPanelContent';
import { postCursorFor } from './channelCursor';
import { shouldAutoLoadOlderPosts } from './channelPagination';
import {
  ENOUGH_POSTS_BEFORE_ANCHOR,
  ENOUGH_POSTS_TO_FILL_SCREEN,
  countPostsBeforeAnchor,
  useInitialPostFill,
} from './useInitialPostFill';
import {
  type ChannelUnreadSnapshot,
  nextChannelUnreadSnapshot,
} from './channelUnreadSnapshot';
import { useAgentOnboardingChannel } from './useAgentOnboardingChannel';
import { useAgentOnboardingFirstEntry } from './useAgentOnboardingFirstEntry';
import { useRecoverCursorJump } from './useRecoverCursorJump';

const logger = createDevLogger('ChannelScreen', false);

const MIN_HEADER_HEIGHT = 44;
/** After a picked channel is drawn, before the panel slides off it. */
const PANEL_PICK_DRAWN_MS = 50;
/** The longest the panel waits for a picked channel. */
const PANEL_PICK_TIMEOUT_MS = 1000;
/** By when a slide, or a screen pushed over the panel, has finished. */
const PANEL_COVERED_MS = 600;

type Props = {
  route: RouteProp<
    ChannelScreenParamList,
    | 'Channel'
    | 'DM'
    | 'GroupDM'
    | 'ChannelRoot'
    | 'BotChat'
    | 'PinnedTab1'
    | 'PinnedTab2'
    | 'PinnedTab3'
  >;
  navigation: NativeStackNavigationProp<RootStackParamList, 'Channel'>;
  contentMaxWidth?: number;
};

// Only preview the newest page. A fresh focus read still owns the divider and read receipts.
function cachedReadSnapshot(channelId: string): ChannelUnreadSnapshot | null {
  const unread = store.getCachedChannelUnread(channelId);
  return unread !== undefined && !unread?.countWithoutThreads
    ? { channelId, unread }
    : null;
}

export default function ChannelScreen(props: Props) {
  const {
    channelId,
    disableTransition,
    fadeIn,
    selectedPostId,
    startDraft,
    groupId: routeGroupId,
  } = props.route.params ?? {
    channelId: '',
    selectedPostId: '',
    startDraft: false,
    groupId: undefined,
  };

  useEffect(() => {
    if (!disableTransition) return;

    const frame = requestAnimationFrame(() => {
      props.navigation.setParams({ disableTransition: undefined });
    });
    return () => cancelAnimationFrame(frame);
  }, [disableTransition, props.navigation]);
  // The fade is for arriving; once it is done, back slides as usual. Cleared
  // only then, as options changed mid-transition can change the transition.
  useEffect(() => {
    if (!fadeIn) return;
    return props.navigation.addListener('transitionEnd', () => {
      props.navigation.setParams({ fadeIn: undefined });
    });
  }, [fadeIn, props.navigation]);
  // The bot's tab and pinned tabs render this screen directly, where there is
  // nothing to go back to and no stack of its own to push onto.
  const isTabRoot = isChannelTab(props.route.name);
  const [currentChannelId, setCurrentChannelId] = React.useState(channelId);

  useEffect(() => {
    setCurrentChannelId(channelId);
  }, [channelId]);

  const {
    negotiationStatus,
    getDraft,
    storeDraft,
    clearDraft,
    editingPost,
    setEditingPost,
    channelReadSucceeded,
    channel,
    group,
    groupIsLoading,
  } = useChannelContext({
    channelId: currentChannelId,
    draftKey: currentChannelId,
  });

  const groupId = channel?.groupId ?? group?.id;
  // The bot DM belongs to no group; onboarding's group rides on the route.
  const onboardingGroupId = routeGroupId ?? groupId;
  const { agentOnboarding, agentShipId } = useAgentOnboardingChannel({
    channelId,
    currentChannelId,
    latestChannelSequenceNum: channel?.lastPostSequenceNum,
    groupId,
    routeGroupId,
  });
  const currentUserId = api.getCurrentUserId();

  // Route params can change a render before the channel query switches.
  const channelReady = channel?.id === channelId && !channel.isPendingChannel;
  // A preview or unread update changes the models without starting a new visit.
  const markVisit = useMutableCallback(() => {
    if (channel) {
      store.markChannelVisited({
        channel,
        group,
        recordLastViewed: Platform.OS !== 'web',
      });
    }
  });
  // Channels without posts handle access and rejoining in their own views.
  const canRead =
    !channel?.groupId ||
    !channelHasPosts(channel) ||
    hasGroupChannelAccess(group, channel);
  const visitReady = channelReady && !groupIsLoading && canRead;
  useFocusEffect(
    useCallback(() => {
      if (visitReady) {
        markVisit();
      }

      // Mark wayfinding channels as visited if needed
      store.markPotentialWayfindingChannelVisit(channelId);
    }, [channelId, visitReady, markVisit])
  );

  const groupIsNew = group?.isNew;
  useFocusEffect(
    useCallback(() => {
      // Mark group visited on enter if new
      if (groupId && groupIsNew) {
        store.markGroupVisited(groupId);
      }
    }, [groupId, groupIsNew])
  );

  useFocusEffect(
    useCallback(() => {
      if (groupId) {
        // Update the last visited channel in the group so we can return to it
        // when we come back to the group
        db.lastVisitedChannelId(groupId).setValue(channelId);
      }
    }, [groupId, channelId])
  );

  const activityCapabilitiesEpoch = useSyncExternalStore(
    api.onActivityCapabilitiesChange,
    api.getActivityCapabilitiesEpoch
  );
  // A cached notes channel can mount before app-info resolves notes activity
  // support. In that case the initial per-note unread sync intentionally
  // returns no answer; retry once the capability becomes available.
  const notesActivityCapabilitiesEpoch =
    channel?.type === 'notes' ? activityCapabilitiesEpoch : 0;

  // Buckets keep no unread state: nothing posts to them and nothing marks
  // them read, so each piece of unread work below is inapplicable rather
  // than merely unnecessary. Asked once, since it was three spellings of
  // the same question and one of them was missed on the first pass.
  const channelType = channel?.type;
  const channelGroupId = channel?.groupId;
  const channelTracksUnreads = channelType !== 'buckets';
  // A channel not created yet (a new DM) or one that keeps no unread state
  // never runs the posts query, so there is no first read to wait for.
  const postsQueryNeverRuns =
    !!channel && (channel.isPendingChannel || !channelTracksUnreads);

  useEffect(() => {
    if (!channelReady || !channelType || !channelTracksUnreads) {
      return;
    }

    const abortController = new AbortController();
    void store
      .syncChannelThreadUnreads(
        { id: channelId, type: channelType, groupId: channelGroupId },
        {
          priority: store.SyncPriority.High,
          abortSignal: abortController.signal,
        }
      )
      .catch((error) => {
        if (!abortController.signal.aborted) {
          logger.error('Failed to sync channel thread unreads', error);
        }
      });

    return () => abortController.abort();
  }, [
    channelTracksUnreads,
    channelReady,
    channelId,
    channelType,
    channelGroupId,
    notesActivityCapabilitiesEpoch,
  ]);

  // Whether this channel's list has been on screen; a channel that has been
  // shown keeps its snapshot when it is returned to.
  const [shownChannelId, setShownChannelId] = React.useState<string | null>(
    null
  );
  const firstScreenShown = shownChannelId === currentChannelId;
  // The focus effect reads this without restarting when it changes.
  const firstScreenShownRef = React.useRef(firstScreenShown);
  useEffect(() => {
    firstScreenShownRef.current = firstScreenShown;
  }, [firstScreenShown]);
  // Snapshot unread state when the channel is entered so the divider does not
  // move as the channel is marked read; see nextChannelUnreadSnapshot for when
  // a return to the channel takes a new one.
  const [initialChannelUnreadSnapshot, setInitialChannelUnreadSnapshot] =
    React.useState<ChannelUnreadSnapshot | null>(() => {
      if (Platform.OS !== 'ios' || selectedPostId || !channel) return null;
      return cachedReadSnapshot(currentChannelId);
    });
  const [unreadSnapshotIsFresh, setUnreadSnapshotIsFresh] =
    React.useState(false);
  const [clearedCursor, setClearedCursor] = React.useState(false);
  const isFocused = useIsFocused();
  const deskReady = store.useDeskCompatibility()?.status === 'ok';
  const needsBotDm =
    props.route.name === 'BotChat' &&
    isFocused &&
    deskReady &&
    channelReadSucceeded &&
    !channel &&
    currentChannelId === channelId;
  useEffect(() => {
    if (!needsBotDm) return;
    const controller = new AbortController();
    void store
      .prefetchMissingBotDm(currentChannelId, controller.signal)
      .catch((error) => {
        if (!controller.signal.aborted) {
          logger.crumb('Foreground bot DM will load from startup sync', error);
        }
      });
    return () => controller.abort();
  }, [needsBotDm, currentChannelId]);
  // The snapshot the list last got ready to display. A channel restored
  // beneath another screen gets ready while hidden, so this only counts as
  // shown once the reader is on the channel and this entry's snapshot is
  // taken: unreads that sync brings in meanwhile still get their own.
  const [readySnapshot, setReadySnapshot] =
    React.useState<ChannelUnreadSnapshot | null>(null);
  const snapshotRef = React.useRef(initialChannelUnreadSnapshot);
  // A layout effect, so the list's ready callback, a passive effect in a
  // child, sees the snapshot of the same commit.
  React.useLayoutEffect(() => {
    snapshotRef.current = initialChannelUnreadSnapshot;
  }, [initialChannelUnreadSnapshot]);
  const handleFirstScreenShown = useCallback(() => {
    setReadySnapshot(snapshotRef.current);
  }, []);
  if (
    isFocused &&
    unreadSnapshotIsFresh &&
    readySnapshot !== null &&
    readySnapshot === initialChannelUnreadSnapshot &&
    shownChannelId !== readySnapshot.channelId
  ) {
    setShownChannelId(readySnapshot.channelId);
  }
  useFocusEffect(
    useCallback(() => {
      let isCurrent = true;
      setUnreadSnapshotIsFresh(false);

      async function initializeChannelUnread() {
        let unread: db.ChannelUnread | null | undefined;
        try {
          unread = await store.fetchChannelUnread(currentChannelId);
        } catch (error) {
          logger.trackError('failed to initialize channel unread', error);
        }

        if (isCurrent) {
          setInitialChannelUnreadSnapshot((previous) =>
            nextChannelUnreadSnapshot(
              previous,
              { channelId: currentChannelId, unread: unread ?? null },
              { listShown: firstScreenShownRef.current }
            )
          );
          setUnreadSnapshotIsFresh(true);
        }
      }

      void initializeChannelUnread();

      return () => {
        isCurrent = false;
        setUnreadSnapshotIsFresh(false);
      };
    }, [currentChannelId])
  );

  // A channel restored beneath another screen (a relaunch that comes back
  // into a thread) mounts without focus, so the focus effect above takes no
  // snapshot and nothing loads until the reader goes back to it, who then
  // waits on a spinner. It takes one at mount instead and loads its posts
  // while hidden; marking read still waits for focus.
  const hasUnreadSnapshot =
    initialChannelUnreadSnapshot?.channelId === currentChannelId;
  useEffect(() => {
    if (isFocused || hasUnreadSnapshot) {
      return;
    }
    let isCurrent = true;
    store
      .fetchChannelUnread(currentChannelId)
      .catch((error) => {
        logger.trackError('failed to initialize channel unread', error);
        return null;
      })
      .then((unread) => {
        if (isCurrent) {
          setInitialChannelUnreadSnapshot((previous) =>
            previous?.channelId === currentChannelId
              ? previous
              : { channelId: currentChannelId, unread: unread ?? null }
          );
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [currentChannelId, hasUnreadSnapshot, isFocused]);

  // Until its first screen is on display, a channel opened with nothing
  // unread takes a new snapshot when unreads appear. A relaunch that restores
  // into a chat takes its snapshot before sync has brought in what arrived
  // while the app was closed, and opened at the end, past all of it.
  const storedChannelUnread = store.useChannelUnread(
    firstScreenShown ? null : currentChannelId
  );
  if (
    !firstScreenShown &&
    isFocused &&
    unreadSnapshotIsFresh &&
    storedChannelUnread
  ) {
    const retaken = nextChannelUnreadSnapshot(
      initialChannelUnreadSnapshot,
      { channelId: currentChannelId, unread: storedChannelUnread },
      { listShown: false }
    );
    if (retaken !== initialChannelUnreadSnapshot) {
      setInitialChannelUnreadSnapshot(retaken);
    }
  }

  // On screen, posts wait for this entry's snapshot; behind another screen,
  // the snapshot it already has is enough.
  const canLoadPosts =
    hasUnreadSnapshot && (unreadSnapshotIsFresh || !isFocused);
  const unreadDidInitialize =
    isFocused && unreadSnapshotIsFresh && hasUnreadSnapshot;
  // A new snapshot brings a new cursor scope. A kept one keeps the reader's
  // choice to jump to the newest posts, which would otherwise be undone on
  // every return to the channel.
  useEffect(() => {
    setClearedCursor(false);
  }, [initialChannelUnreadSnapshot]);
  // Retain the prior focused entry's snapshot while its replacement loads.
  // This preserves Channel-local draft state without enabling unread work
  // until the new snapshot is ready.
  const initialChannelUnread =
    initialChannelUnreadSnapshot?.channelId === currentChannelId
      ? initialChannelUnreadSnapshot.unread
      : null;

  const {
    navigateToImage,
    navigateToPost,
    navigateToRef,
    navigateToSearch,
    navigateToContextLensRuns,
    navigateToContextLensRun,
  } = useChannelNavigation({ channelId: currentChannelId });
  const { navigation, navigateToChannel } = useRootNavigation();
  // The owner's own conversation with their bot gets a way into its tasks.
  const scheduledTasks = useScheduledTasksEntry({
    forShip: channel?.type === 'dm' ? channel.id : null,
  });
  const openScheduledTasks = useOpenScheduledTasks();
  const handleGoToScheduledTasks = useCallback(
    () => openScheduledTasks({ botShip: scheduledTasks.botShip }),
    [openScheduledTasks, scheduledTasks.botShip]
  );
  const navigationRef = useRef(props.navigation);
  const isWindowNarrow = useIsWindowNarrow();
  const [inviteSheetGroup, setInviteSheetGroup] = useState<string | null>(null);

  const { performGroupAction } = useGroupActions();

  const unreadCursor =
    channel &&
    initialChannelUnread &&
    (initialChannelUnread.countWithoutThreads ?? 0) > 0
      ? initialChannelUnread.firstUnreadPostId
      : undefined;
  // Channel navigation establishes a new cursor scope.
  useEffect(() => {
    setClearedCursor(false);
  }, [currentChannelId]);

  // A newly selected post establishes a new cursor scope. Clearing an existing
  // selection below must not immediately restore the cursor we just retired.
  useEffect(() => {
    if (selectedPostId) {
      setClearedCursor(false);
    }
  }, [selectedPostId]);

  const handleScrollToBottom = useCallback(() => {
    setClearedCursor(true);
    if (selectedPostId) {
      props.navigation.setParams({ selectedPostId: undefined });
    }
  }, [props.navigation, selectedPostId]);

  const channelConfiguration = useMemo(
    () => configurationFromChannel(channel),
    [channel]
  );
  const { data: showDeleteMarkers = false } = store.useShowDeleteMarkers();
  const includeDeletedPosts =
    channelConfiguration?.includeDeletedPosts && showDeleteMarkers;
  const requestedCursor = postCursorFor(
    currentChannelId,
    selectedPostId,
    unreadCursor
  );
  const { data: cursorPost } = store.usePostWithRelations(
    requestedCursor ? { id: requestedCursor } : null
  );
  const cursorPostIsHidden = Boolean(
    requestedCursor && !includeDeletedPosts && cursorPost?.isDeleted
  );
  const cursor = cursorPostIsHidden ? undefined : requestedCursor;

  useEffect(() => {
    if (cursorPostIsHidden) {
      setClearedCursor(true);
      if (selectedPostId) {
        props.navigation.setParams({ selectedPostId: undefined });
      }
    }
  }, [cursorPostIsHidden, props.navigation, selectedPostId]);

  useEffect(() => {
    if (channel?.id) {
      logger.sensitiveCrumb(`channelId: ${channel?.id}`, `cursor: ${cursor}`);
    }
  }, [channel?.id, cursor]);

  const isWideWebChat =
    Platform.OS === 'web' &&
    !isWindowNarrow &&
    !!channel &&
    isChatChannel(channel);
  const {
    posts,
    query: postsQuery,
    hasCachedInitialPage,
    loadNewer,
    loadOlder,
    isLoading: isLoadingPosts,
  } = store.useChannelPosts({
    enabled: canLoadPosts && !!channel && !postsQueryNeverRuns,
    channelId: currentChannelId,
    count: 30,
    filterDeleted: !includeDeletedPosts,
    ...(cursor && !clearedCursor
      ? {
          mode: 'around',
          cursorPostId: cursor,
          firstPageCount: 30,
        }
      : {
          mode: 'newest',
          // Mount just over a screen of short rows. The ship still supplies
          // the rest of the history page in one trip.
          firstPageCount: isWideWebChat ? 36 : 50,
          prefetchFirstPage: isWideWebChat,
        }),
  });

  useRecoverCursorJump({
    channelId: currentChannelId,
    selectedPostId,
    clearedCursor,
    isFocused,
    isLoading: isLoadingPosts,
    isFetching: postsQuery.isFetching,
    error: postsQuery.error,
    onRecover: handleScrollToBottom,
  });

  const oldestPage = postsQuery.data?.pages.at(-1);
  const oldestPageHasOnlyDeletedPosts = Boolean(
    !includeDeletedPosts &&
    oldestPage?.posts.length &&
    oldestPage.posts.every((post) => post.isDeleted)
  );

  useEffect(() => {
    // This recovers a failed around-cursor query by issuing a newest query.
    // Successful queries that temporarily omit the anchor recover in PostList.
    if (
      unreadCursor &&
      !selectedPostId &&
      !clearedCursor &&
      postsQuery.isError &&
      !isLoadingPosts
    ) {
      logger.log('unread cursor failed; falling back to newest posts', {
        channelId: currentChannelId,
        unreadCursor,
      });
      setClearedCursor(true);
    }
  }, [
    clearedCursor,
    currentChannelId,
    isLoadingPosts,
    postsQuery.isError,
    selectedPostId,
    unreadCursor,
  ]);

  const usesCursor = Boolean(cursor && !clearedCursor);
  const postsBeforeAnchor = useMemo(
    () => countPostsBeforeAnchor(posts, usesCursor ? cursor : null),
    [cursor, posts, usesCursor]
  );

  useEffect(() => {
    // Make sure the initial page can fill the screen, above the post it opens
    // on too; otherwise the visual start boundary may never move far enough to
    // request another older page. Likewise, keep going when a page contains
    // only hidden delete markers, since adding no visible rows will not
    // retrigger the boundary callback.
    if (
      shouldAutoLoadOlderPosts({
        isFetching: postsQuery.isFetching,
        isError: postsQuery.isError,
        hasNextPage: postsQuery.hasNextPage,
        unreadDidInitialize: canLoadPosts,
        postCount: posts?.length,
        minimumPostCount: ENOUGH_POSTS_TO_FILL_SCREEN,
        postsBeforeAnchor,
        minimumPostsBeforeAnchor: ENOUGH_POSTS_BEFORE_ANCHOR,
        oldestPageHasOnlyDeletedPosts,
      })
    ) {
      loadOlder();
    }
  }, [
    loadOlder,
    oldestPageHasOnlyDeletedPosts,
    posts,
    postsBeforeAnchor,
    postsQuery,
    canLoadPosts,
  ]);

  const isInitialFillPending = useInitialPostFill({
    scopeKey: `${currentChannelId}:${usesCursor ? cursor : 'newest'}`,
    // A cached preview has no page boundaries. Start the fill timeout only
    // once the first real read returns, including when it returns no rows.
    postCount: postsQueryNeverRuns
      ? 0
      : postsQuery.data && !postsQuery.isPlaceholderData
        ? (posts?.length ?? null)
        : null,
    postsBeforeAnchor,
    hasOlderPosts: postsQuery.hasNextPage,
    hasError: postsQuery.isError,
  });

  const filteredPosts = useMemo(
    () => (includeDeletedPosts ? posts : posts?.filter((p) => !p.isDeleted)),
    [posts, includeDeletedPosts]
  );
  const isIosChat =
    Platform.OS === 'ios' && !!channel && isChatChannel(channel);
  const canPreviewCachedPage =
    isIosChat && hasCachedInitialPage && hasUnreadSnapshot;
  // A cursor needs both sides of its anchor before it can be positioned.
  const showingPreview = Boolean(
    isInitialFillPending &&
    !usesCursor &&
    (isWideWebChat || canPreviewCachedPage) &&
    postsQuery.data &&
    !postsQuery.hasPreviousPage &&
    filteredPosts?.length
  );
  const showingCachedWebPage =
    isWideWebChat && hasCachedInitialPage && showingPreview && !selectedPostId;
  const agentGroupSetupActive = useMemo(() => {
    return isAgentGroupSetupActive(
      filteredPosts,
      currentUserId,
      agentShipId,
      Boolean(agentOnboarding.marker)
    );
  }, [agentOnboarding.marker, agentShipId, currentUserId, filteredPosts]);

  const pendingThinkingLabel = useAgentOnboardingFirstEntry({
    agentShipId,
    awaitingFirstEntry: agentOnboarding.awaitingFirstEntry,
    channelId: currentChannelId,
    groupId: onboardingGroupId,
    isFocused,
    notebookNest: agentOnboarding.marker?.provision?.notebookNest,
    posts: filteredPosts,
    provisionId: agentOnboarding.marker?.provision?.provisionId,
    provisionAcknowledgedAt: agentOnboarding.marker?.provisionAcknowledgedAt,
  });

  usePushNotifTapTelemetry({
    channelId: currentChannelId,
    posts: postsQuery.isPlaceholderData ? null : filteredPosts,
    pageHeadSequenceNum: postsQuery.data?.pages[0]?.posts[0]?.sequenceNum,
    isFocused,
    cursorPostId: cursor || null,
    channelMode: cursor && !clearedCursor ? 'around' : 'newest',
  });

  const handleDeletePost = useCallback(
    async (post: db.Post) => {
      if (!channel) {
        throw new Error('Tried to delete message before channel loaded');
      }
      await store.deleteFailedPost({
        post,
      });
    },
    [channel]
  );

  const handleRetrySend = useCallback(
    async (post: db.Post) => {
      if (!channel) {
        throw new Error('Tried to retry send before channel loaded');
      }

      if (post.deliveryStatus === 'failed') {
        await store.retrySendPost({
          isWeb: Platform.OS === 'web',
          channel,
          post,
        });
      }

      if (post.editStatus === 'failed' && post.lastEditContent) {
        const postFromDb = await db.getPost({ postId: post.id });
        let metadata: db.PostMetadata | undefined;
        if (post.lastEditTitle) {
          metadata = {
            title: post.lastEditTitle ?? undefined,
          };
        }

        if (post.lastEditImage) {
          metadata = {
            ...metadata,
            image: post.lastEditImage ?? undefined,
          };
        }

        await store.editPost({
          post,
          content: JSON.parse(postFromDb?.lastEditContent as string) as Story,
          parentId: post.parentId ?? undefined,
          metadata,
        });
      }

      if (post.deleteStatus === 'failed') {
        await store.deletePost({
          post,
        });
      }
    },
    [channel]
  );

  const chatOptionsNavProps = useChatSettingsNavigation();
  const usesRootStack = useUsesRootStack();
  const [projectPanelOpen, setProjectPanelOpen] = React.useState(false);
  // A channel picked in the panel, until the panel has slid away. It stays as
  // it was over the channel it was picked from, so its rows don't move.
  const [panelPick, setPanelPick] = React.useState<{
    to: string;
    from: string;
  } | null>(null);
  // Opening the panel again ends a pick that is still sliding out.
  const handlePanelOpenChange = useCallback((open: boolean) => {
    if (open) {
      setPanelPick(null);
    }
    setProjectPanelOpen(open);
  }, []);
  const openProjectPanel = useCallback(() => {
    if (usesProjectPanelDrawer) {
      handlePanelOpenChange(true);
    } else if (groupId) {
      navigation.navigate('ProjectPanel', {
        groupId,
        channelId: currentChannelId,
      });
    }
  }, [currentChannelId, groupId, handlePanelOpenChange, navigation]);
  const handlePressProjectPin = useCallback(
    (pinned: db.Channel) => {
      if (Platform.OS === 'ios') void store.prefetchChannel(pinned.id);
      if (isTabRoot) {
        navigation.navigate('Channel', {
          channelId: pinned.id,
          groupId: pinned.groupId ?? undefined,
        });
      } else if (usesRootStack) {
        // Push rather than navigate: this screen is the same route, and
        // navigating would change its channel instead of covering it.
        navigationRef.current.push('Channel', {
          channelId: pinned.id,
          groupId: pinned.groupId ?? undefined,
        });
      } else {
        navigateToChannel(pinned);
      }
    },
    [isTabRoot, navigateToChannel, navigation, usesRootStack]
  );
  const { onPressManageChannels } = chatOptionsNavProps;
  const handleAddProjectChannel = useCallback(() => {
    if (!groupId) {
      return;
    }
    if (!usesRootStack) {
      onPressManageChannels(groupId);
      return;
    }
    navigationRef.current.navigate('GroupSettings', {
      state: {
        routes: [
          { name: 'ManageChannels', params: { groupId, createChannel: true } },
        ],
        index: 0,
      },
    });
  }, [groupId, onPressManageChannels, usesRootStack]);
  const project = useChannelProject({
    channel,
    group,
    onPressAddChannel: handleAddProjectChannel,
    // Wide web lists a workspace's channels in its sidebar.
    onPressPanel: usesRootStack ? openProjectPanel : undefined,
    onPressPin: handlePressProjectPin,
  });
  const isProjectMainChat = project?.isMainChat ?? false;

  const handleChatDetailsPressed = useCallback(() => {
    const groupId = channel?.groupId ?? group?.id;
    if (!groupId) return;

    const isSingleChannelGroup = group?.channels?.length === 1;
    // Channels that stand for their group show group details; the rest of a
    // multi-channel group show channel details
    if (isSingleChannelGroup || isProjectMainChat) {
      navigationRef.current.navigate('ChatDetails', {
        chatType: 'group',
        chatId: groupId,
        groupId,
      });
    } else if (channel) {
      navigationRef.current.navigate('ChatDetails', {
        chatType: 'channel',
        chatId: channel.id,
        groupId,
      });
    }
  }, [channel, group, isProjectMainChat, navigationRef]);

  const handleGoToDm = useCallback(
    async (participants: string[]) => {
      const dmChannel = await store.upsertDmChannel({
        participants,
      });
      if (isTabRoot) {
        navigation.navigate('DM', { channelId: dmChannel.id });
        return;
      }
      navigationRef.current.push('DM', { channelId: dmChannel.id });
    },
    [isTabRoot, navigation, navigationRef]
  );

  // The one place that decides whether this channel can be read now: its
  // unread snapshot is taken (so the divider holds), it exists on the ship,
  // and it keeps unread state at all.
  const shouldMarkRead =
    unreadDidInitialize &&
    !!channel &&
    !channel.isPendingChannel &&
    channelTracksUnreads;
  const channelIdForRead = channel?.id;
  const groupIdForRead = channel?.groupId ?? undefined;
  const handleMarkRead = useCallback(() => {
    if (!channelIdForRead) return;
    store.markChannelRead({ id: channelIdForRead, groupId: groupIdForRead });
  }, [channelIdForRead, groupIdForRead]);

  const handlePressInvite = useCallback(
    (groupId: string) => {
      if (isWindowNarrow) {
        // Mobile: Use navigation to screen
        navigation.navigate('InviteUsers', { groupId });
      } else {
        // Desktop: Use sheet
        setInviteSheetGroup(groupId);
      }
    },
    [isWindowNarrow, navigation]
  );

  const handleGoToUserProfile = useCallback(
    (userId: string) => {
      navigationRef.current.navigate('UserProfile', {
        userId,
        groupId,
        channelId: currentChannelId,
      });
    },
    [navigationRef, groupId, currentChannelId]
  );

  const handleGoToGroupSettings = useCallback(() => {
    if (group) {
      navigationRef.current.navigate('GroupSettings', {
        state: {
          routes: [{ name: 'GroupMembers', params: { groupId: group.id } }],
          index: 0,
        },
      });
    }
  }, [group, navigationRef]);

  const initialChat = useMemo(
    () =>
      ({
        type: 'channel',
        id: currentChannelId,
        // `routeGroupId` is the fallback for a channel whose row has not
        // caught up yet, right after its group is created. The bot DM is the
        // one route that carries a group it does not belong to -- onboarding
        // puts the workspace there so the lock can find it -- so the fallback
        // has to skip it. Otherwise ChatOptionsProvider loads that group and
        // gives the DM channel and group settings, and keeps them after
        // onboarding ends, because the tab route holds on to its params.
        groupId:
          (isTabRoot ? undefined : routeGroupId) ??
          channel?.groupId ??
          undefined,
      }) as const,
    [currentChannelId, isTabRoot, routeGroupId, channel?.groupId]
  );

  // With the panel open, a rightward swipe closes it rather than leaving.
  useEffect(() => {
    if (isTabRoot || !usesProjectPanelDrawer) return;
    navigation.setOptions({ gestureEnabled: !projectPanelOpen });
  }, [isTabRoot, navigation, projectPanelOpen]);
  const closeProjectPanel = useCallback(() => setProjectPanelOpen(false), []);
  // Wide web can display the cached page while focus reads SQLite. Leave the
  // posts query and read receipts gated on the real snapshot.
  const isChannelReady =
    !!channel &&
    (hasUnreadSnapshot ||
      (showingCachedWebPage && cachedReadSnapshot(currentChannelId) !== null));
  // The one writer of this screen's native header: the channel's header and
  // the panel over it declare what they want, and the panel's layout follows
  // the header that is actually installed.
  const { host: nativeHeaderHost, mode: nativeHeaderMode } =
    useNativeHeaderHost(navigation);
  const { top: topSafeArea } = useSafeAreaInsets();
  const reportedHeaderHeight = React.useContext(HeaderHeightContext) ?? 0;
  const panelTopInset =
    nativeHeaderMode === 'transparent'
      ? floatingHeaderHeight(
          // Not reported yet where the channel before had no native header.
          Math.max(reportedHeaderHeight, topSafeArea + MIN_HEADER_HEIGHT)
        )
      : 0;
  const handleSelectPanelChannel = useCallback(
    (picked: db.Channel) => {
      const params = {
        channelId: picked.id,
        groupId: picked.groupId ?? undefined,
      };
      if (isTabRoot) {
        // The main chat stays the tab; the channel goes over it, and the panel
        // closes once it is covered.
        navigation.navigate('Channel', params);
        setTimeout(closeProjectPanel, PANEL_COVERED_MS);
        return;
      }
      // Like a sidebar: the chat under the panel becomes the one picked.
      setPanelPick({ to: picked.id, from: currentChannelId });
      navigation.setParams({
        ...params,
        selectedPostId: undefined,
        startDraft: undefined,
      });
    },
    [closeProjectPanel, currentChannelId, isTabRoot, navigation]
  );
  // Drawing a channel holds up the slide that would reveal it, so the panel
  // waits for it, though not forever.
  const isPickReady = isChannelReady && currentChannelId === panelPick?.to;
  useEffect(() => {
    if (!panelPick) return;
    const timer = setTimeout(
      closeProjectPanel,
      isPickReady ? PANEL_PICK_DRAWN_MS : PANEL_PICK_TIMEOUT_MS
    );
    return () => clearTimeout(timer);
  }, [closeProjectPanel, isPickReady, panelPick]);
  useEffect(() => {
    if (projectPanelOpen || !panelPick) return;
    const timer = setTimeout(() => setPanelPick(null), PANEL_COVERED_MS);
    return () => clearTimeout(timer);
  }, [panelPick, projectPanelOpen]);

  // Route and group outlast the channel row, which is briefly missing after
  // another channel is picked.
  const panelGroupId = groupId ?? (isTabRoot ? undefined : routeGroupId);
  const panelBottomInset = useTopLevelTabBarClearance();
  const renderProjectPanel = () =>
    panelGroupId ? (
      <InlineScreenHeaderProvider value={nativeHeaderMode === 'hidden'}>
        <ProjectPanelContent
          groupId={panelGroupId}
          channelId={panelPick?.from ?? currentChannelId}
          selectedChannelId={panelPick?.to ?? currentChannelId}
          navigation={navigation}
          onBack={closeProjectPanel}
          onSelectChannel={handleSelectPanelChannel}
          ownsHeader={projectPanelOpen}
          topInset={panelTopInset}
          bottomInset={panelBottomInset}
        />
      </InlineScreenHeaderProvider>
    ) : null;

  const withProjectPanel = (content: React.ReactNode) => (
    <NativeHeaderHostProvider value={nativeHeaderHost}>
      {usesProjectPanelDrawer && usesRootStack ? (
        <ProjectPanelDrawer
          enabled={!!project?.panel}
          open={projectPanelOpen}
          onOpenChange={handlePanelOpenChange}
          renderPanel={renderProjectPanel}
        >
          {content}
        </ProjectPanelDrawer>
      ) : (
        content
      )}
    </NativeHeaderHostProvider>
  );

  const holdPosts =
    !isChannelReady || (isInitialFillPending && !showingPreview);
  if (!channel || !canRead || (!isChannelReady && !isIosChat)) {
    return withProjectPanel(
      <>
        {channel?.groupId ? (
          <ChannelLoadingHeader
            channel={channel}
            group={group}
            goBack={
              isWindowNarrow && !isTabRoot
                ? navigationRef.current.goBack
                : undefined
            }
            goToChatDetails={canRead ? handleChatDetailsPressed : undefined}
            goToSearch={navigateToSearch}
            goToScheduledTasks={
              scheduledTasks.visible ? handleGoToScheduledTasks : undefined
            }
            isProjectMainChat={isProjectMainChat}
            projectPanel={project?.panel}
          />
        ) : null}
        {channel && !canRead && !groupIsLoading ? (
          <ReadOnlyNotice type={group ? 'no-longer-read' : 'group-deleted'} />
        ) : Platform.OS === 'ios' ? (
          <ConversationSkeleton fullScreen={!channel?.groupId} />
        ) : (
          <View
            flex={1}
            alignItems="center"
            justifyContent="center"
            testID="ConversationLoading"
            accessibilityRole="progressbar"
            accessibilityLabel="Loading conversation"
          >
            <LoadingSpinner />
          </View>
        )}
      </>
    );
  }

  return withProjectPanel(
    <ChatOptionsProvider
      initialChat={initialChat}
      parentGroupId={channel.groupId ?? undefined}
      {...chatOptionsNavProps}
      onPressInvite={handlePressInvite}
    >
      <ScopedAttachmentProvider key={currentChannelId} id={currentChannelId}>
        <EditingAttachmentProvider postId={editingPost?.id}>
          <Channel
            key={currentChannelId}
            channel={channel}
            initialChannelUnread={
              clearedCursor || cursorPostIsHidden
                ? undefined
                : initialChannelUnread
            }
            showingPreview={showingPreview}
            onFirstScreenShown={
              showingPreview ? undefined : handleFirstScreenShown
            }
            isLoadingPosts={
              isLoadingPosts ||
              (isIosChat || showingCachedWebPage
                ? holdPosts
                : isInitialFillPending)
            }
            showConversationSkeleton={
              isIosChat &&
              !canPreviewCachedPage &&
              !firstScreenShown &&
              !postsQueryNeverRuns &&
              !postsQuery.isError &&
              (holdPosts || !!filteredPosts?.length) &&
              !usesCursor
            }
            loadPostsError={postsQuery.error}
            hasNewerPosts={postsQuery.hasPreviousPage}
            // An older page that failed may never arrive.
            hasOlderPosts={postsQuery.hasNextPage && !postsQuery.isError}
            group={group}
            groupIsLoading={groupIsLoading}
            posts={holdPosts ? null : (filteredPosts ?? null)}
            selectedPostId={
              clearedCursor || cursorPostIsHidden ? undefined : selectedPostId
            }
            goBack={navigationRef.current.goBack}
            isTopLevelTab={isTabRoot}
            isCovered={projectPanelOpen}
            suppressEmptyState={agentGroupSetupActive}
            suppressAnimatedSendScroll={agentGroupSetupActive}
            pendingThinkingLabel={pendingThinkingLabel}
            goToPost={navigateToPost}
            goToMediaViewer={navigateToImage}
            goToChatDetails={handleChatDetailsPressed}
            goToSearch={navigateToSearch}
            goToScheduledTasks={
              scheduledTasks.visible ? handleGoToScheduledTasks : undefined
            }
            goToContextLensRuns={navigateToContextLensRuns}
            goToContextLensRun={navigateToContextLensRun}
            goToDm={handleGoToDm}
            goToUserProfile={handleGoToUserProfile}
            goToGroupSettings={handleGoToGroupSettings}
            onLoadNewerPosts={loadNewer}
            // While the screen is filling, its auto-load effect owns paging.
            // A single preview row is always inside the top boundary.
            onLoadOlderPosts={showingPreview ? undefined : loadOlder}
            onPressRef={navigateToRef}
            markRead={handleMarkRead}
            shouldMarkRead={shouldMarkRead}
            onGroupAction={performGroupAction}
            storeDraft={storeDraft}
            clearDraft={clearDraft}
            getDraft={getDraft}
            editingPost={editingPost}
            onPressDelete={handleDeletePost}
            onPressRetrySend={handleRetrySend}
            onPressRetryLoad={postsQuery.refetch}
            setEditingPost={setEditingPost}
            negotiationMatch={negotiationStatus.matchedOrPending}
            startDraft={startDraft}
            onPressScrollToBottom={handleScrollToBottom}
            project={project}
            contentMaxWidth={
              props.contentMaxWidth ??
              // A workspace's chats on wide web; DMs have types of their own.
              (Platform.OS === 'web' &&
              !isWindowNarrow &&
              channel.type === 'chat'
                ? DESKTOP_CHAT_MAX_WIDTH
                : undefined)
            }
          />
        </EditingAttachmentProvider>
      </ScopedAttachmentProvider>
      {!isWindowNarrow && (
        <InviteUsersSheet
          open={inviteSheetGroup !== null}
          onOpenChange={(open) => {
            if (!open) {
              setInviteSheetGroup(null);
            }
          }}
          groupId={inviteSheetGroup ?? undefined}
          onInviteComplete={() => setInviteSheetGroup(null)}
        />
      )}
    </ChatOptionsProvider>
  );
}
