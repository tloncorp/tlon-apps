import { useIsFocused } from '@react-navigation/native';
import {
  ChannelContentConfiguration,
  getBotUserIdForUser,
  isDmChannelId,
  isGroupDmChannelId,
} from '@tloncorp/api';
import { desig } from '@tloncorp/api/lib/urbit';
import { JSONContent } from '@tloncorp/api/urbit';
import {
  Attachment,
  DraftInputId,
  createDevLogger,
  finalizeAndSendPost,
  isChatChannel as getIsChatChannel,
  hasMainChannelUnreadActivity,
  readAttemptStamp,
  uploadAsset,
  useLiveThreadUnreadsByChannel,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as domain from '@tloncorp/shared/domain';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useIsWindowNarrow } from '@tloncorp/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import {
  AnimatePresence,
  View,
  XStack,
  YStack,
  getTokens,
  getVariableValue,
  useTheme,
} from 'tamagui';

import { useBotSettingsDraftStore } from '../../../features/settings/bot/botSettingsDraftStore';
import { useIsUserActive } from '../../../hooks/useUserActivity';
import { useTopLevelTabBarClearance } from '../../../navigation/useTopLevelTabBarContentInset';
import { useRootNavigation } from '../../../navigation/utils';
import type { ChannelShareIntent } from '../../../types/shareIntent';
import { normalizeUploadIntent } from '../../../utils/filepicker';
import { useContact, useCurrentUserId } from '../../contexts/appDataContext';
import { useAttachmentContext } from '../../contexts/attachment';
import { ChannelProvider } from '../../contexts/channel';
import { GroupsProvider } from '../../contexts/groups';
import { NavigationProvider } from '../../contexts/navigation';
import { PostCollectionContext } from '../../contexts/postCollection';
import { ScrollContextProvider } from '../../contexts/scroll';
import { useChannelShareIntent } from '../../contexts/shareIntent';
import { ThreadUnreadsProvider } from '../../contexts/threadUnreads';
import * as utils from '../../utils';
import { FileDrop } from '../FileDrop';
import { supportsLiquidGlass } from '../GlassSurface';
import { GroupPreviewAction, GroupPreviewSheet } from '../GroupPreviewSheet';
import { PostCollectionView } from '../PostCollectionView';
import SystemNotices, { hasRelevantJoinRequests } from '../SystemNotices';
import { AgentOnboardingBackTooltip } from '../Wayfinding/Notices';
import {
  floatingPinnedPostBannerClearance,
  getPostCollectionTopInset,
  useConversationInsets,
} from '../conversationScrollChrome';
import { DraftInputContext } from '../draftInputs';
import {
  DraftInputContextProvider,
  DraftInputHandle,
  GalleryDraftType,
  scrollOnceEnqueued,
} from '../draftInputs/shared';
import { PostCollectionHandle } from '../postCollectionViews/shared';
import {
  BotBaubleHeader,
  type BotBaubleAction,
  useBotBaubleHeaderHeight,
} from './BotBaubleHeader';
import { ChannelHeader, ChannelHeaderItemsProvider } from './ChannelHeader';
import { ContextLensPanel, useContextLensController } from './ContextLens';
import { DmInviteOptions } from './DmInviteOptions';
import { DraftInputView } from './DraftInputView';
import { ConversationLayout } from './ConversationLayout';
import { PinnedPostBanner } from './PinnedPostBanner';
import { PostView } from './PostView';
import { ProjectEmptyChat } from './ProjectEmptyChat';
import { type ChannelProject, ProjectPinsBar } from './ProjectPinsBar';
import { ReadOnlyNotice } from './ReadOnlyNotice';
import {
  findAgentOnboardingOrientationCompletePostId,
  isAgentOnboardingFirstGroupRequestPost,
} from './postVisibility';
import { useMarkReadInView } from './useMarkReadInView';

const THREAD_UNREAD_OVERLAY_CHANNEL_TYPES: db.ChannelType[] = [
  'chat',
  'dm',
  'groupDm',
  'notebook',
];
const HEADER_LOADING_SHOW_DELAY_MS = 180;
const HEADER_LOADING_MIN_VISIBLE_MS = 420;
const IMAGE_FILE_EXTENSION_REGEX =
  /\.(png|jpe?g|gif|webp|heic|heif|bmp|tiff?)$/i;
const shareIntentLogger = createDevLogger('shareIntent', true);

const isLikelyImageFile = (file: NonNullable<ChannelShareIntent['file']>) => {
  if (file.mimeType?.startsWith('image/')) {
    return true;
  }
  const sourceName = file.fileName || file.path;
  return IMAGE_FILE_EXTENSION_REGEX.test(sourceName);
};

function combineSharedText(intent: ChannelShareIntent): string | null {
  const text = intent.text?.trim() || null;
  const url = intent.webUrl?.trim() || null;
  if (!text) return url;
  return url && !text.includes(url) ? `${text}\n${url}` : text;
}

type SharedTextDraftKind = 'attachment' | 'link' | 'text';

type ProcessedShareIntent = {
  draftMode?: 'text' | 'link';
  uploadIntent: Attachment.UploadIntent | null;
};

const uploadIntentFromShareIntentFile = (
  file: NonNullable<ChannelShareIntent['file']>
): Attachment.UploadIntent | null => {
  const localUri = file.path?.trim();
  if (!localUri) {
    return null;
  }

  if (isLikelyImageFile(file)) {
    return {
      type: 'image',
      asset: {
        uri: localUri,
        width: file.width ?? 0,
        height: file.height ?? 0,
        fileSize: file.size ?? undefined,
        mimeType: file.mimeType ?? undefined,
      },
    };
  }

  return {
    type: 'fileUri',
    localUri,
    name: file.fileName || localUri.split('/').pop(),
    size: file.size ?? -1,
    mimeType: file.mimeType ?? undefined,
    voiceMemo: false,
  };
};

