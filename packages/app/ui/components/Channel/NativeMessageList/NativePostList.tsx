import type { ChannelAction } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import { resolveThreadUnread } from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import * as Clipboard from 'expo-clipboard';
import {
  type ReactElement,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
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
import { useOptionalChannelContext } from '../../../contexts/channel';
import { useConversationComposerHeight } from '../../../contexts/scroll';
import type { A2UIActionCompletion } from '../../../contexts/componentsKits';
import { useThreadUnreads } from '../../../contexts/threadUnreads';
import { botBadgeLabel } from '../../BotBadge';
import { useOpenVideoViewer } from '../../VideoPreview';
import {
  getPostImageViewerId,
  getVideoViewerId,
} from '../../../../utils/mediaViewer';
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
  nativeCodeBlockText,
  nativeRowContactIds,
  type NativeMessageRow,
} from './messageRows';
import { useNativeArrivals } from './nativeArrivals';
import { useNativeCards } from './nativeCards';
import { useNativeFeedback } from './nativeFeedback';
import { useNativeReferences } from './nativeReferences';
import { useNativeRowMenu } from './nativeRowMenu';
import { useNativeRowPresses } from './nativeRowPresses';
import { useNativeBrowserCards } from './nativeBrowserCards';
import { useNativeLivePosts } from './nativeLivePosts';
import { useNativeViewerTrigger } from './nativeViewerTrigger';
import { useNativeVoiceMemos } from './nativeVoiceMemos';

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
  /**
   * Drawn before a post (activity lines): `element` between its divider and
   * the post, `aboveDivider` over the divider.
   */
  itemsBeforePost?: Map<
    string,
    {
      key: string;
      element: ReactElement | null;
      aboveDivider: ReactElement | null;
    }
  >;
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
      posts: listPosts,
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
    // The posts as the database has them now near the screen, as Scroller's
    // rows read theirs.
    const {
      livePosts: posts,
      watchers: livePostWatchers,
      setVisible: setLiveVisible,
    } = useNativeLivePosts(listPosts);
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
    // Group mentions show the role's title, as InlineGroupMention does.
    const channelContext = useOptionalChannelContext();
    const { data: group } = store.useGroupPreview(
      channelContext?.groupId ?? ''
    );
    const resolveRole = useCallback(
      (roleId: string) =>
        group?.roles?.find((role) => role.id === roleId)?.title || undefined,
      [group?.roles]
    );
    const resolveBotBadge = useCallback(
      (authorId: string) =>
        botBadgeLabel(authorId, contactIndex?.[authorId], true),
      [contactIndex]
    );
    const threadUnreads = useThreadUnreads();
    const lookupThreadUnread = useCallback(
      (post: db.Post): 'notify' | 'quiet' | null => {
        const unread = resolveThreadUnread(threadUnreads, post);
        if (!unread?.count) return null;
        return unread.notify ? 'notify' : 'quiet';
      },
      [threadUnreads]
    );
    // A code block's Copy reads "Copied" for a moment after, as useCopy's.
    const [copiedCode, setCopiedCode] = useState<{
      postId: string;
      index: number;
    } | null>(null);
    const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(
      () => () => {
        if (copyTimer.current) clearTimeout(copyTimer.current);
      },
      []
    );
    const copyCode = useCallback(
      async (text: string, postId: string, index: number) => {
        if (!(await Clipboard.setStringAsync(text))) return;
        setCopiedCode({ postId, index });
        if (copyTimer.current) clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => setCopiedCode(null), 2000);
      },
      []
    );
    // The rows as last built, for presses that need what a row drew.
    const rowsRef = useRef<NativeMessageRow[]>([]);
    const lookupCopiedCode = useCallback(
      (postId: string) =>
        copiedCode?.postId === postId ? copiedCode.index : null,
      [copiedCode]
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
    const { openFrom, trigger: viewerTrigger } = useNativeViewerTrigger();
    const { playback, pressVoiceMemo, scrubVoiceMemo } = useNativeVoiceMemos();
    const pressControl = useNativeRowPresses({
      posts,
      currentUserId,
      canReact: canWrite,
      // From where the image is, as StaticChatMessage's trigger opens it.
      onPressImage: (post, uri, frame) =>
        openFrom(getPostImageViewerId(post.id, uri), frame, () =>
          onPressImage?.(post, uri)
        ),
      // With its poster, from where it is, as VideoPreview opens it.
      onPressVideo: (post, src, frame) => {
        const video = rowsRef.current
          .find((row) => row.key === post.id)
          ?.blocks.find(
            (block) =>
              block.type === 'video' && block.press?.endsWith(`\u001f${src}`)
          );
        const posterUri =
          video?.type === 'video' ? (video.poster ?? undefined) : undefined;
        openFrom(getVideoViewerId(src, posterUri), frame, () =>
          openVideoViewer({ src, posterUri })
        );
      },
      onCopyCode: (post, index) => {
        const row = rowsRef.current.find((item) => item.key === post.id);
        const text = row ? nativeCodeBlockText(row, index) : null;
        if (text != null) copyCode(text, post.id, index);
      },
      onPressReplies,
      onPressRetry,
      onReveal: (postId) =>
        setRevealed((previous) => new Set(previous).add(postId)),
      pressReference,
      pressFeedback,
      pressVoiceMemo,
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
                {
                  aboveDivider: item.aboveDivider,
                  beforeMessage: item.element,
                },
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
          resolveRole,
          resolveBotBadge,
          lookupThreadUnread,
          lookupCopiedCode,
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
        lookupCopiedCode,
        lookupThreadUnread,
        posts,
        resolveBotBadge,
        resolveName,
        resolveRole,
        showDividers,
        showReplies,
        unreadCount,
      ]
    );
    useEffect(() => {
      rowsRef.current = rows;
    }, [rows]);
    const hostedBlocks = useNativeBrowserCards(
      rows,
      posts,
      a2uiActionCompletions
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
        setLiveVisible(visible.firstKey, visible.lastKey);
        if (nearEnd.current === visible.isNearEnd) return;
        nearEnd.current = visible.isNearEnd;
        if (visible.isNearEnd) {
          onScrolledToBottom?.();
        } else {
          onScrolledAwayFromBottom?.();
        }
      },
      [onScrolledAwayFromBottom, onScrolledToBottom, setLiveVisible]
    );

    // A send from the composer, as PostList's useComposerSendTransition: near
    // the end of a conversation that follows its end, the list holds its
    // rows still while the composer shrinks, tells the composer when the sent
    // message shows, and eases to the end once the composer ends the send.
    const { registerSend, sentMessageShown } = useConversationComposerHeight();
    const sendActive = useRef(false);
    const canHoldSend = anchorToEnd && !hasNewerPosts;
    useLayoutEffect(
      () =>
        registerSend({
          begin: () => {
            if (!canHoldSend || nearEnd.current === false) return;
            sendActive.current = true;
            void listRef.current?.holdForSend(true);
          },
          finish: () => {
            if (!sendActive.current) return;
            sendActive.current = false;
            void listRef.current?.holdForSend(false);
          },
          isActive: () => sendActive.current,
        }),
      [canHoldSend, registerSend]
    );
    const newestKey = rows.at(-1)?.key;
    const shownNewestKey = useRef(newestKey);
    useEffect(() => {
      if (shownNewestKey.current === newestKey) return;
      shownNewestKey.current = newestKey;
      if (sendActive.current) sentMessageShown();
    }, [newestKey, sentMessageShown]);

    // New posts fade in under the conditions PostList fades them in.
    const screenIsFocused = useIsScreenFocused();
    const reduceMotion = useReducedMotion();
    // The list's own posts: live copies change identity on every update,
    // which would end an arrival before the list fades it in.
    const arrivals = useNativeArrivals(
      listPosts,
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
        jumpToNewest: () => {
          void listRef.current?.jumpToNewest();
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
        {livePostWatchers}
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
          hostedBlocks={hostedBlocks}
          onStartReached={onStartReached}
          onEndReached={onEndReached}
          onVisibleRowsChange={handleVisibleRows}
          onLayoutReport={handleLayoutReport}
          onPressCard={pressCard}
          onPressControl={pressControl}
          voiceMemo={playback}
          onScrubVoiceMemo={scrubVoiceMemo}
          onPressRow={
            onPressPost &&
            ((key) => {
              const post = posts.find((item) => item.id === key);
              // As Scroller: a deleted message does nothing when pressed.
              if (post && !post.isDeleted) onPressPost(post);
            })
          }
          onLongPressRow={requestMenu}
          onMenuSelect={selectMenu}
        />
        {viewerTrigger}
      </>
    );
  }
);
