import {
  ChannelAction,
  PostCollectionLayoutType,
  configurationFromChannel,
  createDevLogger,
  layoutForType,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import {
  DESKTOP_SIDEBAR_WIDTH,
  DESKTOP_TOPLEVEL_SIDEBAR_WIDTH,
  LoadingSpinner,
  Modal,
  useIsWindowNarrow,
} from '@tloncorp/ui';
import { isEqual } from 'lodash';
import React, {
  ComponentPropsWithoutRef,
  PropsWithChildren,
  ReactElement,
  RefObject,
  createRef,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  LayoutChangeEvent,
  ListRenderItem,
  Platform,
  View as RNView,
  type ViewInstance,
  StyleProp,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, getTokens, styled, useStyle, useTheme } from 'tamagui';

import { useLivePost } from '../../../hooks/useLivePost';
import { useCanWrite } from '../../utils/channelUtils';
import { useCurrentUserId } from '../../contexts/appDataContext';
import type {
  A2UIActionCompletion,
  RenderItemType,
} from '../../contexts/componentsKits';
import { useSetConversationScrollToBottomControl } from '../../contexts/scroll';
import useOnEmojiSelect from '../../hooks/useOnEmojiSelect';
import { ChatMessageActions } from '../ChatMessage/ChatMessageActions/Component';
import { RememberGroupAgent } from '../ChatMessage/StaticChatMessage';
import { ViewReactionsSheet } from '../ChatMessage/ViewReactionsSheet';
import { getA2UIActionCompletions } from '../ChatMessage/a2uiActionCompletion';
import { EmojiPickerSheet } from '../Emoji';
import { supportsLiquidGlass } from '../GlassSurface';
import { ConversationScrollToBottomButton } from '../conversationScrollChrome';
import { ChannelDivider } from './ChannelDivider';
import { getHeldBackPost, getPostRowPlacement } from './postRowPlacement';
import {
  useConversationBottomInset,
  useConversationComposerLayout,
  useConversationKeyboardLiftStyle,
} from './ConversationLayout';
import { ContextLensRunSheet } from './ContextLens/ContextLensRunSheet';
import {
  ConversationContentInsets,
  PostList,
  PostListMethods,
  PostWithNeighbors,
} from './PostList';
import { ScrollDiagnosticsTimecode } from './PostList/ScrollDiagnosticsTimecode';
import { getPostListScopeKey } from './PostList/postListInitialization';
import { usesConversationPostList } from './PostList/shared';
import { isScrollDiagnosticsTimecodeEnabled } from './PostList/scrollDiagnostics';
import {
  useScrollDiagnosticsRow,
  useScrollDiagnosticsScope,
} from './PostList/useScrollDiagnosticsScope';
import { isVisibleChannelPost } from './postVisibility';
import {
  NativePostList,
  isNativeMessageListAvailable,
} from './NativeMessageList';
import type { ScrollAnchor } from './scrollerTypes';

const logger = createDevLogger('scroller', false);

export type { ScrollAnchor } from './scrollerTypes';

/**
 * This scroller makes some assumptions you should not break!
 * - Posts and unread state should be be loaded before the scroller is rendered
 * - Posts should be supplied in their visual top-to-bottom order
 * - If we're scrolling to an anchor, that anchor should be in the first page of posts
 */
const Scroller = forwardRef(
  (
    {
      anchor,
      showDividers = true,
      anchorToEnd,
      renderItem,
      renderEmptyComponent,
      posts,
      channel,
      collectionLayoutType,
      firstUnreadId,
      unreadCount,
      onStartReached,
      onEndReached,
      onPressPost,
      onPressImage,
      onPressReplies,
      showReplies = true,
      editingPost,
      setEditingPost,
      onPressRetry,
      onPressDelete,
      hasNewerPosts,
      hasOlderPosts,
      activeMessage,
      setActiveMessage,
      isLoading,
      onPressScrollToBottom,
      listHeaderComponent,
      listBottomComponent,
      itemsBeforePost,
      highlightPostId,
      onGoToBotRun,
      onOpenContextLens,
      contextLensSelectedPostId,
      contentInsets = { top: 0, bottom: 0 },
      contentMaxWidth,
      onReadyToDisplay,
    }: {
      anchor?: ScrollAnchor | null;
      showDividers?: boolean;
      anchorToEnd: boolean;
      renderItem: RenderItemType;
      renderEmptyComponent?: () => ReactElement;
      posts: db.Post[] | null;
      channel: db.Channel;
      collectionLayoutType: PostCollectionLayoutType;
      firstUnreadId?: string | null;
      unreadCount?: number | null;
      onStartReached?: () => void;
      onEndReached?: () => void;
      onPressPost?: (post: db.Post) => void;
      onPressImage?: (post: db.Post, imageUri?: string) => void;
      onPressReplies?: (post: db.Post) => void;
      showReplies?: boolean;
      editingPost?: db.Post;
      setEditingPost?: (post: db.Post | undefined) => void;
      onPressRetry?: (post: db.Post) => Promise<void>;
      onPressDelete: (post: db.Post) => void;
      hasNewerPosts?: boolean;
      activeMessage: db.Post | null;
      setActiveMessage: (post: db.Post | null) => void;
      ref?: RefObject<{
        scrollToPost: (params: {
          postId: string;
          animated?: boolean;
          viewPosition?: number;
        }) => void;
      }>;
      isLoading?: boolean;
      // Unused
      hasOlderPosts?: boolean;
      onPressScrollToBottom?: () => void;
      listHeaderComponent?: React.ReactElement;
      listBottomComponent?: React.ReactElement;
      /**
       * Content drawn above a post, by post id, such as activity lines:
       * `element` under the post's day or unread divider, `aboveDivider` over
       * it. `key` changes whenever either does.
       */
      itemsBeforePost?: Map<
        string,
        {
          key: string;
          element: ReactElement | null;
          aboveDivider: ReactElement | null;
        }
      >;
      highlightPostId?: string | null;
      onGoToBotRun?: (params: { botShip: string; lensId: string }) => void;
      onOpenContextLens?: (post: db.Post) => void;
      contextLensSelectedPostId?: string | null;
      contentInsets?: ConversationContentInsets;
      contentMaxWidth?: number;
      /** Called each time the list has positioned its posts and shows them. */
      onReadyToDisplay?: () => void;
    },
    ref
  ) => {
    const collectionLayout = useMemo(
      () => layoutForType(collectionLayoutType),
      [collectionLayoutType]
    );
    const currentUserId = useCurrentUserId();
    const { data: group } = store.useGroup({ id: channel.groupId ?? '' });
    const collectionConfig = useMemo(
      () => configurationFromChannel(channel),
      [channel]
    );
    const { width } = useWindowDimensions();
    const isWindowNarrow = useIsWindowNarrow();
    const setScrollToBottomControl = useSetConversationScrollToBottomControl();
    const availableSpace = useMemo(() => {
      const sidebarsTotalWidth = isWindowNarrow
        ? 0
        : DESKTOP_TOPLEVEL_SIDEBAR_WIDTH + DESKTOP_SIDEBAR_WIDTH;
      return Math.floor(
        width - sidebarsTotalWidth - 2 * getTokens().space.m.val
      );
    }, [width]);

    const columns = useMemo(() => {
      const gap = getTokens().space.l.val;
      return collectionLayout.columnCount === 1
        ? 1
        : Math.max(2, Math.floor((availableSpace + gap) / (250 + gap)));
    }, [availableSpace, collectionLayout.columnCount]);

    const itemWidth = useMemo(() => {
      const totalGap = (columns - 1) * getTokens().space.l.val;
      return Math.floor((availableSpace - totalGap) / columns);
    }, [availableSpace, columns]);

    const [hasPressedGoToBottom, setHasPressedGoToBottom] = useState(false);
    // A jump to the newest messages keeps the posts it started from while
    // the channel loads the newest, which it shows as no posts at all, so the
    // native list stays up and its rows can leave on screen.
    const [jumpFrom, setJumpFrom] = useState<db.Post[] | null>(null);
    const [viewReactionsPost, setViewReactionsPost] = useState<null | db.Post>(
      null
    );
    const [viewBotRunPost, setViewBotRunPost] = useState<null | db.Post>(null);
    const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);

    const handlePressBotRun = useCallback(
      (post: db.Post) => {
        if (onOpenContextLens) {
          onOpenContextLens(post);
          return;
        }
        setViewBotRunPost(post);
      },
      [onOpenContextLens]
    );

    const listRef = useRef<PostListMethods>(null);

    useImperativeHandle(ref, () => ({
      scrollToPost: (params: {
        postId: string;
        animated?: boolean;
        viewPosition?: number;
      }) => listRef.current?.scrollToPost(params),
      scrollToStart: (params: { animated?: boolean }) =>
        listRef.current?.scrollToStart(params),
      scrollToEnd: (params: { animated?: boolean }) =>
        listRef.current?.scrollToEnd(params),
    }));

    const pressedGoToBottom = useCallback(() => {
      setHasPressedGoToBottom(true);
      // Started before the newest messages are asked for, so the rows on
      // screen can leave as they go.
      if (hasNewerPosts && posts?.length && listRef.current?.jumpToNewest) {
        setJumpFrom(posts);
        listRef.current.jumpToNewest();
        onPressScrollToBottom?.();
        return;
      }
      onPressScrollToBottom?.();

      if (listRef.current && !isLoading) {
        requestAnimationFrame(() => {
          listRef.current?.scrollToEnd({ animated: true });
        });
      }
    }, [hasNewerPosts, isLoading, onPressScrollToBottom, posts]);

    const activeMessageRefs = useRef<
      Record<string, RefObject<ViewInstance | null>>
    >({});

    const handleSetActive = useCallback((active: db.Post) => {
      if (active.type !== 'notice') {
        activeMessageRefs.current[active.id] = createRef();
        setActiveMessage(active);
      }
    }, []);

    const handlePostLongPressed = useCallback(
      (post: db.Post) => {
        handleSetActive(post);
      },
      [handleSetActive]
    );

    const { value: debugMessageJson } = db.debugMessageJson.useStorageItem();

    const theme = useTheme();

    const shownSourcePosts = posts ?? jumpFrom;
    const visiblePosts = useMemo(
      () =>
        shownSourcePosts?.filter((post) =>
          isVisibleChannelPost(
            post,
            currentUserId,
            channel.id,
            group?.hostUserId
          )
        ),
      [channel.id, currentUserId, group?.hostUserId, shownSourcePosts]
    );

    const heldBackPost =
      Platform.OS !== 'web' &&
      usesConversationPostList({ collectionLayoutType })
        ? getHeldBackPost({
            posts: visiblePosts,
            hasOlderPosts,
            anchorPostId: anchor?.postId,
            firstUnreadId,
          })
        : null;
    const shownPosts = useMemo(
      () => (heldBackPost ? visiblePosts?.slice(1) : visiblePosts),
      [heldBackPost, visiblePosts]
    );

    const postsWithNeighbors: PostWithNeighbors[] | undefined = useMemo(
      () =>
        shownPosts?.map((post, postIndex, posts) => {
          return {
            post,
            previous: postIndex > 0 ? posts[postIndex - 1] : heldBackPost,
            next: postIndex + 1 < posts.length ? posts[postIndex + 1] : null,
          };
        }),
      [heldBackPost, shownPosts]
    );
    const a2uiActionCompletions = useMemo(
      () =>
        getA2UIActionCompletions(shownPosts ?? [], currentUserId, !anchorToEnd),
      [anchorToEnd, currentUserId, shownPosts]
    );

    // Chats, DMs and threads are drawn by the native message list where it
    // exists, but not where the list has a header (a gallery or notebook
    // post's page).
    const usesNativeList =
      isNativeMessageListAvailable &&
      collectionLayoutType === 'compact-list-bottom-to-top' &&
      !listHeaderComponent;
    const canWrite = useCanWrite(channel, currentUserId);
    const nativeKeyboardOpenedOffset = useConversationBottomInset();
    // The posts a row shows selected, as renderItem below decides it.
    const nativeHighlightPostIds = useMemo(
      () =>
        [
          anchor?.type === 'selected' ? anchor.postId : null,
          highlightPostId,
          contextLensSelectedPostId,
        ].filter((id): id is string => id != null),
      [anchor, highlightPostId, contextLensSelectedPostId]
    );
    const nativePostActionIds = useMemo(
      () => ChannelAction.channelActionIdsFor({ channel, canWrite }),
      [canWrite, channel]
    );
    const nativeActionCompletions = useMemo(
      () =>
        new Map(
          (shownPosts ?? []).map((post, index) => [
            post.id,
            a2uiActionCompletions[index],
          ])
        ),
      [a2uiActionCompletions, shownPosts]
    );

    const style = useMemo(() => {
      return {
        backgroundColor: theme.background.val,
      };
    }, [theme.background.val]);

    const listRenderItem = useCallback(
      ({
        item: { post, previous, next: _next, ...rest },
        index,
      }: {
        item: PostWithNeighbors;
        index: number;
      }) => {
        const before = itemsBeforePost?.get(post.id);
        const {
          isFirstPostOfDay,
          isFirstPostOfBlock,
          isFirstUnread,
          showAuthor,
        } = getPostRowPlacement({
          post,
          previous,
          firstUnreadId,
          anchorPostId: anchor?.postId,
          hasContentBefore: before != null,
        });
        const isSelected =
          (anchor?.type === 'selected' && anchor.postId === post.id) ||
          highlightPostId === post.id ||
          contextLensSelectedPostId === post.id;
        const a2uiActionCompletion = a2uiActionCompletions[index];

        return (
          <ScrollerItem
            item={post}
            index={index}
            isSelected={isSelected}
            showUnreadDivider={showDividers && isFirstUnread}
            showDayDivider={showDividers && isFirstPostOfDay}
            beforeContent={before?.element}
            aboveDividerContent={before?.aboveDivider}
            beforeContentKey={before?.key}
            showAuthor={showAuthor}
            isFirstPostOfBlock={isFirstPostOfBlock}
            displayDebugMode={debugMessageJson}
            Component={renderItem}
            unreadCount={unreadCount}
            setViewReactionsPost={setViewReactionsPost}
            onPressBotRun={handlePressBotRun}
            onPressRetry={onPressRetry}
            onPressDelete={onPressDelete}
            showReplies={showReplies}
            onPressImage={onPressImage}
            onPressReplies={onPressReplies}
            onPressPost={onPressPost}
            onLongPressPost={handlePostLongPressed}
            onShowEmojiPicker={(livePost) => {
              setActiveMessage(livePost);
              setEmojiPickerOpen(true);
            }}
            onPressEdit={(livePost) => {
              setEditingPost?.(livePost);

              setActiveMessage(null);
            }}
            activeMessage={activeMessage}
            messageRef={activeMessageRefs.current[post.id]}
            dividersEnabled={collectionLayout.dividersEnabled}
            itemAspectRatio={collectionLayout.itemAspectRatio ?? undefined}
            itemWidth={itemWidth}
            columnCount={columns}
            previousPost={previous}
            a2uiActionCompletion={a2uiActionCompletion}
            {...rest}
          />
        );
      },
      [
        anchor?.type,
        anchor?.postId,
        highlightPostId,
        contextLensSelectedPostId,
        firstUnreadId,
        itemsBeforePost,
        renderItem,
        unreadCount,
        showReplies,
        onPressImage,
        onPressReplies,
        onPressPost,
        onPressDelete,
        onPressRetry,
        handlePostLongPressed,
        handlePressBotRun,
        activeMessage,
        showDividers,
        collectionLayout.dividersEnabled,
        collectionLayout.itemAspectRatio,
        columns,
        itemWidth,
        a2uiActionCompletions,
        setActiveMessage,
        setEditingPost,
        debugMessageJson,
      ]
    );

    const insets = useSafeAreaInsets();
    const rootVerticalPadding = getTokens().space.l.val;
    const composerBottomInset = contentInsets.bottom;
    const composerLayout = useConversationComposerLayout();
    const keyboardLiftStyle = useConversationKeyboardLiftStyle();
    // iOS conversation lists keep the composer inset native so the list can
    // own keyboard and composer clearance; every other layout pads for it.
    const listOwnsComposerInset =
      Platform.OS === 'ios' &&
      collectionLayoutType === 'compact-list-bottom-to-top';
    const scrollContentBottomInset = listOwnsComposerInset
      ? 0
      : contentInsets.bottom;
    const [listFrameHeight, setListFrameHeight] = useState<number | null>(null);
    const handleListFrameLayout = useCallback((event: LayoutChangeEvent) => {
      const { height } = event.nativeEvent.layout;
      setListFrameHeight((current) => (current === height ? current : height));
    }, []);
    const standaloneBottomSafeArea =
      composerBottomInset > 0 ? 0 : insets.bottom;
    const scrollButtonBottom = composerLayout.floating
      ? composerLayout.height + getTokens().space.s.val
      : composerBottomInset > 0
        ? composerBottomInset + getTokens().space.s.val
        : getTokens().space.m.val;
    const contentContainerStyle = useStyle(
      useMemo(() => {
        const constrainedWidth = contentMaxWidth
          ? ({
              width: '100%',
              maxWidth: contentMaxWidth,
              alignSelf: 'center',
            } as const)
          : undefined;
        if (!visiblePosts?.length) {
          if (
            collectionLayoutType === 'comfy-list-top-to-bottom' ||
            collectionLayoutType === 'grid'
          ) {
            return {
              ...constrainedWidth,
              flexGrow: 1,
              paddingTop: rootVerticalPadding + contentInsets.top,
              paddingBottom:
                standaloneBottomSafeArea +
                rootVerticalPadding +
                scrollContentBottomInset,
            };
          }
          // LegendList end-aligns rows within the area above the native composer
          // inset, but only once it has rows. With none it falls back to a
          // viewport-sized container whose footer (the thinking indicator)
          // lands wherever the scroll offset happens to be. Give the empty
          // conversation that same above-the-composer height so the footer
          // rests in place at offset 0 with no scroll range to drift into.
          if (listOwnsComposerInset && listFrameHeight != null) {
            return {
              ...constrainedWidth,
              minHeight: Math.max(0, listFrameHeight - contentInsets.bottom),
              paddingTop: contentInsets.top,
            };
          }
          return {
            ...constrainedWidth,
            flexGrow: 1,
            paddingTop: contentInsets.top,
            paddingBottom: scrollContentBottomInset,
          };
        }

        switch (collectionLayoutType) {
          case 'compact-list-bottom-to-top': {
            return {
              ...constrainedWidth,
              paddingHorizontal: '$m',
              paddingTop: contentInsets.top,
              paddingBottom: scrollContentBottomInset,
            };
          }

          case 'comfy-list-top-to-bottom': {
            return {
              ...constrainedWidth,
              paddingHorizontal: '$m',
              gap: '$l',
              paddingTop: rootVerticalPadding + contentInsets.top,
              paddingBottom:
                standaloneBottomSafeArea +
                rootVerticalPadding +
                scrollContentBottomInset,
            };
          }

          case 'grid': {
            return {
              ...constrainedWidth,
              paddingHorizontal: '$m',
              gap: '$l',
              paddingTop: rootVerticalPadding + contentInsets.top,
              paddingBottom:
                standaloneBottomSafeArea +
                rootVerticalPadding +
                scrollContentBottomInset,
            };
          }
        }
      }, [
        standaloneBottomSafeArea,
        visiblePosts?.length,
        collectionLayoutType,
        contentInsets.bottom,
        contentInsets.top,
        contentMaxWidth,
        listFrameHeight,
        listOwnsComposerInset,
        rootVerticalPadding,
        scrollContentBottomInset,
      ])
    ) as StyleProp<ViewStyle>;

    const columnWrapperStyle = useStyle(
      collectionLayout.columnCount === 1
        ? {}
        : {
            gap: '$l',
            width: '100%',
          }
    ) as StyleProp<ViewStyle>;

    const pendingEvents = useRef({
      onEndReached: false,
      onStartReached: false,
    });

    const anchorKey = getPostListScopeKey(channel.id, anchor);
    const [completedAnchorKey, setCompletedAnchorKey] = useState<string | null>(
      null
    );
    const readyToDisplayPosts = completedAnchorKey === anchorKey;
    // The jump is over once other posts are in and placed, or after a while
    // if they never come.
    useEffect(() => {
      if (!jumpFrom) return;
      if (
        posts?.length &&
        readyToDisplayPosts &&
        (posts[0].id !== jumpFrom[0].id ||
          posts.at(-1)?.id !== jumpFrom.at(-1)?.id)
      ) {
        setJumpFrom(null);
        return;
      }
      const timeout = setTimeout(() => setJumpFrom(null), 4000);
      return () => clearTimeout(timeout);
    }, [jumpFrom, posts, readyToDisplayPosts]);
    useEffect(() => {
      if (readyToDisplayPosts) {
        onReadyToDisplay?.();
      }
    }, [onReadyToDisplay, readyToDisplayPosts]);
    const scrollDiagnostics = useScrollDiagnosticsScope(channel.id);
    const [showsDiagnosticsTimecode] = useState(
      () => Platform.OS !== 'web' && isScrollDiagnosticsTimecodeEnabled()
    );
    const showsLoadingOverlay =
      (postsWithNeighbors?.length ?? 0) > 0 && !readyToDisplayPosts;
    const wasDisplayedRef = useRef<string | null>(null);
    useEffect(() => {
      if (!scrollDiagnostics.enabled) {
        return;
      }
      if (readyToDisplayPosts) {
        wasDisplayedRef.current = anchorKey;
      } else if (showsLoadingOverlay && wasDisplayedRef.current !== null) {
        // The spinner covers a list the user was already looking at.
        scrollDiagnostics.note(
          'visibility',
          wasDisplayedRef.current === anchorKey
            ? 'loading overlay shown over a list that was already displayed'
            : `loading overlay shown while moving to a new anchor (${anchorKey})`,
          { flag: wasDisplayedRef.current === anchorKey ? 'flicker' : 'warn' }
        );
        wasDisplayedRef.current = null;
      }
      scrollDiagnostics.watch('scroller', {
        anchorKey,
        readyToDisplayPosts,
        rowCount: postsWithNeighbors?.length ?? 0,
      });
    });

    useLayoutEffect(() => {
      pendingEvents.current.onEndReached = false;
      pendingEvents.current.onStartReached = false;
    }, [anchorKey]);

    // We don't want to trigger onEndReached or onStartReached until we've found
    // the anchor as additional page loads during the initial render can wreak
    // havoc on layout, but if we drop the events completely they may not get
    // called again until the user scrolls, even if we need more content to fill
    // the page. Instead, we use `pendingEvents` to record the attempt, and call
    // the events after we've found the anchor.
    useEffect(() => {
      if (readyToDisplayPosts) {
        if (pendingEvents.current.onEndReached) {
          logger.log('trigger pending onEndReached');
          onEndReached?.();
          pendingEvents.current.onEndReached = false;
        }
        if (pendingEvents.current.onStartReached) {
          logger.log('trigger pending onStartReached');
          onStartReached?.();
          pendingEvents.current.onStartReached = false;
        }
      }
    }, [readyToDisplayPosts, onEndReached, onStartReached]);

    const handleEndReached = useCallback(() => {
      if (!readyToDisplayPosts) {
        pendingEvents.current.onEndReached = true;
        return;
      }
      onEndReached?.();
    }, [onEndReached, readyToDisplayPosts]);

    const handleStartReached = useCallback(() => {
      if (!readyToDisplayPosts) {
        pendingEvents.current.onStartReached = true;
        return;
      }
      onStartReached?.();
    }, [onStartReached, readyToDisplayPosts]);

    const [isAtBottom, setIsAtBottom] = useState(true);

    const shouldShowScrollButton = useCallback(() => {
      if (!isAtBottom && hasPressedGoToBottom && !isLoading && !hasNewerPosts) {
        setHasPressedGoToBottom(false);
      }

      const shouldShowForUnreads =
        collectionLayoutType === 'compact-list-bottom-to-top' &&
        anchorToEnd &&
        unreadCount &&
        !isAtBottom;
      const shouldShowForScroll =
        collectionLayoutType === 'compact-list-bottom-to-top' &&
        anchorToEnd &&
        !isAtBottom &&
        (!hasPressedGoToBottom || isLoading || hasNewerPosts);

      return shouldShowForUnreads || shouldShowForScroll;
    }, [
      isAtBottom,
      hasPressedGoToBottom,
      collectionLayoutType,
      anchorToEnd,
      unreadCount,
      isLoading,
      hasNewerPosts,
    ]);

    const onEmojiSelect = useOnEmojiSelect(activeMessage, () =>
      setEmojiPickerOpen(false)
    );

    const onScrolledToBottom = useCallback(() => {
      setIsAtBottom(true);
    }, []);
    const onScrolledAwayFromBottom = useCallback(() => {
      setIsAtBottom(false);
    }, []);
    const onInitialScrollCompleted = useCallback(() => {
      setCompletedAnchorKey(anchorKey);
    }, [anchorKey]);
    const onInitialScrollPending = useCallback(() => {
      setCompletedAnchorKey(null);
    }, []);
    // The control is outside the list's initialization opacity boundary. Keep
    // it hidden until the exact anchor position is ready to display.
    const showScrollButton =
      readyToDisplayPosts && Boolean(shouldShowScrollButton());
    const hostsScrollButtonInComposer =
      supportsLiquidGlass() && composerBottomInset > 0;

    useLayoutEffect(() => {
      setScrollToBottomControl(
        hostsScrollButtonInComposer
          ? {
              isLoading: Boolean(isLoading && hasPressedGoToBottom),
              onPress: pressedGoToBottom,
              visible: showScrollButton,
            }
          : null
      );
    }, [
      hasPressedGoToBottom,
      hostsScrollButtonInComposer,
      isLoading,
      pressedGoToBottom,
      setScrollToBottomControl,
      showScrollButton,
    ]);

    useEffect(
      () => () => {
        setScrollToBottomControl(null);
      },
      [setScrollToBottomControl]
    );

    return (
      <View
        flex={1}
        onLayout={listOwnsComposerInset ? handleListFrameLayout : undefined}
      >
        {channel.type === 'chat' && !!visiblePosts?.length && (
          <RememberGroupAgent channel={channel} />
        )}
        {usesNativeList && visiblePosts != null && (
          <NativePostList
            ref={listRef}
            posts={visiblePosts}
            anchor={anchor}
            hasOlderPosts={hasOlderPosts}
            hasNewerPosts={hasNewerPosts}
            isLoading={isLoading}
            anchorToEnd={anchorToEnd}
            firstUnreadId={firstUnreadId}
            unreadCount={unreadCount}
            showDividers={showDividers}
            showReplies={showReplies}
            contentInsets={contentInsets}
            keyboardOpenedOffset={nativeKeyboardOpenedOffset}
            highlightPostIds={nativeHighlightPostIds}
            scrollEnabled={!editingPost}
            postActionIds={nativePostActionIds}
            canWrite={canWrite}
            a2uiActionCompletions={nativeActionCompletions}
            renderEmptyComponent={renderEmptyComponent}
            footer={listBottomComponent}
            itemsBeforePost={itemsBeforePost}
            onPressPost={onPressPost}
            onStartReached={handleStartReached}
            onEndReached={handleEndReached}
            onInitialScrollPending={onInitialScrollPending}
            onInitialScrollCompleted={onInitialScrollCompleted}
            onScrolledToBottom={onScrolledToBottom}
            onScrolledAwayFromBottom={onScrolledAwayFromBottom}
            onPressImage={onPressImage}
            onPressReplies={onPressReplies}
            onPressRetry={onPressRetry}
            onPressBotRun={handlePressBotRun}
            onPressEdit={(livePost) => {
              setEditingPost?.(livePost);
              setActiveMessage(null);
            }}
            onViewReactions={setViewReactionsPost}
            onShowEmojiPicker={(livePost) => {
              setActiveMessage(livePost);
              setEmojiPickerOpen(true);
            }}
          />
        )}
        {!usesNativeList && postsWithNeighbors != null && (
          <PostList
            anchor={anchor}
            channel={channel}
            collectionLayoutType={collectionLayoutType}
            columnWrapperStyle={columnWrapperStyle}
            contentContainerStyle={contentContainerStyle}
            hasNewerPosts={hasNewerPosts}
            isLoading={isLoading}
            anchorToEnd={anchorToEnd}
            // This is needed so that we can force a refresh of the list when
            // we need to switch from 1 to 2 columns or vice versa.
            key={channel.type + '-' + columns}
            numColumns={columns}
            onEndReached={onEndReached ? handleEndReached : undefined}
            onEndReachedThreshold={1}
            onInitialScrollPending={onInitialScrollPending}
            onInitialScrollCompleted={onInitialScrollCompleted}
            onScrolledAwayFromBottom={onScrolledAwayFromBottom}
            onScrolledToBottom={onScrolledToBottom}
            onScrolledToBottomThreshold={1}
            onStartReached={onStartReached ? handleStartReached : undefined}
            // A full viewport of overscan immediately mounts another page
            // even when the newest web chat already fills the screen.
            onStartReachedThreshold={
              Platform.OS === 'web' && !isWindowNarrow && anchorToEnd && !anchor
                ? 0.25
                : 1
            }
            postsWithNeighbors={postsWithNeighbors}
            ref={listRef}
            renderEmptyComponent={renderEmptyComponent}
            renderItem={listRenderItem}
            // Disabled to prevent the user from accidentally blurring the edit
            // input while they're typing.
            scrollEnabled={!editingPost}
            style={style}
            listHeaderComponent={listHeaderComponent}
            listBottomComponent={listBottomComponent}
            contentInsets={contentInsets}
          />
        )}
        {postsWithNeighbors != null &&
          postsWithNeighbors.length > 0 &&
          !readyToDisplayPosts &&
          !jumpFrom && (
            <View
              position="absolute"
              inset={0}
              alignItems="center"
              justifyContent="center"
              pointerEvents="auto"
            >
              <LoadingSpinner size="small" />
            </View>
          )}
        {!hostsScrollButtonInComposer && (
          <View
            position="absolute"
            bottom={scrollButtonBottom}
            left={0}
            right={0}
            alignItems="center"
            pointerEvents="box-none"
            zIndex={1000}
          >
            <View
              width="100%"
              maxWidth={Platform.OS === 'web' ? contentMaxWidth : undefined}
              alignItems={Platform.OS === 'web' ? 'flex-end' : 'center'}
              paddingRight={Platform.OS === 'web' ? '$l' : 0}
              pointerEvents={showScrollButton ? 'box-none' : 'none'}
            >
              <Animated.View style={keyboardLiftStyle}>
                <ConversationScrollToBottomButton
                  loading={Boolean(isLoading && hasPressedGoToBottom)}
                  onPress={pressedGoToBottom}
                  visible={showScrollButton}
                />
              </Animated.View>
            </View>
          </View>
        )}
        {showsDiagnosticsTimecode ? <ScrollDiagnosticsTimecode /> : null}
        {activeMessage !== null && !emojiPickerOpen && (
          <Modal
            visible={activeMessage !== null && !emojiPickerOpen}
            onDismiss={
              isWindowNarrow ? () => setActiveMessage(null) : undefined
            }
            // We don't pass an onDismiss function on desktop because
            // a) the modal is dismissed by the actions in the
            // ChatMessageActions component.
            // b) Including it here will cause the modal to close before the
            // EmojiPickerSheet can open when the user clicks the caretdown in
            // the EmojiToolbar.
          >
            <ChatMessageActions
              post={activeMessage}
              postActionIds={collectionConfig.postActionIds}
              postRef={activeMessageRefs.current[activeMessage!.id]}
              onDismiss={() => setActiveMessage(null)}
              onReply={onPressReplies}
              onEdit={() => {
                setEditingPost?.(activeMessage);
                setActiveMessage(null);
              }}
              onShowEmojiPicker={() => {
                setEmojiPickerOpen(true);
              }}
              onViewReactions={(post) => {
                setViewReactionsPost(post);
                setActiveMessage(null);
              }}
              onViewBotRun={(post) => {
                setActiveMessage(null);
                if (onOpenContextLens) {
                  onOpenContextLens(post);
                  return;
                }
                setViewBotRunPost(post);
              }}
            />
          </Modal>
        )}
        {emojiPickerOpen && activeMessage ? (
          <EmojiPickerSheet
            open
            onOpenChange={() => {
              setActiveMessage(null);
              setEmojiPickerOpen(false);
            }}
            onEmojiSelect={onEmojiSelect}
          />
        ) : null}
        {viewReactionsPost ? (
          <ViewReactionsSheet
            post={viewReactionsPost}
            open
            onOpenChange={() => setViewReactionsPost(null)}
          />
        ) : null}
        {viewBotRunPost ? (
          <ContextLensRunSheet
            post={viewBotRunPost}
            open
            onOpenChange={() => setViewBotRunPost(null)}
            onExpand={onGoToBotRun}
          />
        ) : null}
      </View>
    );
  }
);

