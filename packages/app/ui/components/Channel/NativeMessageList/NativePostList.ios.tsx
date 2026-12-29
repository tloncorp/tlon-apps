import type * as db from '@tloncorp/shared/db';
import { resolveThreadUnread } from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import * as Clipboard from 'expo-clipboard';
import {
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
import {
  type ConversationRow,
  findNewestPostRow,
  type PostListMethods,
} from '../PostList/shared';
import { useIsScreenFocused } from '../PostList/useIsScreenFocused';
import { ActivityRowItem } from '../WorkspaceActivityRows';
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
  nativeRowKey,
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
import type { NativePostListProps } from './NativePostList.types';

export type { NativePostListProps };

const postsOf = (rows: ConversationRow[]) =>
  rows.flatMap((row) => (row.kind === 'post' ? [row.post] : []));

/**
 * A conversation drawn by the native message list, in PostList's place: the
 * same rows, anchor and callbacks Scroller gives PostList, with rows built
 * natively and every press, menu and card answered as ChatMessage answers it.
 */
export const NativePostList = forwardRef<PostListMethods, NativePostListProps>(
  function NativePostList(
    {
      rows: listRows,
      anchor,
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
      liveRows,
      watchers: livePostWatchers,
      setVisible: setLiveVisible,
    } = useNativeLivePosts(listRows);
    const posts = useMemo(() => postsOf(liveRows), [liveRows]);
    const currentUserId = useCurrentUserId();
    const contactIndex = useContactIndex();
    const calm = useCalm();
    const themeName = useThemeName();
    const { data: blockedContacts } = store.useBlockedContacts();

    // The index has nicknames as they are now; a post keeps its author as it
    // was read.
    const resolveName = useCallback(
      (contactId: string, contact?: db.Contact | null) =>
        resolveContactNameProps({
          contact: contactIndex?.[contactId] ?? contact,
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
    // Activity rows are drawn by React, in rows the list keeps for them.
    const hostedRows = useMemo(
      () =>
        new Map(
          listRows.flatMap((row) =>
            row.kind === 'activity'
              ? [
                  [
                    nativeRowKey(row),
                    <ActivityRowItem
                      item={row}
                      showDividers={showDividers}
                      unreadCount={unreadCount}
                    />,
                  ] as const,
                ]
              : []
          )
        ),
      [listRows, showDividers, unreadCount]
    );
    const rows = useMemo(
      () =>
        buildNativeMessageRows(liveRows, {
          firstUnreadId,
          unreadCount,
          anchorPostId: anchor?.postId,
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
        currentUserId,
        firstUnreadId,
        isAuthorBlocked,
        isRevealed,
        liveRows,
        lookupCards,
        lookupFeedback,
        lookupReference,
        lookupCopiedCode,
        lookupThreadUnread,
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
    const newestKey = findNewestPostRow(listRows)?.post.id;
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
    const listPosts = useMemo(() => postsOf(listRows), [listRows]);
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

    if (rows.length === 0 && renderEmptyComponent) {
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
          hostedRows={hostedRows}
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
