import { useIsFocused } from '@react-navigation/native';
import { ChannelContentConfiguration } from '@tloncorp/api';
import * as urbit from '@tloncorp/api/urbit';
import { JSONContent } from '@tloncorp/api/urbit';
import {
  DraftInputId,
  configurationFromChannel,
  createDevLogger,
  isChatChannel as getIsChatChannel,
  hasUnreadActivity,
  makePrettyDayAndTime,
  readAttemptStamp,
  useDebouncedValue,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import type * as domain from '@tloncorp/shared/domain';
import * as store from '@tloncorp/shared/store';
import { Carousel, ForwardingProps } from '@tloncorp/ui';
import {
  Dispatch,
  SetStateAction,
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, XStack, YStack } from 'tamagui';

import useAppStatus from '../../hooks/useAppStatus';
import { useChannelNavigation } from '../../hooks/useChannelNavigation';
import { useIsUserActive } from '../../hooks/useUserActivity';
import { useRootNavigation } from '../../navigation/utils';
import { useCurrentUserId } from '../contexts/appDataContext';
import {
  AttachmentDraftsProvider,
  EditingAttachmentProvider,
  ScopedAttachmentProvider,
  useAttachmentContext,
} from '../contexts/attachment';
import { ChannelProvider } from '../contexts/channel';
import { NavigationProvider } from '../contexts/navigation';
import { ScrollContextProvider } from '../contexts/scroll';
import * as utils from '../utils';
import BareChatInput from './BareChatInput';
import { BigInput } from './BigInputLoader';
import {
  ChannelHeader,
  ChannelHeaderItemsProvider,
} from './Channel/ChannelHeader';
import {
  ContextLensPanel,
  useContextLensController,
} from './Channel/ContextLens';
import {
  ConversationComposerPlacement,
  DraftInputView,
} from './Channel/DraftInputView';
import { ConversationLayout } from './Channel/ConversationLayout';
import { ScrollAnchor } from './Channel/Scroller';
import { DetailView } from './DetailView';
import { FileDrop } from './FileDrop';
import { GroupPreviewAction, GroupPreviewSheet } from './GroupPreviewSheet';
import { useMarkReadInView } from './Channel/useMarkReadInView';
import { useConversationInsets } from './conversationScrollChrome';
import { DraftInputContext } from './draftInputs';
import {
  DraftInputContextProvider,
  DraftInputHandle,
  type DraftSendOptions,
  GalleryDraftType,
  scrollOnceEnqueued,
} from './draftInputs/shared';

const logger = createDevLogger('PostScreenView', false);

const noop = async () => {};

const HIGHLIGHT_DURATION_MS = 5000;
const isAppForeground = () => AppState.currentState === 'active';

interface ChatThreadHandle {
  posts: db.Post[];
  scrollToPost: (postId: string, viewPosition?: number) => void;
  highlightPost: (postId: string) => void;
}

const FocusedPostContext = createContext<{
  focusedPost: db.Post | null;
  setFocusedPost: (post: db.Post | null) => void;
}>(
  (() => {
    let focusedPost: db.Post | null = null;
    return {
      focusedPost,
      setFocusedPost: (post: db.Post | null) => {
        focusedPost = post;
      },
    };
  })()
);

interface ChannelContext {
  group: db.Group | null;
  editingPost?: db.Post;
  setEditingPost?: (post: db.Post | undefined) => void;
  negotiationMatch: boolean;
  onPressRetry?: (post: db.Post) => Promise<void>;
  onPressDelete: (post: db.Post) => void;
  parentEditDraftCallbacks?: {
    getDraft: () => Promise<JSONContent | null>;
    storeDraft: (draft: JSONContent) => Promise<void>;
    clearDraft: () => Promise<void>;
  } | null;
}

interface GalleryDraftInputProps {
  channel: db.Channel;
  editingPost?: db.Post;
  getDraft: (draftType?: GalleryDraftType) => Promise<JSONContent | null>;
  group: db.Group | null;
  clearDraft: (draftType?: GalleryDraftType) => Promise<void>;
  setEditingPost?: (post: db.Post | undefined) => void;
  setShouldBlur: Dispatch<SetStateAction<boolean>>;
  shouldBlur: boolean;
  storeDraft: (
    content: JSONContent,
    draftType?: GalleryDraftType
  ) => Promise<void>;
}

const GalleryDraftInput = memo(function GalleryDraftInput({
  channel,
  editingPost,
  getDraft,
  group,
  clearDraft,
  setEditingPost,
  setShouldBlur,
  shouldBlur,
  storeDraft,
}: GalleryDraftInputProps) {
  const { preparingEdit } = useAttachmentContext();
  const configuration = useMemo(
    () =>
      channel.contentConfiguration == null
        ? undefined
        : ChannelContentConfiguration.draftInput(channel.contentConfiguration)
            .configuration,
    [channel.contentConfiguration]
  );

  const draftInputContext = useMemo(
    (): DraftInputContext => ({
      configuration,
      draftInputRef: { current: null },
      editingPost,
      getDraft,
      group,
      channel,
      clearDraft,
      onPresentationModeChange: noop,
      sendPostFromDraft: async (draft, options) => {
        setEditingPost?.(undefined);
        await store.finalizeAndSendPost(draft, options);
      },
      setEditingPost,
      setShouldBlur,
      shouldBlur,
      storeDraft,
    }),
    [
      configuration,
      editingPost,
      getDraft,
      group,
      channel,
      clearDraft,
      setEditingPost,
      setShouldBlur,
      shouldBlur,
      storeDraft,
    ]
  );

  return preparingEdit ? null : (
    <DraftInputView
      draftInputContext={draftInputContext}
      type={DraftInputId.gallery}
    />
  );
});

export function PostScreenView(
  props: Parameters<typeof PostScreenViewContent>[0]
) {
  const { canUpload } = useAttachmentContext();
  const editingParent =
    props.editingPost?.id === props.parentPost?.id ||
    !props.editingPost?.parentId;
  return (
    <AttachmentDraftsProvider
      key={props.channel.id}
      canUpload={canUpload}
      uploadAsset={store.uploadAsset}
    >
      <EditingAttachmentProvider
        postId={editingParent ? props.editingPost?.id : undefined}
      >
        <PostScreenViewContent {...props} />
      </EditingAttachmentProvider>
    </AttachmentDraftsProvider>
  );
}

function PostScreenViewContent({
  channel,
  group,
  parentPost,
  goBack,
  handleGoToImage,
  handleGoToUserProfile,
  editingPost,
  setEditingPost,
  onPressRetry,
  onPressDelete,
  onGroupAction,
  goToDm,
  goToContextLensRuns,
  goToContextLensRun,
  negotiationMatch,
  selectedPostId,
}: {
  channel: db.Channel;
  parentPost: db.Post | null;
  goBack?: () => void;
  handleGoToImage?: (post: db.Post, uri?: string) => void;
  handleGoToUserProfile: (userId: string) => void;
  onGroupAction: (action: GroupPreviewAction, group: db.Group) => void;
  goToDm: (participants: string[]) => void;
  goToContextLensRuns?: () => void;
  goToContextLensRun?: (params: { botShip: string; lensId: string }) => void;
  selectedPostId?: string | null;
} & ChannelContext) {
  const isWindowNarrow = utils.useIsWindowNarrow();
  const currentUserId = useCurrentUserId();
  const currentUserIsAdmin = utils.useIsAdmin(group?.id ?? '', currentUserId);
  const [groupPreview, setGroupPreview] = useState<db.Group | null>(null);

  // If this screen is showing a single post, this is equivalent to `parentPost`.
  // If this screen is a carousel, this is the currently-focused post
  // (`parentPost` does not change when swiping).
  const [focusedPost, setFocusedPost] = useState<db.Post | null>(parentPost);
  const {
    ownedBotShips,
    localRuns,
    inspection,
    inspectThinking,
    contextLensAvailable,
    contextLensOpen,
    contextLensActive,
    contextLensStream,
    selectedContextLensMessage,
    toggleContextLens,
    clearSelectedContextLensMessage,
    inspectContextLensPost,
    openContextLensForPost,
  } = useContextLensController({
    channel,
    threadId: parentPost?.id,
    isNarrow: isWindowNarrow,
  });

  const [galleryEditShouldBlur, setGalleryEditShouldBlur] = useState(false);

  const mode: 'single' | 'carousel' = useMemo(() => {
    if (Platform.OS === 'web' || !isWindowNarrow) {
      return 'single';
    }

    // If someone taps a ref to a reply, they drill into the specific reply as
    // a full-screen post. In this case, we always want to show the reply as a
    // `single` post.
    if (parentPost?.parentId != null) {
      return 'single';
    }
    return ['gallery'].includes(channel?.type) ? 'carousel' : 'single';
  }, [channel, parentPost, isWindowNarrow]);

  const showEdit = useMemo(() => {
    // For notebook posts, only show edit button in single mode
    if (channel.type === 'notebook' && mode !== 'single') {
      return false;
    }

    // For gallery posts, allow editing in both single and carousel modes
    // since we're editing the currently focused post in the carousel
    if (channel.type === 'gallery' || mode === 'single') {
      return (
        !editingPost &&
        negotiationMatch &&
        (channel.type === 'notebook' || channel.type === 'gallery') &&
        (parentPost?.authorId === currentUserId || currentUserIsAdmin)
      );
    }

    return false;
  }, [
    mode,
    editingPost,
    negotiationMatch,
    channel.type,
    parentPost?.authorId,
    currentUserId,
    currentUserIsAdmin,
  ]);

  const handleEditPress = useCallback(() => {
    setEditingPost?.(focusedPost ?? undefined);
  }, [focusedPost, setEditingPost]);

  const { bottom } = useSafeAreaInsets();

  const isEditingParent = useMemo(() => {
    return editingPost != null && editingPost.id === focusedPost?.id;
  }, [editingPost, focusedPost]);

  const onPressGroupRef = useCallback((group: db.Group) => {
    setGroupPreview(group);
  }, []);

  const { navigateToChannel } = useRootNavigation();

  const handleGroupAction = useCallback(
    (action: GroupPreviewAction, group: db.Group) => {
      onGroupAction(action, group);
      setGroupPreview(null);
    },
    [onGroupAction]
  );

  // Separate draft callbacks for editing the parent post (gallery/notebook).
  // This uses a different key to prevent edit drafts from leaking to
  // BareChatInput, which uses the thread key for reply drafts.
  const parentEditDraftCallbacks = store.usePostDraftCallbacks(
    focusedPost == null
      ? null
      : { draftKey: store.draftKeyFor.postEdit({ postId: focusedPost.id }) }
  );

  const { attachAssets } = useAttachmentContext();

  const handleGoBack = useCallback(() => {
    if (isEditingParent) {
      setEditingPost?.(undefined);
      if (channel.type !== 'notebook') {
        goBack?.();
      } else {
        parentEditDraftCallbacks?.clearDraft();
      }
    } else {
      // The post screen owns its attachment provider. Keep its draft intact
      // during the back transition; unmounting releases the transient state.
      goBack?.();
    }
  }, [
    channel.type,
    goBack,
    isEditingParent,
    setEditingPost,
    parentEditDraftCallbacks,
  ]);

  const { navigateToRef } = useChannelNavigation({
    channelId: channel.id,
  });

  const chatThreadHandleRef = useRef<ChatThreadHandle | null>(null);

  const handleRefPress = useCallback(
    (refChannel: db.Channel, post: db.Post) => {
      const threadHandle = chatThreadHandleRef.current;
      if (threadHandle) {
        const isSameChannel = refChannel.id === channel.id;
        const isSameThread =
          post.parentId === parentPost?.id || post.id === parentPost?.id;
        if (isSameChannel && isSameThread) {
          const hasPost = threadHandle.posts.some((p) => p.id === post.id);
          if (hasPost) {
            threadHandle.scrollToPost(post.id, 0.5);
            threadHandle.highlightPost(post.id);
            return;
          }
        }
      }
      navigateToRef(refChannel, post);
    },
    [navigateToRef, channel.id, parentPost?.id]
  );

  return (
    <NavigationProvider
      onGoToUserProfile={handleGoToUserProfile}
      onPressRef={handleRefPress}
      onPressGroupRef={onPressGroupRef}
      onPressChannelRef={navigateToChannel}
      onPressGoToDm={goToDm}
    >
      <ChannelHeaderItemsProvider>
        <ChannelProvider
          activity={localRuns?.activity}
          value={useMemo(
            () => ({
              channel,
              ownedBotShips,
              inspectThinking: contextLensAvailable
                ? isWindowNarrow
                  ? goToContextLensRuns
                  : inspectThinking
                : undefined,
            }),
            [
              channel,
              ownedBotShips,
              contextLensAvailable,
              isWindowNarrow,
              goToContextLensRuns,
              inspectThinking,
            ]
          )}
        >
          <FocusedPostContext.Provider
            value={useMemo(
              () => ({
                focusedPost,
                setFocusedPost,
              }),
              [focusedPost]
            )}
          >
            <FileDrop
              backgroundColor="$background"
              flex={1}
              dropEnabled={!!isEditingParent && channel.type === 'gallery'}
              onAssetsDropped={attachAssets}
            >
              <View flex={1}>
                <YStack flex={1} backgroundColor={'$background'}>
                  <ConnectedHeader
                    channel={channel}
                    group={group}
                    goBack={handleGoBack}
                    showEditButton={showEdit}
                    goToEdit={handleEditPress}
                    onToggleContextLens={
                      contextLensAvailable
                        ? isWindowNarrow && goToContextLensRuns
                          ? goToContextLensRuns
                          : toggleContextLens
                        : undefined
                    }
                    contextLensOpen={contextLensAvailable && contextLensOpen}
                    contextLensActive={contextLensActive}
                  />
                  <XStack alignItems="stretch" flex={1} position="relative">
                    <YStack flex={1} minWidth={0}>
                      {parentPost &&
                        (isEditingParent && channel.type === 'gallery' ? (
                          <YStack
                            flex={1}
                            backgroundColor="$background"
                            paddingBottom={bottom}
                          >
                            <GalleryDraftInput
                              channel={channel}
                              editingPost={editingPost}
                              getDraft={
                                parentEditDraftCallbacks?.getDraft ??
                                (async () => null)
                              }
                              group={group}
                              clearDraft={
                                parentEditDraftCallbacks?.clearDraft ??
                                (async () => {})
                              }
                              setEditingPost={setEditingPost}
                              setShouldBlur={setGalleryEditShouldBlur}
                              shouldBlur={galleryEditShouldBlur}
                              storeDraft={
                                parentEditDraftCallbacks?.storeDraft ??
                                (async () => {})
                              }
                            />
                          </YStack>
                        ) : mode === 'single' ? (
                          <PostWithAttachments
                            {...{
                              channel,
                              chatThreadHandleRef,
                              editingPost,
                              goBack,
                              group,
                              handleGoToImage,
                              inspectContextLensPost:
                                contextLensAvailable && contextLensOpen
                                  ? inspectContextLensPost
                                  : undefined,
                              openContextLensForPost:
                                contextLensAvailable && !isWindowNarrow
                                  ? openContextLensForPost
                                  : undefined,
                              onGoToBotRun:
                                contextLensAvailable && isWindowNarrow
                                  ? goToContextLensRun
                                  : undefined,
                              negotiationMatch,
                              onPressDelete,
                              onPressRetry,
                              parentEditDraftCallbacks,
                              parentPost,
                              selectedPostId,
                              setEditingPost,
                            }}
                          />
                        ) : (
                          <CarouselPostScreenContent
                            flex={1}
                            width="100%"
                            channelId={channel.id}
                            initialPostId={parentPost.id}
                            channelContext={{
                              editingPost,
                              group,
                              negotiationMatch,
                              onPressDelete,
                              onPressRetry,
                              parentEditDraftCallbacks,
                              setEditingPost,
                            }}
                          />
                        ))}
                    </YStack>
                    {contextLensAvailable &&
                      contextLensOpen &&
                      !isWindowNarrow && (
                        <ContextLensPanel
                          local={localRuns}
                          key={JSON.stringify([
                            channel.id,
                            parentPost?.id,
                            inspection,
                          ])}
                          threadId={parentPost?.id}
                          events={contextLensStream.events}
                          streamStatus={contextLensStream.status}
                          selectedMessage={selectedContextLensMessage}
                          onClearSelectedMessage={
                            clearSelectedContextLensMessage
                          }
                          channelId={channel.id}
                        />
                      )}
                  </XStack>
                  <GroupPreviewSheet
                    group={groupPreview ?? undefined}
                    open={!!groupPreview}
                    onOpenChange={() => setGroupPreview(null)}
                    onActionComplete={handleGroupAction}
                  />
                </YStack>
              </View>
            </FileDrop>
          </FocusedPostContext.Provider>
        </ChannelProvider>
      </ChannelHeaderItemsProvider>
    </NavigationProvider>
  );
}

function ConnectedHeader({
  channel,
  group,
  ...passedProps
}: ForwardingProps<
  typeof ChannelHeader,
  {
    channel: db.Channel;
    group: db.Group | null;
  },
  'channel' | 'group' | 'title' | 'description' | 'showSearchButton' | 'post'
>) {
  const isChatChannel = getIsChatChannel(channel);
  const chatTitle = utils.useChatTitle(channel, group);

  const { focusedPost: parentPost } = useContext(FocusedPostContext);

  const prettyTime = parentPost
    ? makePrettyDayAndTime(new Date(parentPost.receivedAt)).asString
    : '';
  const headerTitle = isChatChannel
    ? `Thread: ${chatTitle || prettyTime}`
    : parentPost?.title && parentPost.title !== ''
      ? parentPost.title
      : 'Post';

  return (
    <ChannelHeader
      channel={channel}
      group={group}
      title={headerTitle}
      preferProvidedTitle={isChatChannel}
      description={''}
      showSearchButton={false}
      post={parentPost ?? undefined}
      {...passedProps}
    />
  );
}

function useMarkThreadAsReadEffect(
  opts: {
    shouldMarkRead: boolean;
    inView: boolean;
    channel: db.Channel;
    parent: db.Post;
    mostRecentlyReceivedReply: db.Post;
    threadUnread: db.ThreadUnreadState | null | undefined;
  } | null
) {
  // Ref captures the latest opts so the read sends the current reply without
  // depending on the unstable inline object identity.
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });
  const markRead = useCallback(() => {
    const current = optsRef.current;
    if (current == null) return;
    store.markThreadRead({
      channel: current.channel,
      parentPost: current.parent,
      post: current.mostRecentlyReceivedReply,
    });
  }, []);

  // Marks read when the thread's unread activity (pushed unread/notify state)
  // is set, and again when sync delivers a newer reply. A failed read rolls the
  // unread back unchanged and is not retried until there is new activity.
  const latestReplyId = opts?.mostRecentlyReceivedReply.id ?? null;
  const unreadStamp = readAttemptStamp(opts?.threadUnread, null);
  useMarkReadInView({
    canMarkRead: !!opts?.shouldMarkRead && hasUnreadActivity(opts.threadUnread),
    inView: opts?.inView ?? false,
    stamp: `${latestReplyId}:${unreadStamp}`,
    markRead,
  });
}