Scroller.displayName = 'Scroller';

export default React.memo(Scroller);

// Create empty post object to avoid recreating it on every render
const EMPTY_POST: db.Post = {
  id: '',
  authorId: '',
  channelId: '',
  type: 'chat',
  receivedAt: 0,
  sentAt: 0,
  isDeleted: false,
  replyCount: 0,
};

const BaseScrollerItem = ({
  item,
  index,
  showUnreadDivider,
  showDayDivider,
  beforeContent,
  aboveDividerContent,
  showAuthor,
  Component,
  unreadCount,
  onLayout,
  setViewReactionsPost,
  onPressBotRun,
  showReplies,
  onPressImage,
  onPressReplies,
  onPressPost,
  onLongPressPost,
  onPressRetry,
  onPressDelete,
  onShowEmojiPicker,
  onPressEdit,
  activeMessage,
  messageRef,
  isSelected,
  displayDebugMode,
  isFirstPostOfBlock,
  dividersEnabled,
  itemAspectRatio,
  itemWidth,
  columnCount,
  previousPost,
  a2uiActionCompletion,
}: {
  showUnreadDivider: boolean;
  showAuthor: boolean;
  showDayDivider: boolean;
  beforeContent?: ReactElement | null;
  aboveDividerContent?: ReactElement | null;
  beforeContentKey?: string;
  item: db.Post;
  index: number;
  Component: RenderItemType;
  unreadCount?: number | null;
  onLayout?: (post: db.Post, index: number, e: LayoutChangeEvent) => void;
  onPressImage?: (post: db.Post, imageUri?: string) => void;
  onPressReplies?: (post: db.Post) => void;
  showReplies?: boolean;
  setViewReactionsPost?: (post: db.Post) => void;
  onPressBotRun?: (post: db.Post) => void;
  onPressPost?: (post: db.Post) => void;
  onLongPressPost: (post: db.Post) => void;
  onPressRetry?: (post: db.Post) => Promise<void>;
  onPressDelete: (post: db.Post) => void;
  onShowEmojiPicker: (post: db.Post) => void;
  onPressEdit?: (post: db.Post) => void;
  activeMessage?: db.Post | null;
  messageRef: RefObject<ViewInstance | null>;
  isSelected: boolean;
  displayDebugMode?: boolean;
  isFirstPostOfBlock: boolean;
  dividersEnabled: boolean;
  itemAspectRatio?: number;
  itemWidth?: number;
  columnCount: number;
  previousPost?: db.Post | null;
  a2uiActionCompletion?: A2UIActionCompletion;
}) => {
  const post = useLivePost(item);
  useScrollDiagnosticsRow(item.channelId, `${item.authorId}:${item.sentAt}`);

  // Checking if the previous post exists
  const hasPreviousPost = Boolean(previousPost);
  // Get the live post for the previous post
  const livePreviousPost = useLivePost(
    // If there is a previous post, use it, otherwise use the empty post
    hasPreviousPost ? previousPost! : EMPTY_POST
  );
  // Check if the previous post (A) exists and (B) is deleted
  const isPrevDeleted = hasPreviousPost && livePreviousPost.isDeleted === true;
  // If the previous post is deleted, show the author, otherwise fall back to the
  // display rules calculated in the showAuthor prop
  const showAuthorLive = useMemo(() => {
    if (isPrevDeleted) {
      return true;
    }
    return showAuthor;
  }, [isPrevDeleted, showAuthor]);

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      onLayout?.(post, index, e);
    },
    [onLayout, post, index]
  );

  const dividerType = useMemo(() => {
    if (!dividersEnabled) {
      return null;
    }
    if (showUnreadDivider) {
      return 'unread';
    }
    if (showDayDivider) {
      return 'day';
    }
    return null;
  }, [dividersEnabled, showUnreadDivider, showDayDivider]);

  const divider = useMemo(() => {
    switch (dividerType) {
      case 'day':
        return (
          <>
            <ChannelDivider unreadCount={0} post={post} />
            <PostBlockSeparator />
          </>
        );
      case 'unread':
        return (
          <>
            <ChannelDivider
              post={post}
              unreadCount={unreadCount ?? 0}
              isFirstPostOfDay={showDayDivider}
            />
            <PostBlockSeparator />
          </>
        );
      case null:
        return null;
    }
  }, [dividerType, post, unreadCount, showDayDivider]);

  const editPost = useCallback<
    Exclude<ComponentPropsWithoutRef<RenderItemType>['editPost'], undefined>
  >(async (post, content) => {
    await store.editPost({
      post,
      content,
    });
  }, []);

  return (
    <View
      onLayout={onLayout ? handleLayout : undefined}
      width={columnCount === 1 ? '100%' : itemWidth}
      aspectRatio={itemAspectRatio}
    >
      {isFirstPostOfBlock && <PostBlockSeparator />}
      {aboveDividerContent}
      {divider}
      {beforeContent}
      <PressableMessage
        ref={messageRef}
        isActive={activeMessage?.id === post.id}
      >
        <Component
          editPost={editPost}
          isHighlighted={isSelected}
          displayDebugMode={displayDebugMode}
          post={post}
          a2uiActionCompletion={a2uiActionCompletion}
          setViewReactionsPost={setViewReactionsPost}
          onPressBotRun={onPressBotRun}
          showAuthor={showAuthorLive}
          showReplies={showReplies}
          onPressReplies={post.isDeleted ? undefined : onPressReplies}
          onPressImage={post.isDeleted ? undefined : onPressImage}
          onLongPress={post.isDeleted ? undefined : onLongPressPost}
          onPress={post.isDeleted ? undefined : onPressPost}
          onPressRetry={onPressRetry}
          onPressDelete={onPressDelete}
          onShowEmojiPicker={onShowEmojiPicker}
          onPressEdit={onPressEdit}
        />
      </PressableMessage>
    </View>
  );
};