function usePrefillDraftFromShareIntent({
  channelId,
  disabled,
  appendSharedTextToDraft,
  didProcessShareIntent,
}: {
  channelId: string;
  disabled: boolean;
  appendSharedTextToDraft: (
    text: string,
    kind: SharedTextDraftKind
  ) => Promise<void>;
  didProcessShareIntent: (result: ProcessedShareIntent) => void;
}) {
  const { pendingShareIntent, popShareIntent } = useChannelShareIntent();
  const { attachAssets } = useAttachmentContext();
  const processingShareIntentIdRef = useRef<number | null>(null);
  const [activeShareIntent, setActiveShareIntent] =
    useState<ChannelShareIntent | null>(null);

  useEffect(() => {
    processingShareIntentIdRef.current = null;
    setActiveShareIntent(null);
  }, [channelId]);

  // Claim the pending share into local state before popping it from context.
  useEffect(() => {
    if (
      disabled ||
      activeShareIntent ||
      pendingShareIntent?.channelId !== channelId
    ) {
      return;
    }

    const nextShareIntent = popShareIntent(channelId);
    if (!nextShareIntent) return;

    setActiveShareIntent(nextShareIntent);
  }, [
    channelId,
    activeShareIntent,
    disabled,
    pendingShareIntent,
    popShareIntent,
  ]);

  const processIntent = useCallback(
    async (intent: ChannelShareIntent, signal: { cancelled: boolean }) => {
      const rawUploadIntent = intent.file
        ? uploadIntentFromShareIntentFile(intent.file)
        : null;
      const sharedText = combineSharedText(intent);
      const text = intent.text?.trim() || null;
      const url = intent.webUrl?.trim() || null;

      if (!rawUploadIntent && !sharedText) return;

      const { uploadIntent, errorMessage } = rawUploadIntent
        ? await normalizeUploadIntent(rawUploadIntent)
        : { uploadIntent: null, errorMessage: null };

      if (signal.cancelled) return;

      if (errorMessage) {
        shareIntentLogger.log(`Unable to attach shared file: ${errorMessage}`);
        Alert.alert('Unable to attach', errorMessage);
      }

      if (!uploadIntent && !sharedText) return;

      if (uploadIntent) {
        if (sharedText) {
          await appendSharedTextToDraft(sharedText, 'attachment');
          if (signal.cancelled) return;
        }

        attachAssets([uploadIntent]);
        didProcessShareIntent({ uploadIntent });
        return;
      }

      if (sharedText == null) return;

      const draftMode = !!url && (!text || text === url) ? 'link' : 'text';

      await appendSharedTextToDraft(sharedText, draftMode);
      if (signal.cancelled) return;

      didProcessShareIntent({ draftMode, uploadIntent: null });
    },
    [appendSharedTextToDraft, attachAssets, didProcessShareIntent]
  );

  // Process the active share from local state so popping context state can't interrupt it.
  useEffect(() => {
    if (disabled || !activeShareIntent) return;
    if (processingShareIntentIdRef.current === activeShareIntent.createdAt)
      return;

    processingShareIntentIdRef.current = activeShareIntent.createdAt;
    const signal = { cancelled: false };

    processIntent(activeShareIntent, signal)
      .catch((err) => {
        shareIntentLogger.error(
          'Failed to prefill shared content in channel',
          err
        );
      })
      .then(() => {
        if (!signal.cancelled) setActiveShareIntent(null);
      })
      .finally(() => {
        if (
          processingShareIntentIdRef.current === activeShareIntent.createdAt
        ) {
          processingShareIntentIdRef.current = null;
        }
      });

    return () => {
      signal.cancelled = true;
    };
  }, [activeShareIntent, disabled, processIntent]);
}

interface ChannelProps {
  channel: db.Channel;
  initialChannelUnread?: db.ChannelUnread | null;
  /** Called once the list's first screen of posts is on display. */
  onFirstScreenShown?: () => void;
  showingPreview?: boolean;
  selectedPostId?: string | null;
  posts: db.Post[] | null;
  group: db.Group | null;
  groupIsLoading?: boolean;
  goBack: () => void;
  /**
   * The channel is a top-level tab's own screen: it has nothing to go back to,
   * and the floating tab bar would otherwise cover its message input.
   */
  isTopLevelTab?: boolean;
  /** Something drawn over the channel, such as the workspace panel, hides it. */
  isCovered?: boolean;
  suppressEmptyState?: boolean;
  suppressAnimatedSendScroll?: boolean;
  pendingThinkingLabel?: string;
  goToChatDetails?: () => void;
  goToPost: (post: db.Post) => void;
  goToDm: (participants: string[]) => void;
  goToGroupSettings: () => void;
  goToMediaViewer: (post: db.Post, imageUri?: string) => void;
  goToSearch: () => void;
  goToBotSettings?: () => void;
  goToScheduledTasks?: () => void;
  goToContextLensRuns?: () => void;
  goToContextLensRun?: (params: { botShip: string; lensId: string }) => void;
  goToUserProfile: (userId: string) => void;
  onLoadNewerPosts?: () => void;
  onLoadOlderPosts?: () => void;
  isLoadingPosts?: boolean;
  loadPostsError?: Error | null;
  onPressRef: (channel: db.Channel, post: db.Post) => void;
  markRead: () => void;
  /**
   * Whether a read sent now would go through. The host owns this, so a read
   * is never tried while it can't be sent: the try would count as made and
   * not be repeated until new activity.
   */
  shouldMarkRead: boolean;
  onGroupAction: (action: GroupPreviewAction, group: db.Group) => void;
  storeDraft: (
    draft: JSONContent,
    draftType?: GalleryDraftType
  ) => Promise<void>;
  clearDraft: (draftType?: GalleryDraftType) => Promise<void>;
  getDraft: (draftType?: GalleryDraftType) => Promise<JSONContent | null>;
  editingPost?: db.Post;
  setEditingPost?: (post: db.Post | undefined) => void;
  onPressRetrySend: (post: db.Post) => Promise<void>;
  onPressRetryLoad: () => void;
  onPressDelete: (post: db.Post) => void;
  negotiationMatch: boolean;
  hasNewerPosts?: boolean;
  hasOlderPosts?: boolean;
  startDraft?: boolean;
  onPressScrollToBottom?: () => void;
  /** Set when the channel is in a project workspace. */
  project?: ChannelProject;
  /** Optional max width for centered message list and composer content. */
  contentMaxWidth?: number;
}