function SinglePostView({
  channel,
  chatThreadHandleRef,
  group,
  editingPost,
  goBack,
  handleGoToImage,
  inspectContextLensPost,
  openContextLensForPost,
  onGoToBotRun,
  negotiationMatch,
  onPressDelete,
  onPressRetry,
  parentEditDraftCallbacks,
  parentPost,
  selectedPostId,
  setEditingPost,
}: {
  channel: db.Channel;
  chatThreadHandleRef?: React.MutableRefObject<ChatThreadHandle | null>;
  editingPost?: db.Post;
  goBack?: () => void;
  group: db.Group | null;
  handleGoToImage?: (post: db.Post, uri?: string) => void;
  inspectContextLensPost?: (post: db.Post) => void;
  openContextLensForPost?: (post: db.Post) => void;
  onGoToBotRun?: (params: { botShip: string; lensId: string }) => void;
  negotiationMatch: boolean;
  onPressDelete: (post: db.Post) => void;
  onPressRetry?: (post: db.Post) => Promise<void>;
  parentEditDraftCallbacks?: {
    getDraft: () => Promise<JSONContent | null>;
    storeDraft: (draft: JSONContent) => Promise<void>;
    clearDraft: () => Promise<void>;
  } | null;
  parentPost: db.Post;
  selectedPostId?: string | null;
  setEditingPost?: (post: db.Post | undefined) => void;
}) {
  const groupMembers = group?.members ?? [];
  const groupRoles = group?.roles ?? [];
  const { focusedPost } = useContext(FocusedPostContext);
  const isFocusedPost = focusedPost?.id === parentPost.id;
  const isUserActive = useIsUserActive();

  const scrollerRef = useRef<{
    scrollToStart: (opts: { animated?: boolean }) => void;
    scrollToEnd: (opts: { animated?: boolean }) => void;
    scrollToPost: (params: {
      postId: string;
      animated?: boolean;
      viewPosition?: number;
    }) => void;
  }>(null);

  const { getDraft, storeDraft, clearDraft } = store.usePostDraftCallbacks({
    draftKey: store.draftKeyFor.thread({ parentPostId: parentPost.id }),
  });
  const replyDraftInputRef = useRef<DraftInputHandle>(null);

  // The unread state when the thread was entered: it places the unread
  // divider and the reply the thread opens on, neither of which should move
  // as the thread is marked read.
  const [threadUnreadSnapshot, setThreadUnreadSnapshot] = useState<{
    parentId: string;
    unread: db.ThreadUnreadState | null;
  } | null>(null);
  useEffect(() => {
    let isCurrent = true;
    db.getThreadUnreadState({ parentId: parentPost.id })
      .catch((error) => {
        logger.trackError('failed to initialize thread unread', error);
        return null;
      })
      .then((unread) => {
        if (isCurrent) {
          setThreadUnreadSnapshot({
            parentId: parentPost.id,
            unread: unread ?? null,
          });
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [parentPost.id]);
  const hasThreadUnreadSnapshot =
    threadUnreadSnapshot?.parentId === parentPost.id;
  const initialThreadUnread = hasThreadUnreadSnapshot
    ? threadUnreadSnapshot.unread
    : null;

  const { data: liveThreadUnread } = store.useLiveThreadUnreadByParentId(
    parentPost.id
  );

  // A thread the cache can show is shown before it is fetched or marked
  // read; both write enough to the database to hold up its first layout. See
  // `handleThreadShown` below.
  const [threadSyncReleasedFor, setThreadSyncReleasedFor] = useState<
    string | null
  >(null);
  const [shownThreadId, setShownThreadId] = useState<string | null>(null);
  const threadQuery = store.useThreadPosts({
    postId: parentPost.id,
    authorId: parentPost.authorId,
    channelId: channel.id,
    syncEnabled: threadSyncReleasedFor === parentPost.id,
  });
  const { data: threadPosts, isLoading: isLoadingThreadPosts } = threadQuery;

  const { data: showDeleteMarkers = false } = store.useShowDeleteMarkers();
  const includeDeletedPosts =
    configurationFromChannel(channel).includeDeletedPosts && showDeleteMarkers;
  const visibleThreadPosts = useMemo(
    () =>
      includeDeletedPosts
        ? threadPosts
        : threadPosts?.filter((post) => !post.isDeleted),
    [includeDeletedPosts, threadPosts]
  );
  const selectedReplyIsHidden = Boolean(
    !includeDeletedPosts &&
    selectedPostId &&
    threadPosts?.some((post) => post.id === selectedPostId && post.isDeleted)
  );

  const posts = useMemo(() => {
    return parentPost ? [...(visibleThreadPosts ?? []), parentPost] : null;
  }, [parentPost, visibleThreadPosts]);

  const screenIsFocused = useIsFocused();
  const appStatus = useAppStatus();
  const threadTelemetryView = useMemo(
    () => ({
      queryReplies: threadPosts,
      listReplies: visibleThreadPosts ?? [],
      includeDeleted: includeDeletedPosts,
      queryStatus: threadQuery.status,
      fetchStatus: threadQuery.fetchStatus,
      dataUpdatedAt: threadQuery.dataUpdatedAt,
      errorUpdatedAt: threadQuery.errorUpdatedAt,
      parentReplyCount: parentPost.replyCount,
    }),
    [
      threadPosts,
      visibleThreadPosts,
      includeDeletedPosts,
      threadQuery.status,
      threadQuery.fetchStatus,
      threadQuery.dataUpdatedAt,
      threadQuery.errorUpdatedAt,
      parentPost.replyCount,
    ]
  );
  store.useThreadCatchupTelemetry({
    postId: parentPost.id,
    channelId: channel.id,
    active: screenIsFocused && isFocusedPost && appStatus === 'active',
    isForeground: isAppForeground,
    view: threadTelemetryView,
  });

  const currentUserId = useCurrentUserId();
  const [activeMessage, setActiveMessage] = useState<db.Post | null>(null);
  const [inputShouldBlur, setInputShouldBlur] = useState(false);

  const isEditingParent = useMemo(() => {
    return editingPost && editingPost.id === parentPost?.id;
  }, [editingPost, parentPost]);
  const canWrite = utils.useCanWrite(channel, currentUserId);
  const postsWithoutParent = useMemo(
    () => posts?.filter((p) => p.id !== parentPost?.id) ?? [],
    [posts, parentPost]
  );
  const isChatChannel = channel ? getIsChatChannel(channel) : true;

  // --- Chat-thread highlight + fast-path handle ---
  const [highlightPostId, setHighlightPostId] = useState<string | null>(null);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const highlightPost = useCallback((postId: string) => {
    setHighlightPostId(postId);
    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = setTimeout(() => {
      setHighlightPostId(null);
    }, HIGHLIGHT_DURATION_MS);
  }, []);

  // Keep chatThreadHandleRef in sync (chat threads only).
  // useLayoutEffect ensures the ref is populated before paint so
  // handleRefPress can read it synchronously during the same frame.
  useLayoutEffect(() => {
    if (!chatThreadHandleRef) return;

    if (isChatChannel && posts) {
      chatThreadHandleRef.current = {
        posts,
        scrollToPost: (postId: string, viewPosition?: number) => {
          scrollerRef.current?.scrollToPost({
            postId,
            animated: true,
            viewPosition,
          });
        },
        highlightPost,
      };
    } else {
      chatThreadHandleRef.current = null;
    }

    return () => {
      chatThreadHandleRef.current = null;
    };
  }, [chatThreadHandleRef, isChatChannel, posts, highlightPost]);

  // Clear pending highlight timer on unmount.
  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  // Compute a ScrollAnchor from selectedPostId for chat threads.
  // This wires into Scroller's anchor initialization, giving us retry/recovery
  // for unmeasured items instead of a one-shot imperative scroll.
  // Without a selected reply, a chat thread opens on its first unread reply,
  // as a chat opens on its first unread post. A reply that has not loaded yet
  // is waited for like any anchor, so the anchor never changes under a thread
  // already on screen.
  const firstUnreadReplyId =
    (initialThreadUnread?.count ?? 0) > 0
      ? (initialThreadUnread?.firstUnreadPostId ?? null)
      : null;
  // A first unread reply that was deleted is not shown, so the thread opens
  // on the next reply that is. Otherwise it waited for an anchor the list
  // never draws.
  const openingUnreadReplyId = useMemo(() => {
    const firstUnread = firstUnreadReplyId
      ? threadPosts?.find((post) => post.id === firstUnreadReplyId)
      : undefined;
    if (!firstUnread?.isDeleted || includeDeletedPosts) {
      return firstUnreadReplyId;
    }
    let next: db.Post | null = null;
    for (const post of visibleThreadPosts ?? []) {
      if (
        post.sentAt > firstUnread.sentAt &&
        (!next || post.sentAt < next.sentAt)
      ) {
        next = post;
      }
    }
    return next?.id ?? null;
  }, [
    firstUnreadReplyId,
    includeDeletedPosts,
    threadPosts,
    visibleThreadPosts,
  ]);
  const threadAnchor: ScrollAnchor | null = useMemo(() => {
    if (isChatChannel && selectedPostId && !selectedReplyIsHidden) {
      return { type: 'selected', postId: selectedPostId };
    }
    if (isChatChannel && openingUnreadReplyId) {
      return { type: 'unread', postId: openingUnreadReplyId };
    }
    return null;
  }, [
    isChatChannel,
    openingUnreadReplyId,
    selectedPostId,
    selectedReplyIsHidden,
  ]);

  const handleThreadShown = useCallback(() => {
    setShownThreadId(parentPost.id);
    setThreadSyncReleasedFor(parentPost.id);
  }, [parentPost.id]);
  // The fetch waits for the list to show only when the cache can show it:
  // the cached replies include the one the thread opens on, and are not
  // fewer than the thread has. Otherwise the list is waiting on the fetch,
  // or would show a stale thread with the rest landing under it, so it starts
  // now.
  const openingReplyId = threadAnchor?.postId;
  const cacheCannotShowThread =
    threadQuery.status === 'error' ||
    (threadQuery.status === 'success' &&
      hasThreadUnreadSnapshot &&
      (!threadPosts?.length ||
        threadPosts.length < (parentPost.replyCount ?? 0) ||
        (!!openingReplyId &&
          !threadPosts.some((post) => post.id === openingReplyId))));
  if (cacheCannotShowThread && threadSyncReleasedFor !== parentPost.id) {
    setThreadSyncReleasedFor(parentPost.id);
  }

  // Trigger the 5s temporary highlight when selectedPostId changes.
  // Scrolling is handled by the anchor via useAnchorScrollLock.
  useEffect(() => {
    if (isChatChannel && selectedPostId && !selectedReplyIsHidden) {
      highlightPost(selectedPostId);
    }
  }, [isChatChannel, selectedPostId, selectedReplyIsHidden, highlightPost]);

  const containingProperties: Partial<
    React.ComponentPropsWithoutRef<typeof View>
  > = useMemo(() => {
    return isChatChannel
      ? {}
      : {
          width: '100%',
          marginHorizontal: 'auto',
          maxWidth: 600,
        };
  }, [isChatChannel]);
  const scrollToNewReply = useCallback(() => {
    requestAnimationFrame(() => {
      scrollerRef.current?.scrollToEnd({ animated: true });
    });
  }, []);

  const hasLoadedReplies = !!(posts && channel && parentPost);
  // Only mark thread as read when user is actively using the app (not idle)
  useMarkThreadAsReadEffect(
    channel == null || parentPost == null || threadPosts?.[0] == null
      ? null
      : {
          channel,
          mostRecentlyReceivedReply: threadPosts[0],
          parent: parentPost,
          shouldMarkRead:
            isFocusedPost &&
            hasLoadedReplies &&
            isUserActive &&
            shownThreadId === parentPost.id,
          inView: isFocusedPost,
          threadUnread: liveThreadUnread,
        }
  );

  const sendFromThreadComposer = useCallback(
    async (draft: domain.PostDataDraft, options?: DraftSendOptions) => {
      setEditingPost?.(undefined);
      if (draft.isEdit) {
        await store.finalizeAndSendPost(draft, options);
        return;
      }

      draft.replyToPostId = parentPost.id;
      await store.finalizeAndSendPost(
        draft,
        options?.scrollHandled
          ? options
          : scrollOnceEnqueued(options, scrollToNewReply)
      );
    },
    [parentPost, scrollToNewReply, setEditingPost]
  );

  const startReplyDraft = useCallback((mode?: 'text' | 'link') => {
    replyDraftInputRef.current?.startDraft?.(mode);
  }, []);

  const canRenderReplyInput =
    negotiationMatch &&
    canWrite &&
    !(
      isEditingParent &&
      (channel.type === 'notebook' || channel.type === 'gallery')
    );
  const hasDockedReplyInput = canRenderReplyInput && isChatChannel;
  const { bottom } = useSafeAreaInsets();
  const { contentInsets } = useConversationInsets({
    hasFloatingComposer: false,
    hasTransparentHeader: isChatChannel,
  });
  // Native docked composers include the home-indicator inset. Web composers
  // stay inline, so the screen still owns its bottom safe-area clearance.
  const screenBottomInset =
    hasDockedReplyInput && Platform.OS !== 'web' ? undefined : bottom;

  const threadComposerContext = useMemo(
    (): DraftInputContext => ({
      canStartDraft: canRenderReplyInput && !editingPost,
      channel,
      clearDraft,
      draftInputRef: replyDraftInputRef,
      editingPost,
      getDraft,
      group,
      sendPostFromDraft: sendFromThreadComposer,
      setEditingPost,
      setShouldBlur: setInputShouldBlur,
      shouldBlur: inputShouldBlur,
      startDraft: startReplyDraft,
      storeDraft,
      replyToPost: { id: parentPost.id },
    }),
    [
      canRenderReplyInput,
      channel,
      clearDraft,
      editingPost,
      getDraft,
      group,
      sendFromThreadComposer,
      setEditingPost,
      inputShouldBlur,
      startReplyDraft,
      storeDraft,
      parentPost.id,
    ]
  );

  const { preparingEdit } = useAttachmentContext();
  const replyInput = canRenderReplyInput ? (
    <BareChatInput
      ref={replyDraftInputRef}
      {...threadComposerContext}
      placeholder="Reply"
      channelId={threadComposerContext.channel.id}
      groupId={threadComposerContext.channel.groupId}
      groupMembers={groupMembers}
      groupRoles={groupRoles}
      channelType="chat"
      showAttachmentButton={isChatChannel}
      showInlineAttachments
      shouldAutoFocus={
        (isChatChannel && parentPost?.replyCount === 0) || !!editingPost
      }
    />
  ) : null;

  return (
    <ConversationLayout
      enabled={!!hasDockedReplyInput}
      bottomInset={screenBottomInset}
    >
      {/* Thread composer context sends new drafts as replies; edits preserve their original target. */}
      <DraftInputContextProvider value={threadComposerContext}>
        {parentPost ? (
          <DetailView
            post={parentPost}
            channel={channel}
            initialPostUnread={initialThreadUnread}
            anchor={threadAnchor}
            onPressImage={handleGoToImage}
            editingPost={editingPost}
            setEditingPost={setEditingPost}
            onPressRetry={onPressRetry}
            onPressDelete={onPressDelete}
            // Replies wait for the unread snapshot, so the thread is first
            // laid out on the reply it opens on instead of rebuilt there.
            posts={hasThreadUnreadSnapshot ? postsWithoutParent : undefined}
            goBack={goBack}
            activeMessage={activeMessage}
            setActiveMessage={setActiveMessage}
            highlightPostId={highlightPostId}
            scrollerRef={scrollerRef}
            inspectContextLensPost={inspectContextLensPost}
            onOpenContextLens={openContextLensForPost}
            onGoToBotRun={onGoToBotRun}
            contentInsets={contentInsets}
            isLoading={isLoadingThreadPosts}
            onReadyToDisplay={handleThreadShown}
          />
        ) : null}

        {replyInput && (
          <ConversationComposerPlacement
            enabled={hasDockedReplyInput}
            avoidKeyboard={!hasDockedReplyInput}
            contentProps={containingProperties}
            inlineID="reply-container"
          >
            {replyInput}
          </ConversationComposerPlacement>
        )}
      </DraftInputContextProvider>
      {!negotiationMatch && channel && canWrite && (
        <View
          position={isChatChannel ? undefined : 'absolute'}
          bottom={0}
          width="90%"
          alignItems="center"
          justifyContent="center"
          backgroundColor="$secondaryBackground"
          borderRadius="$xl"
          padding="$l"
        >
          <Text>
            Your ship&apos;s version of the Sato app doesn&apos;t match the
            channel host.
          </Text>
        </View>
      )}

      {/* Notebook editing handled here; gallery editing is at PostScreenView level */}
      {parentPost &&
      isEditingParent &&
      !preparingEdit &&
      channel.type === 'notebook' ? (
        <View
          position="absolute"
          top={0}
          left={0}
          right={0}
          bottom={0}
          backgroundColor="$background"
        >
          <BigInput
            channelType={urbit.getChannelType(parentPost.channelId)}
            channelId={parentPost?.channelId}
            editingPost={editingPost}
            setEditingPost={setEditingPost}
            shouldBlur={inputShouldBlur}
            setShouldBlur={setInputShouldBlur}
            sendPostFromDraft={async (draft, options) => {
              setEditingPost?.(undefined);
              await store.finalizeAndSendPost(draft, options);
            }}
            getDraft={parentEditDraftCallbacks?.getDraft ?? (async () => null)}
            storeDraft={
              parentEditDraftCallbacks?.storeDraft ?? (async () => {})
            }
            clearDraft={
              parentEditDraftCallbacks?.clearDraft ?? (async () => {})
            }
            groupMembers={groupMembers}
            groupRoles={groupRoles}
          />
        </View>
      ) : null}
    </ConversationLayout>
  );
}

function CarouselPostScreenContent({
  channelId,
  initialPostId,
  ...passedProps
}: ForwardingProps<
  typeof PresentationalCarouselPostScreenContent,
  {
    channelId: string;
    initialPostId: string;
  },
  'posts' | 'channel' | 'initialPostIndex' | 'fetchNewerPage' | 'fetchOlderPage'
>) {
  const {
    posts,
    query: { fetchNextPage, fetchPreviousPage },
  } = store.useChannelPosts({
    enabled: true,
    channelId: channelId,
    count: 10,
    mode: 'around',
    cursorPostId: initialPostId,
    firstPageCount: 50,
    filterDeleted: true,
  });
  const { data: channel } = store.useChannel({ id: channelId });

  const initialPostIndex = useMemo(() => {
    let index: number | undefined = undefined;
    if (posts != null) {
      index = posts.findIndex((p) => p.id === initialPostId);
    }
    if (index === -1) {
      index = undefined;
    }
    return index;
  }, [posts, initialPostId]);

  return (
    <PresentationalCarouselPostScreenContent
      {...{
        posts: posts ?? null,
        channel: channel ?? null,
        initialPostIndex,
        fetchNewerPage: fetchNextPage,
        fetchOlderPage: fetchPreviousPage,
        ...passedProps,
      }}
    />
  );
}

export function PresentationalCarouselPostScreenContent({
  posts,
  channel,
  initialPostIndex,
  fetchNewerPage,
  fetchOlderPage,
  channelContext,
  ...passedProps
}: ForwardingProps<
  typeof YStack,
  {
    posts: db.Post[] | null;
    channel: db.Channel | null;
    initialPostIndex?: number;
    fetchNewerPage: () => void;
    fetchOlderPage: () => void;
    channelContext: ChannelContext;
  }
>) {
  const [visibleIndex, setVisibleIndex] = useState(initialPostIndex ?? 0);

  /*
   * Without this `useDebounceValue`, the header will flicker when adding
   * older posts. With `maintainVisibleContentPosition`, adding new posts to the
   * beginning of the scroll yields a frame where the visible index is
   * incorrect (i.e. a frame between updating content height/offset and
   * receiving the corresponding `onScroll`).
   */
  const headerPost = useDebouncedValue(
    posts?.[visibleIndex],
    10 // found through experimentation
  );

  const { setFocusedPost } = useContext(FocusedPostContext);
  useEffect(() => {
    setFocusedPost(headerPost ?? null);
  }, [headerPost, setFocusedPost]);

  // `Carousel's `onStartReached`/`onEndReached` are called once per unique
  // `children` value (a React Native quirk). If we don't memoize this children
  // list, `onStartReached`/`onEndReached` are called inconsistently on
  // `Carousel`.
  const carouselChildren = useMemo(
    () =>
      channel != null &&
      posts?.map((post) => (
        <CarouselPost
          key={post.id}
          {...{
            ...channelContext,
            channel,
            parentPost: post,
          }}
        />
      )),
    [posts, channel, channelContext]
  );

  return channel && posts?.length ? (
    <YStack {...passedProps}>
      <Carousel
        flex={1}
        onVisibleIndexChange={setVisibleIndex}
        initialVisibleIndex={initialPostIndex}
        scrollDirection="horizontal"
        hideOverlayOnTap={false}
        flatListProps={{
          onEndReached: fetchNewerPage,
          onStartReached: fetchOlderPage,
          initialNumToRender: 3,
          maxToRenderPerBatch: 3,
          windowSize: 3,
          keyboardShouldPersistTaps: 'handled',
          scrollEnabled: !channelContext.editingPost,
          // Fix for: TextInput loses focus in FlatList on Android
          // see: https://github.com/facebook/react-native/issues/23916#issuecomment-472854627
          removeClippedSubviews: false,
        }}
      >
        {carouselChildren}
      </Carousel>
    </YStack>
  ) : null;
}

function CarouselPostWithAttachments({
  parentPost,
  editingPost,
  ...props
}: { channel: db.Channel; parentPost: db.Post } & ChannelContext) {
  return (
    <Carousel.Item flex={1}>
      <PostWithAttachments
        {...props}
        parentPost={parentPost}
        editingPost={
          editingPost?.parentId === parentPost.id ? editingPost : undefined
        }
      />
    </Carousel.Item>
  );
}
const CarouselPost = memo(CarouselPostWithAttachments);

function PostWithAttachments(props: Parameters<typeof SinglePostView>[0]) {
  const content = (
    <EditingAttachmentProvider
      postId={
        props.editingPost?.parentId &&
        props.editingPost.id !== props.parentPost.id
          ? props.editingPost.id
          : undefined
      }
    >
      <PostContent {...props} />
    </EditingAttachmentProvider>
  );
  return props.channel.type === 'gallery' ? (
    <ScopedAttachmentProvider id={props.parentPost.id}>
      {content}
    </ScopedAttachmentProvider>
  ) : (
    content
  );
}

function PostContent(props: Parameters<typeof SinglePostView>[0]) {
  const { attachAssets } = useAttachmentContext();
  return (
    <FileDrop flex={1} onAssetsDropped={attachAssets}>
      <ScrollContextProvider>
        <SinglePostView {...props} />
      </ScrollContextProvider>
    </FileDrop>
  );
}
