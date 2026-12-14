import type { ChannelAction } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import {
  type ReactElement,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { useThemeName } from 'tamagui';

import {
  useCalm,
  useContactIndex,
  useCurrentUserId,
} from '../../../contexts/appDataContext';
import type { A2UIActionCompletion } from '../../../contexts/componentsKits';
import { useOpenVideoViewer } from '../../VideoPreview';
import { resolveContactNameProps } from '../../contactNameResolver';
import {
  getPostListAnchorKey,
  usePostListInitialization,
} from '../PostList/postListInitialization';
import type { PostListMethods } from '../PostList/shared';
import { useIsScreenFocused } from '../PostList/useIsScreenFocused';
import type { ConversationContentInsets } from '../../conversationInsets';
import type { ScrollAnchor } from '../scrollerTypes';
import { NativeMessageList } from './NativeMessageList';
import type {
  NativeMessageListHandle,
  NativeMessageListLayoutReport,
  NativeMessageListVisibleRows,
} from './NativeMessageList.types';
import {
  buildNativeAvatar,
  buildNativeMessageRows,
  createNativeMessageRowCache,
  nativeRowContactIds,
} from './messageRows';
import { useNativeArrivals } from './nativeArrivals';
import { useNativeCards } from './nativeCards';
import { useNativeFeedback } from './nativeFeedback';
import { useNativeReferences } from './nativeReferences';
import { useNativeRowMenu } from './nativeRowMenu';
import { useNativeRowPresses } from './nativeRowPresses';

export type NativePostListProps = {
  /** The channel's visible posts, oldest first; the list holds one back. */
  posts: db.Post[];
  anchor: ScrollAnchor | null | undefined;
  hasOlderPosts?: boolean;
  hasNewerPosts?: boolean;
  isLoading?: boolean;
  /** Whether the conversation follows its end (Scroller's anchorToEnd). */
  anchorToEnd?: boolean;
  firstUnreadId?: string | null;
  unreadCount?: number | null;
  showDividers?: boolean;
  showReplies?: boolean;
  contentInsets: ConversationContentInsets;
  /** The composer's opened keyboard offset (useConversationBottomInset). */
  keyboardOpenedOffset?: number;
  /** False holds the list still (while a post is edited). */
  scrollEnabled?: boolean;
  /** Posts shown highlighted (Scroller's selected rows). */
  highlightPostIds?: string[];
  postActionIds: ChannelAction.Id[];
  canWrite: boolean;
  a2uiActionCompletions?: ReadonlyMap<string, A2UIActionCompletion>;
  renderEmptyComponent?: () => ReactElement;
  /** Drawn after the last post (Scroller's listBottomComponent). */
  footer?: ReactElement;
  /** Drawn between a post's divider and the post (activity lines). */
  itemsBeforePost?: Map<string, { key: string; element: ReactElement }>;
  onPressPost?: (post: db.Post) => void;
  onStartReached?: () => void;
  onEndReached?: () => void;
  onInitialScrollPending?: () => void;
  onInitialScrollCompleted?: () => void;
  onScrolledToBottom?: () => void;
  onScrolledAwayFromBottom?: () => void;
  onPressImage?: (post: db.Post, imageUri?: string) => void;
  onPressReplies?: (post: db.Post) => void;
  onPressRetry?: (post: db.Post) => Promise<void>;
  onPressBotRun?: (post: db.Post) => void;
  onPressEdit?: (post: db.Post) => void;
  onViewReactions?: (post: db.Post) => void;
  onShowEmojiPicker?: (post: db.Post) => void;
};

/**
 * A conversation drawn by the native message list, in PostList's place: the
 * same posts, anchor and callbacks Scroller gives PostList, with rows built
 * natively and every press, menu and card answered as ChatMessage answers it.
 */
export const NativePostList = forwardRef<PostListMethods, NativePostListProps>(
  function NativePostList(
    {
      posts,
      anchor,
      hasOlderPosts,
      hasNewerPosts = false,
      isLoading = false,
      anchorToEnd = true,
      firstUnreadId,
      unreadCount,
      showDividers = true,
      showReplies = true,
      contentInsets,
      keyboardOpenedOffset,
      highlightPostIds,
      scrollEnabled,
      postActionIds,
      canWrite,
      a2uiActionCompletions,
      renderEmptyComponent,
      footer,
      itemsBeforePost,
      onPressPost,
      onStartReached,
      onEndReached,
      onInitialScrollPending,
      onInitialScrollCompleted,
      onScrolledToBottom,
      onScrolledAwayFromBottom,
      onPressImage,
      onPressReplies,
      onPressRetry,
      onPressBotRun,
      onPressEdit,
      onViewReactions,
      onShowEmojiPicker,
    },
    ref
  ) {
    const listRef = useRef<NativeMessageListHandle>(null);
    const currentUserId = useCurrentUserId();
    const contactIndex = useContactIndex();
    const calm = useCalm();
    const themeName = useThemeName();
    const { data: blockedContacts } = store.useBlockedContacts();

    const resolveName = useCallback(
      (contactId: string, contact?: db.Contact | null) =>
        resolveContactNameProps({
          contact: contact ?? contactIndex?.[contactId],
          contactId,
          calmDisableNicknames: calm.disableNicknames,
        }).children,
      [calm.disableNicknames, contactIndex]
    );
    const blockedIds = useMemo(
      () => new Set((blockedContacts ?? []).map((contact) => contact.id)),
      [blockedContacts]
    );
    const isAuthorBlocked = useCallback(
      (authorId: string) => blockedIds.has(authorId),
      [blockedIds]
    );
    const [revealed, setRevealed] = useState<ReadonlySet<string>>(
      () => new Set()
    );
    const isRevealed = useCallback(
      (postId: string) => revealed.has(postId),
      [revealed]
    );

    const { lookupReference, resolvers, pressReference } =
      useNativeReferences();
    const {
      lookupCards,
      controllers: cardControllers,
      pressCard,
    } = useNativeCards(posts, a2uiActionCompletions);
    const {
      lookupFeedback,
      controllers: feedbackControllers,
      pressFeedback,
    } = useNativeFeedback(posts, currentUserId, onPressBotRun);
    const {
      requestMenu,
      selectMenu,
      controller: menuController,
    } = useNativeRowMenu({
      posts,
      listRef,
      postActionIds,
      canReact: canWrite,
      onReply: onPressReplies,
      onEdit: onPressEdit,
      onViewReactions,
      onViewBotRun: onPressBotRun,
      onShowEmojiPicker,
    });
    const openVideoViewer = useOpenVideoViewer();
    const pressControl = useNativeRowPresses({
      posts,
      currentUserId,
      canReact: canWrite,
      onPressImage,
      onPressVideo: (_post, src) => openVideoViewer({ src }),
      onPressReplies,
      onPressRetry,
      onReveal: (postId) =>
        setRevealed((previous) => new Set(previous).add(postId)),
      pressReference,
      pressFeedback,
    });

    const [cache] = useState(createNativeMessageRowCache);
    const contentBefore = useCallback(
      (postId: string) => itemsBeforePost?.get(postId)?.key,
      [itemsBeforePost]
    );
    const contentBeforeElements = useMemo(
      () =>
        itemsBeforePost
          ? new Map(
              [...itemsBeforePost].map(([postId, item]) => [
                postId,
                item.element,
              ])
            )
          : undefined,
      [itemsBeforePost]
    );
    const rows = useMemo(
      () =>
        buildNativeMessageRows(posts, {
          contentBefore,
          firstUnreadId,
          unreadCount,
          anchorPostId: anchor?.postId,
          hasOlderPosts,
          showDividers,
          showReplies,
          resolveName,
          currentUserId,
          isAuthorBlocked,
          isRevealed,
          lookupReference,
          lookupCards,
          lookupFeedback,
          cache,
        }),
      [
        anchor?.postId,
        cache,
        contentBefore,
        currentUserId,
        firstUnreadId,
        hasOlderPosts,
        isAuthorBlocked,
        isRevealed,
        lookupCards,
        lookupFeedback,
        lookupReference,
        posts,
        resolveName,
        showDividers,
        showReplies,
        unreadCount,
      ]
    );
    const avatars = useMemo(
      () =>
        Object.fromEntries(
          [...nativeRowContactIds(rows)].map((id) => [
            id,
            buildNativeAvatar(id, contactIndex?.[id], {
              themeName,
              disableAvatars: calm.disableAvatars,
            }),
          ])
        ),
      [calm.disableAvatars, contactIndex, rows, themeName]
    );

    // A selected post opens centred, an unread one at the top; with no
    // anchor the list opens at the end.
    const anchorKey = anchor?.postId ?? null;
    const anchorType = anchor?.type;
    // The list stays hidden until it has the post it opens on. One that never
    // comes (deleted, or never synced) is given up on, as PostList does, and
    // the list opens at the end.
    const [isPlaced, setIsPlaced] = useState(false);
    const { didTimeoutWaitingForAnchor } = usePostListInitialization({
      scopeKey: getPostListAnchorKey(anchor) ?? 'latest',
      anchorKey: getPostListAnchorKey(anchor),
      // Once placed, losing the post (it was deleted) moves nothing.
      anchorIndex: isPlaced
        ? 0
        : rows.findIndex((row) => row.key === anchorKey),
      isLoading,
    });
    const initialAnchor = useMemo(
      () =>
        anchorKey && !didTimeoutWaitingForAnchor
          ? {
              key: anchorKey,
              position:
                anchorType === 'selected'
                  ? ('center' as const)
                  : ('top' as const),
            }
          : null,
      [anchorKey, anchorType, didTimeoutWaitingForAnchor]
    );

    // Scroller shows the posts once the list has placed them on its anchor:
    // pending for each new anchor, complete at its first placed layout.
    const placedAnchor = useRef<string | null | undefined>(undefined);
    const pendingAnchor = useRef<string | null | undefined>(undefined);
    useEffect(() => {
      if (pendingAnchor.current === anchorKey) return;
      pendingAnchor.current = anchorKey;
      placedAnchor.current = undefined;
      onInitialScrollPending?.();
    });
    // The anchor last placed, as state for the arrival fade below.
    const [placedKey, setPlacedKey] = useState<string | null | undefined>(
      undefined
    );
    const handleLayoutReport = useCallback(
      (report: NativeMessageListLayoutReport) => {
        setIsPlaced(report.placed);
        if (report.placed && placedAnchor.current !== anchorKey) {
          placedAnchor.current = anchorKey;
          setPlacedKey(anchorKey);
          onInitialScrollCompleted?.();
        }
      },
      [anchorKey, onInitialScrollCompleted]
    );
    const [isAtEnd, setIsAtEnd] = useState(true);
    // Scroller's bottom state, as PostList reports it: within a screen of
    // the end (onScrolledToBottomThreshold).
    const nearEnd = useRef<boolean | null>(null);
    const handleVisibleRows = useCallback(
      (visible: NativeMessageListVisibleRows) => {
        setIsAtEnd(visible.isAtEnd);
        if (nearEnd.current === visible.isNearEnd) return;
        nearEnd.current = visible.isNearEnd;
        if (visible.isNearEnd) {
          onScrolledToBottom?.();
        } else {
          onScrolledAwayFromBottom?.();
        }
      },
      [onScrolledAwayFromBottom, onScrolledToBottom]
    );

    // New posts fade in under the conditions PostList fades them in.
    const screenIsFocused = useIsScreenFocused();
    const reduceMotion = useReducedMotion();
    const arrivals = useNativeArrivals(
      posts,
      screenIsFocused &&
        anchorToEnd &&
        placedKey === anchorKey &&
        isAtEnd &&
        !isLoading &&
        !hasNewerPosts &&
        !reduceMotion
    );

    useImperativeHandle(
      ref,
      () => ({
        scrollToStart: ({ animated }) => {
          const first = rows[0];
          if (first) {
            void listRef.current?.scrollToKey(first.key, 'top', !!animated);
          }
        },
        scrollToEnd: ({ animated }) => {
          void listRef.current?.scrollToEnd(!!animated);
        },
        scrollToPost: ({ postId, animated, viewPosition }) => {
          void listRef.current?.scrollToKey(
            postId,
            viewPosition === 0.5 ? 'center' : 'top',
            !!animated
          );
        },
      }),
      [rows]
    );

    if (posts.length === 0 && renderEmptyComponent) {
      return renderEmptyComponent();
    }

    return (
      <>
        {resolvers}
        {cardControllers}
        {feedbackControllers}
        {menuController}
        <NativeMessageList
          ref={listRef}
          rows={rows}
          avatars={avatars}
          initialAnchor={initialAnchor}
          followsEnd={anchorToEnd && !hasNewerPosts}
          topInset={contentInsets.top}
          bottomInset={contentInsets.bottom}
          keyboardOpenedOffset={keyboardOpenedOffset}
          highlightKeys={highlightPostIds}
          arrivals={arrivals}
          scrollEnabled={scrollEnabled}
          footer={footer}
          contentBefore={contentBeforeElements}
          onStartReached={onStartReached}
          onEndReached={onEndReached}
          onVisibleRowsChange={handleVisibleRows}
          onLayoutReport={handleLayoutReport}
          onPressCard={pressCard}
          onPressControl={pressControl}
          onPressRow={(key) => {
            const post = onPressPost && posts.find((item) => item.id === key);
            if (post) onPressPost?.(post);
          }}
          onLongPressRow={requestMenu}
          onMenuSelect={selectMenu}
        />
      </>
    );
  }
);