export const PostBlockSeparator = styled(View, {
  name: 'PostBlockSeparator',
  height: '$m',
  width: '100%',
});

const ScrollerItem = React.memo(BaseScrollerItem, (prev, next) => {
  const isItemEqual = isEqual(prev.item, next.item);
  // Only FlatList's scroll anchor uses the index. Prepending history shifts
  // every index without changing the content of the existing messages.
  const isLayoutEqual =
    prev.onLayout === next.onLayout &&
    (!next.onLayout || prev.index === next.index);

  const areOtherPropsEqual =
    prev.isSelected === next.isSelected &&
    prev.showAuthor === next.showAuthor &&
    prev.showDayDivider === next.showDayDivider &&
    prev.showUnreadDivider === next.showUnreadDivider &&
    prev.beforeContentKey === next.beforeContentKey &&
    prev.unreadCount === next.unreadCount &&
    prev.isFirstPostOfBlock === next.isFirstPostOfBlock &&
    prev.a2uiActionCompletion?.sentMessageText ===
      next.a2uiActionCompletion?.sentMessageText &&
    prev.previousPost?.id === next.previousPost?.id &&
    prev.showReplies === next.showReplies &&
    prev.onPressReplies === next.onPressReplies &&
    prev.onPressImage === next.onPressImage &&
    prev.onPressPost === next.onPressPost &&
    prev.onLongPressPost === next.onLongPressPost &&
    prev.onPressBotRun === next.onPressBotRun &&
    prev.activeMessage === next.activeMessage &&
    prev.itemWidth === next.itemWidth &&
    prev.displayDebugMode === next.displayDebugMode &&
    prev.isFirstPostOfBlock === next.isFirstPostOfBlock;

  return isItemEqual && areOtherPropsEqual && isLayoutEqual;
});

const PressableMessage = React.memo(
  forwardRef<ViewInstance, PropsWithChildren<{ isActive: boolean }>>(
    function PressableMessageComponent({ isActive, children }, ref) {
      return isActive ? (
        // need the extra React Native View for ref measurement
        <RNView ref={ref}>{children}</RNView>
      ) : (
        // this fragment is necessary to avoid the TS error about not being able to
        // return undefined
        <>{children}</>
      );
    }
  )
);