export function Channel({
  channel,
  initialChannelUnread,
  onFirstScreenShown,
  showingPreview,
  posts,
  selectedPostId,
  group,
  groupIsLoading,
  goBack,
  isTopLevelTab,
  isCovered,
  contentMaxWidth,
  suppressEmptyState,
  suppressAnimatedSendScroll,
  pendingThinkingLabel,
  goToChatDetails,
  goToSearch,
  goToBotSettings,
  goToScheduledTasks,
  goToContextLensRuns,
  goToContextLensRun,
  goToMediaViewer,
  goToPost,
  goToDm,
  goToUserProfile,
  goToGroupSettings,
  onLoadNewerPosts,
  onLoadOlderPosts,
  isLoadingPosts,
  loadPostsError,
  markRead,
  shouldMarkRead,
  onPressRef,
  onGroupAction,
  storeDraft,
  clearDraft,
  getDraft,
  editingPost,
  setEditingPost,
  onPressRetryLoad,
  onPressRetrySend,
  onPressDelete,
  negotiationMatch,
  hasNewerPosts,
  hasOlderPosts,
  startDraft,
  onPressScrollToBottom,
  project,
}: ChannelProps) {
  const [inputShouldBlur, setInputShouldBlur] = useState(false);
  const [groupPreview, setGroupPreview] = useState<db.Group | null>(null);
  const [showHeaderLoading, setShowHeaderLoading] = useState(false);
  const headerLoadingShownAtRef = useRef<number | null>(null);
  const headerLoadingShowTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const headerLoadingHideTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const title = utils.useChannelTitle(channel);
  const groups = useMemo(() => (group ? [group] : null), [group]);
  const currentUserId = useCurrentUserId();
  const groupAgents = db.agentGroupAgents.useValue();
  const groupId = group?.id ?? channel.groupId ?? undefined;
  const groupAgentId = groupId ? groupAgents[groupId] : undefined;
  const canWrite = utils.useCanWrite(channel, currentUserId);
  const canRead = utils.useCanRead(channel, currentUserId);
  const isNarrow = useIsWindowNarrow();
  const tabBarClearance = useTopLevelTabBarClearance();
  const inView = useIsFocused() && !isCovered;
  const collectionRef = useRef<PostCollectionHandle>(null);
  const orientationCompletePostId = useMemo(
    () => findAgentOnboardingOrientationCompletePostId(posts, groupAgentId),
    [groupAgentId, posts]
  );
  const hasFirstGroupOnboardingRequest = useMemo(
    () =>
      posts?.some(
        (post) =>
          post.authorId === currentUserId &&
          isAgentOnboardingFirstGroupRequestPost(post)
      ) ?? false,
    [currentUserId, posts]
  );
  const [showOnboardingBackTooltip, setShowOnboardingBackTooltip] =
    useState(false);
  const claimedOnboardingBackTooltipRef = useRef<string | null>(null);
  const {
    value: shownOnboardingBackTooltips,
    isLoading: shownOnboardingBackTooltipsLoading,
  } = db.agentOnboardingBackTooltipShown.useStorageItem();

  useEffect(() => {
    if (
      // The hint points at the back control. A tab root has none, so the
      // one-shot waits for a pushed conversation that does.
      isTopLevelTab ||
      !inView ||
      !isNarrow ||
      shownOnboardingBackTooltipsLoading ||
      !hasFirstGroupOnboardingRequest ||
      !orientationCompletePostId ||
      claimedOnboardingBackTooltipRef.current === orientationCompletePostId ||
      shownOnboardingBackTooltips[orientationCompletePostId]
    ) {
      return;
    }

    claimedOnboardingBackTooltipRef.current = orientationCompletePostId;
    setShowOnboardingBackTooltip(true);
  }, [
    hasFirstGroupOnboardingRequest,
    inView,
    isNarrow,
    isTopLevelTab,
    orientationCompletePostId,
    shownOnboardingBackTooltips,
    shownOnboardingBackTooltipsLoading,
  ]);

  useEffect(() => {
    if (!showOnboardingBackTooltip || !inView || !orientationCompletePostId) {
      return;
    }
    // Persist only after a focused render has actually shown the hint. This
    // avoids consuming the one-shot marker while another screen covers the
    // still-mounted channel.
    void db.agentOnboardingBackTooltipShown.setValue((current) =>
      current[orientationCompletePostId]
        ? current
        : { ...current, [orientationCompletePostId]: true }
    );
  }, [inView, orientationCompletePostId, showOnboardingBackTooltip]);

  useEffect(() => {
    if (!inView) setShowOnboardingBackTooltip(false);
  }, [inView]);

  const isChatChannel = channel ? getIsChatChannel(channel) : true;
  const isDM = isDmChannelId(channel.id);
  const isGroupDm = isGroupDmChannelId(channel.id);
  const isNotebookOrGallery =
    channel.type === 'notebook' || channel.type === 'gallery';
  const readOnlyNoticeType =
    channel.groupId && !group && !groupIsLoading
      ? 'group-deleted'
      : !canRead
        ? 'no-longer-read'
        : !canWrite
          ? 'read-only'
          : !negotiationMatch
            ? isDM
              ? 'dm-mismatch'
              : isGroupDm
                ? 'group-dm-mismatch'
                : 'channel-mismatch'
            : null;
  const canRenderDraftInput = readOnlyNoticeType == null && !channel.isDmInvite;
  const draftInputType = !canRenderDraftInput
    ? null
    : channel.contentConfiguration != null
      ? ChannelContentConfiguration.draftInput(channel.contentConfiguration).id
      : isChatChannel
        ? DraftInputId.chat
        : channel.type === 'gallery'
          ? DraftInputId.gallery
          : channel.type === 'notebook'
            ? DraftInputId.notebook
            : null;
  // For DMs, get the other participant's ID
  const dmRecipientId = useMemo(() => {
    // The owner can open a freshly registered contact before the DM has
    // its first synced member row or the bot-info profile has arrived.
    if (isDM && goToBotSettings) return channel.id;
    if (isDM && channel.members) {
      const otherMember = channel.members.find(
        (member) => member.contactId !== currentUserId
      );
      return otherMember?.contactId;
    }
    return undefined;
  }, [isDM, channel.id, channel.members, currentUserId, goToBotSettings]);

  const handleGoToProfile = useCallback(() => {
    if (dmRecipientId) {
      goToUserProfile(dmRecipientId);
    }
  }, [dmRecipientId, goToUserProfile]);

  const dmContact = useContact(dmRecipientId ?? '');
  const modelRestartShip = useBotSettingsDraftStore(
    (state) => state.modelRestartShip
  );
  const isBotDm =
    channel.type === 'dm' &&
    !!dmRecipientId &&
    (!!goToBotSettings ||
      domain.isBotContact({ id: dmRecipientId, botInfo: dmContact?.botInfo }));
  const botRestarting =
    isBotDm &&
    dmRecipientId === getBotUserIdForUser(currentUserId) &&
    modelRestartShip === desig(currentUserId);

  const onPressGroupRef = useCallback((group: db.Group) => {
    setGroupPreview(group);
  }, []);

  const { navigateToChannel } = useRootNavigation();
  const onPressChannelRef = useCallback(
    (refChannel: db.Channel) => {
      if (refChannel.id === channel.id) {
        return;
      }
      navigateToChannel(refChannel);
    },
    [channel.id, navigateToChannel]
  );

  const handleGroupAction = useCallback(
    (action: GroupPreviewAction, group: db.Group) => {
      onGroupAction(action, group);
      setGroupPreview(null);
    },
    [onGroupAction]
  );

  const { attachAssets } = useAttachmentContext();

  const isUserActive = useIsUserActive();
  const hasLoaded = !!(posts && channel && !showingPreview);
  const shouldCheckThreadUnreadActivity =
    channel?.type === 'dm' ||
    channel?.type === 'groupDm' ||
    (channel?.unread?.notify === true &&
      channel.unread.count === 0 &&
      channel.unread.countWithoutThreads === 0);
  // markChannelRead always reads notes channels deep, so a retry is only
  // warranted when their note (thread) unreads change too
  const readCoversThreads = channel?.id.startsWith('notes/') ?? false;
  const { data: threadUnreads, isFetched: threadUnreadActivityFetched } =
    useLiveThreadUnreadsByChannel(
      shouldCheckThreadUnreadActivity || readCoversThreads
        ? (channel?.id ?? null)
        : null
    );
  const hasChildThreadUnreadActivity =
    shouldCheckThreadUnreadActivity && (threadUnreads?.length ?? 0) > 0;
  const childThreadUnreadActivityKnown =
    !shouldCheckThreadUnreadActivity || threadUnreadActivityFetched;
  const hasUnreadActivity = hasMainChannelUnreadActivity({
    unread: channel?.unread,
    childThreadUnreadActivityKnown,
    hasChildThreadUnreadActivity,
  });
  const currentReadAttemptStamp = readAttemptStamp(
    channel?.unread,
    readCoversThreads ? (threadUnreads ?? []) : null
  );
  const shouldShowPostLoading =
    channel.type !== 'notes' && Boolean(isLoadingPosts);

  useEffect(() => {
    const clearShowTimeout = () => {
      if (headerLoadingShowTimeoutRef.current) {
        clearTimeout(headerLoadingShowTimeoutRef.current);
        headerLoadingShowTimeoutRef.current = null;
      }
    };
    const clearHideTimeout = () => {
      if (headerLoadingHideTimeoutRef.current) {
        clearTimeout(headerLoadingHideTimeoutRef.current);
        headerLoadingHideTimeoutRef.current = null;
      }
    };

    if (shouldShowPostLoading) {
      clearHideTimeout();
      if (showHeaderLoading || headerLoadingShowTimeoutRef.current) {
        return;
      }

      headerLoadingShowTimeoutRef.current = setTimeout(() => {
        headerLoadingShownAtRef.current = Date.now();
        setShowHeaderLoading(true);
        headerLoadingShowTimeoutRef.current = null;
      }, HEADER_LOADING_SHOW_DELAY_MS);
      return;
    }

    clearShowTimeout();
    clearHideTimeout();

    if (!showHeaderLoading) {
      headerLoadingShownAtRef.current = null;
      return;
    }

    const elapsed = headerLoadingShownAtRef.current
      ? Date.now() - headerLoadingShownAtRef.current
      : 0;
    const hideDelay = Math.max(HEADER_LOADING_MIN_VISIBLE_MS - elapsed, 0);

    headerLoadingHideTimeoutRef.current = setTimeout(() => {
      headerLoadingShownAtRef.current = null;
      setShowHeaderLoading(false);
      headerLoadingHideTimeoutRef.current = null;
    }, hideDelay);
  }, [shouldShowPostLoading, showHeaderLoading]);

  useEffect(() => {
    return () => {
      if (headerLoadingShowTimeoutRef.current) {
        clearTimeout(headerLoadingShowTimeoutRef.current);
      }
      if (headerLoadingHideTimeoutRef.current) {
        clearTimeout(headerLoadingHideTimeoutRef.current);
      }
    };
  }, []);

  useMarkReadInView({
    // Only mark as read when user is actively using the app (not idle)
    // This prevents auto-marking on desktop when user is AFK
    canMarkRead:
      shouldMarkRead &&
      hasUnreadActivity &&
      hasLoaded &&
      inView &&
      isUserActive,
    inView,
    stamp: currentReadAttemptStamp,
    markRead,
  });

  const handleRefPress = useCallback(
    (refChannel: db.Channel, post: db.Post) => {
      const postIsLoaded = posts?.some(
        (loadedPost) => loadedPost.id === post.id
      );

      if (
        refChannel.id === channel.id &&
        postIsLoaded &&
        collectionRef.current
      ) {
        // If the post is already loaded, scroll to it and highlight
        collectionRef.current?.scrollToPost?.(post.id, 0.5);
        collectionRef.current?.highlightPost?.(post.id);
        return;
      }

      onPressRef(refChannel, post);
    },
    [onPressRef, posts, channel]
  );

  const { clearAttachments, preparingEdit } = useAttachmentContext();

  const handleImageDrop = useCallback(
    async (uploadIntents: Attachment.UploadIntent[]) => {
      if (channel.type !== 'gallery') {
        attachAssets(uploadIntents);
        return;
      }

      try {
        // Start uploads for gallery channels (uploads are started automatically
        // via useEffect in AttachmentContext for non-gallery channels)
        // Gallery posts can't have more than one attachment. Send each dropped attachment separately.
        for (const uploadIntent of uploadIntents) {
          await uploadAsset(uploadIntent, true);
          const draft: domain.PostDataDraft = {
            channelId: channel.id,
            content: [],
            attachments: [Attachment.fromUploadIntent(uploadIntent)],
            channelType: channel.type,
            replyToPostId: null,
            isEdit: false,
          };
          await finalizeAndSendPost(draft);
        }
      } catch (error) {
        console.error('Error handling image drop:', error);
      } finally {
        clearAttachments();
        for (const intent of uploadIntents) {
          if (intent.type === 'image' && intent.asset.uri.startsWith('blob:')) {
            URL.revokeObjectURL(intent.asset.uri);
          }
        }
      }
    },
    [channel, attachAssets, clearAttachments]
  );

  /** when `null`, input is not shown or presentation is unknown */
  const [draftInputPresentationMode, setDraftInputPresentationMode] = useState<
    null | 'fullscreen' | 'inline'
  >(null);

  const draftInputRef = useRef<DraftInputHandle>(null);

  // Live group refreshes can briefly clear the query result while a new post
  // is inserted. Keep the channel's last matching group available so trusted
  // A2UI does not flash its text fallback or disable its controls mid-message.
  const stableGroupRef = useRef<db.Group | null>(group);
  if (group && (!channel.groupId || group.id === channel.groupId)) {
    stableGroupRef.current = group;
  }
  const stableGroup =
    groupIsLoading && stableGroupRef.current?.id === channel.groupId
      ? stableGroupRef.current
      : group;
  if (!groupIsLoading && !group) {
    stableGroupRef.current = null;
  }

  const canStartDraft =
    canRead &&
    canWrite &&
    negotiationMatch &&
    !(channel.groupId && !stableGroup && !groupIsLoading) &&
    !channel.isDmInvite &&
    !editingPost;

  // Agent setup drives its scroll from the durable post list below. Starting
  // an animated send scroll while that list is preserving its end anchor makes
  // the two corrections visibly fight.
  const scrollToNewMessage = useCallback(() => {
    if (suppressAnimatedSendScroll) return;
    requestAnimationFrame(() => {
      collectionRef.current?.scrollToLatest?.({ animated: true });
    });
  }, [suppressAnimatedSendScroll]);

  const handleOpenDraft = useCallback((mode?: 'text' | 'link') => {
    draftInputRef.current?.startDraft?.(mode);
  }, []);

  const draftInputContext = useMemo(
    (): DraftInputContext => ({
      canStartDraft,
      channel,
      clearDraft,
      configuration:
        channel.contentConfiguration == null
          ? undefined
          : ChannelContentConfiguration.draftInput(channel.contentConfiguration)
              .configuration,
      draftInputRef,
      editingPost,
      getDraft,
      group: stableGroup,
      onPresentationModeChange: setDraftInputPresentationMode,
      sendPostFromDraft: async (draft, options) => {
        setEditingPost?.(undefined);
        await finalizeAndSendPost(
          draft,
          draft.isEdit || options?.scrollHandled
            ? options
            : scrollOnceEnqueued(options, scrollToNewMessage)
        );
      },
      setEditingPost,
      setShouldBlur: setInputShouldBlur,
      shouldBlur: inputShouldBlur,
      startDraft: handleOpenDraft,
      storeDraft,
    }),
    [
      canStartDraft,
      scrollToNewMessage,
      channel,
      clearDraft,
      editingPost,
      getDraft,
      stableGroup,
      handleOpenDraft,
      inputShouldBlur,
      setEditingPost,
      storeDraft,
    ]
  );

  const handleGoBack = useCallback(() => {
    if (
      draftInputPresentationMode === 'fullscreen' &&
      draftInputRef.current != null
    ) {
      draftInputRef.current.exitFullscreen();
      setDraftInputPresentationMode('inline');
      setEditingPost?.(undefined);
    } else {
      goBack();
    }
  }, [goBack, draftInputPresentationMode, draftInputRef, setEditingPost]);

  useEffect(() => {
    if (startDraft) {
      handleOpenDraft();
    }
  }, [handleOpenDraft, startDraft]);

  const appendSharedTextToDraft = useCallback(
    async (text: string, kind: SharedTextDraftKind) => {
      const draftType =
        channel.type === 'gallery'
          ? kind === 'attachment'
            ? 'caption'
            : kind
          : undefined;

      await storeDraft(logic.textAndMentionsToContent(text, []), draftType);
    },
    [channel.type, storeDraft]
  );

  const handleProcessedShareIntent = useCallback(
    ({
      draftMode,
      uploadIntent,
    }: {
      draftMode?: 'text' | 'link';
      uploadIntent: Attachment.UploadIntent | null;
    }) => {
      if (!(channel.type === 'gallery' && uploadIntent)) {
        handleOpenDraft(draftMode);
      }
    },
    [channel.type, handleOpenDraft]
  );

  usePrefillDraftFromShareIntent({
    channelId: channel.id,
    disabled: !canWrite || !inView,
    appendSharedTextToDraft,
    didProcessShareIntent: handleProcessedShareIntent,
  });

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
  } = useContextLensController({ channel, isNarrow });

  const backgroundColor = getVariableValue(useTheme().background);

  const channelProviderValue = useMemo(
    () => ({
      channel,
      ownedBotShips,
      inspectThinking: contextLensAvailable
        ? isNarrow
          ? goToContextLensRuns
          : inspectThinking
        : undefined,
    }),
    [
      channel,
      ownedBotShips,
      contextLensAvailable,
      isNarrow,
      goToContextLensRuns,
      inspectThinking,
    ]
  );

  const isProjectMainChat = project?.isMainChat ?? false;
  const projectHasPanel = !!project?.panel;
  const onPressAddProjectChannel = project?.onPressAddChannel;
  // Where there is a side nav; a desktop sidebar keeps the usual welcome.
  const projectEmptyState = useMemo(
    () =>
      isProjectMainChat && group && projectHasPanel ? (
        <ProjectEmptyChat
          group={group}
          onPressAddChannel={onPressAddProjectChannel}
        />
      ) : undefined,
    [group, isProjectMainChat, onPressAddProjectChannel, projectHasPanel]
  );
  const includeJoinRequestNotice = useMemo(() => {
    // we want to avoid duplicating the notice on both the channels list and inline here

    // if group is multi-channel, skip, unless it's a project, which shows no
    // channels list
    const validGroup =
      group && ((group.channels?.length ?? 0) === 1 || isProjectMainChat);

    // skip web since currently all groups show the channel sidebar
    const validPlatform =
      Platform.OS !== 'web' || (isProjectMainChat && isNarrow);

    return validGroup && validPlatform;
  }, [group, isNarrow, isProjectMainChat]);

  const pinnedPostId = logic.getPinnedPostId(channel);
  const dismissedPinnedPostBannerIds =
    db.dismissedPinnedPostBannerIds.useValue();
  const isPinnedPostBannerDismissed =
    !!pinnedPostId && dismissedPinnedPostBannerIds.includes(pinnedPostId);
  const shouldShowPinnedPostBanner = useMemo(() => {
    if (!pinnedPostId || draftInputPresentationMode === 'fullscreen') {
      return false;
    }
    return !isNotebookOrGallery || editingPost == null;
  }, [
    pinnedPostId,
    isNotebookOrGallery,
    editingPost,
    draftInputPresentationMode,
  ]);
  const pinnedPostQuery = store.usePostReference({
    channelId: channel.id,
    postId: pinnedPostId ?? '',
    enabled:
      shouldShowPinnedPostBanner &&
      !!pinnedPostId &&
      !isPinnedPostBannerDismissed,
  });
  const pinnedPost = pinnedPostQuery.data;
  const shouldRenderPinnedPostBanner =
    shouldShowPinnedPostBanner && !!pinnedPost && !isPinnedPostBannerDismissed;
  const usesFloatingPinnedPostBanner = isChatChannel && supportsLiquidGlass();
  const floatingBannersHeight =
    usesFloatingPinnedPostBanner && shouldRenderPinnedPostBanner
      ? floatingPinnedPostBannerClearance
      : 0;
  const usesBotBauble =
    isBotDm &&
    isNarrow &&
    Platform.OS !== 'web' &&
    draftInputPresentationMode !== 'fullscreen';
  const botBaubleHeight = useBotBaubleHeaderHeight();
  // The same actions the navigation header shows for this conversation.
  const botBaubleActions = useMemo<BotBaubleAction[]>(
    () => [
      {
        id: 'channel-search',
        icon: 'Search',
        label: 'Search',
        onPress: goToSearch,
      },
      ...(goToBotSettings
        ? [
            {
              id: 'bot-settings',
              icon: 'Settings' as const,
              label: 'Bot settings',
              onPress: goToBotSettings,
              testID: 'ChannelHeaderBotSettingsButton',
            },
          ]
        : []),
      ...(goToScheduledTasks
        ? [
            {
              id: 'scheduled-tasks',
              icon: 'Clock' as const,
              label: 'Scheduled tasks',
              onPress: goToScheduledTasks,
              testID: 'ChannelHeaderScheduledTasksButton',
            },
          ]
        : []),
      ...(contextLensAvailable
        ? [
            {
              id: 'channel-context-lens',
              icon: goToContextLensRuns
                ? ('InfoCircle' as const)
                : ('RightSidebar' as const),
              label: goToContextLensRuns ? 'Bot runs' : 'Toggle context lens',
              onPress: goToContextLensRuns ?? toggleContextLens,
              active: contextLensActive,
              testID: 'ContextLensHeaderButton',
            },
          ]
        : []),
    ],
    [
      contextLensActive,
      contextLensAvailable,
      goToContextLensRuns,
      goToBotSettings,
      goToScheduledTasks,
      goToSearch,
      toggleContextLens,
    ]
  );
  const {
    contentInsets: conversationContentInsets,
    navigationHeaderHeight,
    floatingHeaderHeight: navigationFloatingHeaderHeight,
  } = useConversationInsets({
    hasFloatingComposer: false,
    hasTransparentHeader: isChatChannel,
    floatingBannersHeight,
  });
  // The bauble replaces the navigation header and floats over the list the
  // same way, so content clears it on every platform.
  const floatingHeaderHeight = usesBotBauble
    ? botBaubleHeight
    : navigationFloatingHeaderHeight;
  const contentInsets = useMemo(
    () =>
      usesBotBauble
        ? {
            ...conversationContentInsets,
            top: botBaubleHeight + floatingBannersHeight,
          }
        : conversationContentInsets,
    [
      botBaubleHeight,
      conversationContentInsets,
      floatingBannersHeight,
      usesBotBauble,
    ]
  );
  const sharedTopInset = floatingHeaderHeight + floatingBannersHeight;
  const shouldRenderJoinRequestNotice =
    !!includeJoinRequestNotice && hasRelevantJoinRequests(group);
  const postCollectionInsets = useMemo(
    () => ({
      ...contentInsets,
      // Keep the scroll view beneath transparent chrome so iOS can render its
      // top edge effect. A visible fixed notice owns that clearance instead.
      top: getPostCollectionTopInset({
        contentTopInset: contentInsets.top,
        fixedLeadingContentOwnsInset: shouldRenderJoinRequestNotice,
        sharedTopInset,
      }),
    }),
    [contentInsets, sharedTopInset, shouldRenderJoinRequestNotice]
  );

  return (
    <ScrollContextProvider>
      <GroupsProvider groups={groups}>
        <ChannelProvider
          value={channelProviderValue}
          activity={localRuns?.activity}
        >
          <ThreadUnreadsProvider
            channelId={channel.id}
            enabled={THREAD_UNREAD_OVERLAY_CHANNEL_TYPES.includes(channel.type)}
          >
            <DraftInputContextProvider value={draftInputContext}>
              <NavigationProvider
                onPressRef={handleRefPress}
                onPressGroupRef={onPressGroupRef}
                onPressChannelRef={onPressChannelRef}
                onPressGoToDm={goToDm}
                onGoToUserProfile={goToUserProfile}
                onGoToGroupSettings={goToGroupSettings}
              >
                <View backgroundColor={backgroundColor} flex={1}>
                  <FileDrop
                    dropEnabled={channel.type !== 'buckets'}
                    flexDirection="column"
                    justifyContent="space-between"
                    width="100%"
                    height="100%"
                    onAssetsDropped={handleImageDrop}
                  >
                    <ChannelHeaderItemsProvider>
                      <>
                        {usesBotBauble && dmRecipientId ? (
                          <BotBaubleHeader
                            channel={channel}
                            botId={dmRecipientId}
                            restarting={botRestarting}
                            goBack={isTopLevelTab ? undefined : handleGoBack}
                            goToProfile={handleGoToProfile}
                            actions={botBaubleActions}
                            latestPostId={posts?.[0]?.id}
                            latestPostAuthorId={posts?.[0]?.authorId}
                            forcedThinkingLabel={pendingThinkingLabel}
                          />
                        ) : (
                          <ChannelHeader
                            channel={channel}
                            botRestarting={botRestarting}
                            group={group}
                            title={title ?? ''}
                            description={''}
                            goBack={
                              (isNarrow && !isTopLevelTab) ||
                              draftInputPresentationMode === 'fullscreen'
                                ? handleGoBack
                                : undefined
                            }
                            goToChatDetails={goToChatDetails}
                            goToProfile={handleGoToProfile}
                            goToSearch={goToSearch}
                            goToBotSettings={goToBotSettings}
                            goToScheduledTasks={goToScheduledTasks}
                            isProjectMainChat={isProjectMainChat}
                            projectPanel={project?.panel}
                            onToggleContextLens={
                              contextLensAvailable
                                ? isNarrow && goToContextLensRuns
                                  ? goToContextLensRuns
                                  : toggleContextLens
                                : undefined
                            }
                            contextLensOpen={
                              contextLensAvailable && contextLensOpen
                            }
                            contextLensActive={contextLensActive}
                            showSpinner={showHeaderLoading}
                            // A workspace's panel has the search row.
                            showSearchButton={isChatChannel && !project?.panel}
                          />
                        )}
                        {showOnboardingBackTooltip && inView ? (
                          <AgentOnboardingBackTooltip
                            top={
                              // iOS portals into full-window coordinates, so
                              // include opaque as well as floating headers.
                              Platform.OS === 'ios'
                                ? navigationHeaderHeight
                                : Platform.OS === 'web'
                                  ? 30
                                  : 0
                            }
                            onDismiss={() =>
                              setShowOnboardingBackTooltip(false)
                            }
                          />
                        ) : null}
                        {shouldRenderPinnedPostBanner && pinnedPost && (
                          <PinnedPostBanner
                            post={pinnedPost}
                            floating={usesFloatingPinnedPostBanner}
                            floatingHeaderHeight={floatingHeaderHeight}
                            onPressPost={goToPost}
                            onDismiss={() => {
                              if (pinnedPostId) {
                                store.dismissPinnedPostBanner(pinnedPostId);
                              }
                            }}
                          />
                        )}
                        <View flex={1}>
                          <XStack
                            alignItems="stretch"
                            flex={1}
                            paddingTop={
                              draftInputPresentationMode === 'fullscreen'
                                ? sharedTopInset || undefined
                                : undefined
                            }
                            position="relative"
                          >
                            <ConversationLayout
                              bottomChromeClearance={
                                isTopLevelTab ? tabBarClearance : 0
                              }
                              enabled={
                                draftInputType === DraftInputId.chat &&
                                !readOnlyNoticeType
                              }
                            >
                              {shouldRenderJoinRequestNotice && (
                                <SystemNotices.ConnectedJoinRequestNotice
                                  group={group}
                                  onViewRequests={goToGroupSettings}
                                  marginTop={
                                    sharedTopInset + getTokens().space.l.val
                                  }
                                />
                              )}
                              <AnimatePresence>
                                {draftInputPresentationMode !==
                                  'fullscreen' && (
                                  <View
                                    flex={1}
                                    minHeight={0}
                                    overflow="hidden"
                                  >
                                    <PostCollectionContext.Provider
                                      value={{
                                        contentInsets: postCollectionInsets,
                                        contentMaxWidth,
                                        channel,
                                        collectionConfiguration:
                                          channel.contentConfiguration == null
                                            ? undefined
                                            : ChannelContentConfiguration.defaultPostCollectionRenderer(
                                                channel.contentConfiguration
                                              ).configuration,
                                        editingPost,
                                        goToMediaViewer,
                                        goToPost,
                                        inspectContextLensPost:
                                          contextLensAvailable &&
                                          contextLensOpen
                                            ? inspectContextLensPost
                                            : undefined,
                                        openContextLensForPost:
                                          contextLensAvailable && !isNarrow
                                            ? openContextLensForPost
                                            : undefined,
                                        contextLensSelectedPostId:
                                          contextLensAvailable &&
                                          contextLensOpen &&
                                          !isNarrow
                                            ? (selectedContextLensMessage?.id ??
                                              null)
                                            : null,
                                        goToBotRun:
                                          contextLensAvailable && isNarrow
                                            ? goToContextLensRun
                                            : undefined,
                                        hasNewerPosts,
                                        hasOlderPosts,
                                        initialChannelUnread,
                                        onFirstScreenShown,
                                        isLoadingPosts: shouldShowPostLoading,
                                        loadPostsError,
                                        onPressDelete,
                                        onPressRetrySend,
                                        onPressRetryLoad,
                                        onLoadNewerPosts,
                                        onLoadOlderPosts,
                                        posts: posts ?? undefined,
                                        pendingThinkingLabel,
                                        suppressEmptyState,
                                        emptyState: projectEmptyState,
                                        scrollToBottom: onPressScrollToBottom,
                                        selectedPostId,
                                        setEditingPost,
                                        LegacyPostView: PostView,
                                        PostView,
                                      }}
                                    >
                                      <PostCollectionView
                                        collectionRef={collectionRef}
                                        channel={channel}
                                      />
                                    </PostCollectionContext.Provider>
                                  </View>
                                )}
                              </AnimatePresence>

                              {readOnlyNoticeType ? (
                                <ReadOnlyNotice type={readOnlyNoticeType} />
                              ) : draftInputType && !preparingEdit ? (
                                contentMaxWidth ? (
                                  <View
                                    width="100%"
                                    maxWidth={contentMaxWidth}
                                    alignSelf="center"
                                  >
                                    <DraftInputView
                                      draftInputContext={draftInputContext}
                                      type={draftInputType}
                                      accessory={
                                        project?.isMainChat &&
                                        (Platform.OS !== 'web' || isNarrow) ? (
                                          <ProjectPinsBar project={project} />
                                        ) : undefined
                                      }
                                      bottomChromeClearance={
                                        isTopLevelTab ? tabBarClearance : 0
                                      }
                                    />
                                  </View>
                                ) : (
                                  <DraftInputView
                                    draftInputContext={draftInputContext}
                                    type={draftInputType}
                                    accessory={
                                      project?.isMainChat &&
                                      (Platform.OS !== 'web' || isNarrow) ? (
                                        <ProjectPinsBar project={project} />
                                      ) : undefined
                                    }
                                    bottomChromeClearance={
                                      isTopLevelTab ? tabBarClearance : 0
                                    }
                                  />
                                )
                              ) : null}

                              {channel.isDmInvite && (
                                <DmInviteOptions
                                  channel={channel}
                                  goBack={goBack}
                                />
                              )}
                            </ConversationLayout>
                            {contextLensAvailable &&
                              contextLensOpen &&
                              !isNarrow && (
                                <ContextLensPanel
                                  local={localRuns}
                                  key={JSON.stringify([channel.id, inspection])}
                                  events={contextLensStream.events}
                                  streamStatus={contextLensStream.status}
                                  selectedMessage={selectedContextLensMessage}
                                  onClearSelectedMessage={
                                    clearSelectedContextLensMessage
                                  }
                                  channelId={channel.id}
                                  topInset={sharedTopInset}
                                />
                              )}
                          </XStack>
                        </View>
                        <GroupPreviewSheet
                          group={groupPreview ?? undefined}
                          open={!!groupPreview}
                          onOpenChange={() => setGroupPreview(null)}
                          onActionComplete={handleGroupAction}
                        />
                      </>
                    </ChannelHeaderItemsProvider>
                  </FileDrop>
                </View>
              </NavigationProvider>
            </DraftInputContextProvider>
          </ThreadUnreadsProvider>
        </ChannelProvider>
      </GroupsProvider>
    </ScrollContextProvider>
  );
}
