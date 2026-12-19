import {
  isChatChannel,
  useConnectionStatus,
  useDebouncedValue,
} from '@tloncorp/shared';
import { NavigationContext } from '@react-navigation/native';
import * as db from '@tloncorp/shared/db';
import { useContact, useWorkspaceBots } from '@tloncorp/shared/store';
import { useIsWindowNarrow } from '@tloncorp/ui';
import {
  Fragment,
  ReactElement,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { View } from 'tamagui';

import { useShipConnectionStatus } from '../../../features/top/useShipConnectionStatus';
import {
  type NativeHeaderMode,
  useNativeHeaderHostContext,
} from '../../../navigation/nativeHeaderContext';
import { nativeHeaderScrollResetOptions } from '../../../navigation/nativeHeaderOptions';
import { useInstalledNavigationOptions } from '../../../navigation/useInstalledNavigationOptions';
import { useCurrentUserId } from '../../contexts/appDataContext';
import {
  getChannelHost,
  getChannelTypeLabel,
  getGroupMemberCount,
  useBucketsChannelSubtitle,
  useChannelTitle,
  useChatDescription,
  useChatTitle,
  useGroupTitle,
} from '../../utils';
import { ContactAvatar } from '../Avatar';
import { Badge } from '../Badge';
import { GroupAvatar } from '../GroupAvatar';
import { ScreenHeader, type ScreenHeaderAction } from '../ScreenHeader';
import { useScreenScrollProps } from '../useScreenScrollProps';
import { BotRestartAvatar } from './BotRestartAvatar';
import {
  getChannelConnectionStatusText,
  getChannelHeaderLoadingSubtitle,
  isHostedChannelType,
} from './ChannelHeader.helpers';

type ChannelHeaderItem = ReactElement | ScreenHeaderAction[];

interface ChannelHeaderItemsContextValue {
  registerItem: (item: ChannelHeaderItem) => () => void;
  registerHeaderHider: () => () => void;
  headerHidden: boolean;
  setLoadingSubtitle: (subtitle: string | null) => void;
  items: readonly ChannelHeaderItem[];
  loadingSubtitle: string | null;
}

const ChannelHeaderItemsContext =
  createContext<ChannelHeaderItemsContextValue | null>(null);

/**
 * Provides a way for children to dynamically register new header items.
 * These items are rendered between the search and overflow menu buttons.
 *
 * ```tsx
 * // in a child:
 * useRegisterChannelHeaderItem(useMemo(() => <Button>Add flarb</Button>, []));
 * // make sure to use `useMemo` to avoid re-registering the item on every render!
 * ```
 */
export function ChannelHeaderItemsProvider({
  children,
}: {
  children: ReactElement;
}) {
  const [items, setItems] = useState<ChannelHeaderItem[]>([]);
  const [headerHiderCount, setHeaderHiderCount] = useState(0);
  const [loadingSubtitle, setLoadingSubtitle] = useState<string | null>(null);
  const registerItem = useCallback((item: ChannelHeaderItem) => {
    setItems((prev) => [...prev, item]);
    return () => {
      setItems((prev) => prev.filter((registered) => registered !== item));
    };
  }, []);
  const registerHeaderHider = useCallback(() => {
    let removed = false;
    setHeaderHiderCount((count) => count + 1);
    return () => {
      if (removed) return;
      removed = true;
      setHeaderHiderCount((count) => Math.max(0, count - 1));
    };
  }, []);
  return (
    <ChannelHeaderItemsContext.Provider
      value={{
        registerHeaderHider,
        registerItem,
        headerHidden: headerHiderCount > 0,
        setLoadingSubtitle,
        items,
        loadingSubtitle,
      }}
    >
      {children}
    </ChannelHeaderItemsContext.Provider>
  );
}

export function useHideChannelHeader(hidden: boolean) {
  const registerHeaderHider = useContext(
    ChannelHeaderItemsContext
  )?.registerHeaderHider;

  useLayoutEffect(() => {
    if (!hidden || !registerHeaderHider) return;
    return registerHeaderHider();
  }, [hidden, registerHeaderHider]);
}

export function useRegisterChannelHeaderItem(
  item: ReactElement | ScreenHeaderAction[] | null
) {
  const registerItem = useContext(ChannelHeaderItemsContext)?.registerItem;

  // Depend on the stable registration callbacks rather than the full context;
  // the context value changes whenever an item registers.
  useEffect(() => {
    if (item == null) {
      return;
    }

    return registerItem?.(item);
  }, [item, registerItem]);
}

export function useRegisterChannelHeaderLoadingSubtitle(
  loadingSubtitle: string | null
) {
  const setLoadingSubtitle = useContext(
    ChannelHeaderItemsContext
  )?.setLoadingSubtitle;

  useEffect(() => {
    if (!setLoadingSubtitle) return;
    setLoadingSubtitle(loadingSubtitle);
    return () => setLoadingSubtitle(null);
  }, [loadingSubtitle, setLoadingSubtitle]);
}

function getChannelTypeName(channelType: db.Channel['type']) {
  return channelType === 'dm' || channelType === 'groupDm'
    ? 'Channel'
    : `${getChannelTypeLabel(channelType)} channel`;
}

/**
 * The header a channel's screen has: a chat runs under a see-through native
 * header, notes and buckets sit below an opaque one, and the rest draw their
 * own.
 */
export function channelHeaderMode(channel: db.Channel): NativeHeaderMode {
  if (isChatChannel(channel)) {
    return 'transparent';
  }
  return channel.type === 'notes' || channel.type === 'buckets'
    ? 'opaque'
    : 'hidden';
}

const hiddenHeaderOptions = { headerShown: false };

export function ChannelHeader({
  title,
  titleIcon,
  description,
  channel,
  group,
  goBack,
  goToSearch,
  goToEdit,
  goToChatDetails,
  goToProfile,
  goToBotSettings,
  goToScheduledTasks,
  onToggleContextLens,
  contextLensOpen = false,
  contextLensActive = false,
  isProjectMainChat = false,
  projectPanel,
  botRestarting = false,
  showSpinner,
  loadingSubtitle = 'Loading messages…',
  hideIdentity = false,
  showSearchButton = false,
  showEditButton = false,
  preferProvidedTitle = false,
  post,
}: {
  title: string;
  titleIcon?: React.ReactNode;
  description: string;
  channel: db.Channel;
  group?: db.Group | null;
  goBack?: () => void;
  goToSearch?: () => void;
  goToEdit?: () => void;
  goToChatDetails?: () => void;
  goToProfile?: () => void;
  /** Present in the owner's conversation with their bot. */
  goToBotSettings?: () => void;
  goToScheduledTasks?: () => void;
  onToggleContextLens?: () => void;
  contextLensOpen?: boolean;
  contextLensActive?: boolean;
  /** A project's main chat is headed by the workspace, not the channel. */
  isProjectMainChat?: boolean;
  /** Opens a project's side panel; its badge marks unread channels. */
  projectPanel?: {
    onPress: () => void;
    unreads: 'notify' | 'quiet' | null;
  };
  botRestarting?: boolean;
  showSpinner?: boolean;
  loadingSubtitle?: string | null;
  hideIdentity?: boolean;
  showSearchButton?: boolean;
  showEditButton?: boolean;
  preferProvidedTitle?: boolean;
  post?: db.Post;
}) {
  const connectionStatus = useConnectionStatus();
  const channelChatTitle = useChatTitle(channel, group);
  const groupTitle = useGroupTitle(group);
  const chatTitle = isProjectMainChat ? groupTitle : channelChatTitle;
  const chatDescription = useChatDescription(channel, group);
  const bucketsSubtitle = useBucketsChannelSubtitle(channel);
  const currentUserId = useCurrentUserId();
  const bots = useWorkspaceBots(
    currentUserId,
    channel.type === 'chat' ? channel.id : undefined
  );

  // Get contact info for 1:1 DMs - only fetch when we have a valid contact ID
  const dmContactId = channel.type === 'dm' ? channel.contactId : null;
  const { data: dmContact } = useContact({ id: dmContactId || '' });
  const context = useContext(ChannelHeaderItemsContext);
  const registeredItems = context?.items ?? [];
  const contextItems = registeredItems.filter(
    (item): item is ReactElement => !Array.isArray(item)
  );
  const contextActions = registeredItems.flatMap((item) =>
    Array.isArray(item) ? item : []
  );
  const registeredLoadingSubtitle = context?.loadingSubtitle ?? null;
  const isWindowNarrow = useIsWindowNarrow();

  const channelHost = useMemo(() => {
    return getChannelHost(channel, currentUserId);
  }, [channel, currentUserId]);
  const isHostedChannel = isHostedChannelType(channel.type);
  // A 1:1 DM's host is the other person's ship; a group DM's is our own.
  const hasRemoteHost = isHostedChannel || channel.type === 'dm';
  const channelHostConnectionStatus = useShipConnectionStatus(channelHost, {
    enabled: hasRemoteHost,
  });
  const isHostUnreachable =
    hasRemoteHost &&
    channelHostConnectionStatus.complete &&
    channelHostConnectionStatus.status !== 'yes';
  const isChannelHostOffline = isHostedChannel && isHostUnreachable;
  const channelConnectionStatusText = getChannelConnectionStatusText(
    connectionStatus,
    isChannelHostOffline
  );

  const titleText = useMemo(() => {
    return preferProvidedTitle ? title : (chatTitle ?? title);
  }, [chatTitle, preferProvidedTitle, title]);

  const subtitleText = useMemo(() => {
    if (channelConnectionStatusText) {
      return channelConnectionStatusText;
    }

    // Viewing a post (PostScreenView with a single post/thread)
    if (post) {
      const channelName = channel.title ?? chatTitle ?? 'channel';
      const preview = post.textContent?.slice(0, 50) ?? '';
      const ellipsis = (post.textContent?.length ?? 0) > 50 ? '…' : '';
      return `Post in ${channelName}${preview ? `: ${preview}${ellipsis}` : ''}`;
    }

    // DM (1:1) - Show contact's status if available, otherwise "Direct message"
    if (channel.type === 'dm') {
      if (dmContactId && dmContact?.status) {
        return dmContact.status;
      }
      return 'Direct message';
    }

    // Group DM (multi-DM) - "Chat with N members"
    if (channel.type === 'groupDm') {
      const memberCount = channel.members?.length ?? 0;
      const result = `Chat with ${memberCount} members`;
      return result;
    }

    // Single-channel chat group
    if (channel.type === 'chat' && group) {
      if (bots?.length) {
        const people = getGroupMemberCount(group);
        const participants =
          bots.length > 3
            ? `${bots.length} bots`
            : bots.map((bot) => bot.handle).join(' · ');
        return people > 1
          ? `${people} members · ${participants}`
          : `You · ${participants}`;
      }
      const hasMultipleChannels = (group.channels?.length ?? 0) > 1;

      // If it stands for the whole group
      if (!hasMultipleChannels || isProjectMainChat) {
        // If group has title and description, use description
        if (group.title && group.title.trim() !== '' && group.description) {
          return group.description;
        }
        // If it's a single-channel group without explicit title/description, show member count
        const memberCount = getGroupMemberCount(group);
        return `Chat with ${memberCount} ${memberCount === 1 ? 'member' : 'members'}`;
      }

      // For multi-channel groups, check for descriptions first
      if (chatDescription && chatDescription.trim()) {
        return chatDescription;
      }
      if (description && description.trim()) {
        return description;
      }
      // No description, return channel type
      const channelType = getChannelTypeName(channel.type);
      return channelType;
    }

    // A Bucket summarizes its files, as its row in the channel list does.
    // Null until the manifest arrives, which falls through to the rest.
    if (bucketsSubtitle) {
      return bucketsSubtitle;
    }

    // For other channel types (notebook, gallery, etc.)
    if (chatDescription && chatDescription.trim()) {
      return chatDescription;
    }
    if (description && description.trim()) {
      return description;
    }

    // No description available, show channel type for non-DM channels
    if (
      channel.type === 'chat' ||
      channel.type === 'notebook' ||
      channel.type === 'notes' ||
      channel.type === 'gallery' ||
      channel.type === 'buckets'
    ) {
      const channelType = getChannelTypeName(channel.type);
      return channelType;
    }

    return '';
  }, [
    channelConnectionStatusText,
    channel,
    group,
    bucketsSubtitle,
    bots,
    chatDescription,
    chatTitle,
    description,
    dmContactId,
    dmContact?.status,
    isProjectMainChat,
    post,
  ]);

  const displayTitle = useDebouncedValue(titleText, 300);
  const displaySubtitle = useDebouncedValue(subtitleText, 300);
  const headerLoadingSubtitle = getChannelHeaderLoadingSubtitle({
    channelConnectionStatusText,
    loadingSubtitle,
    registeredLoadingSubtitle,
    showSpinner,
  });
  const headerTitle = displayTitle;

  const avatarElement = useMemo(() => {
    // For DMs, show the other user's avatar
    if (channel.type === 'dm' && dmContactId) {
      return (
        <BotRestartAvatar restarting={botRestarting}>
          <ContactAvatar contactId={dmContactId} size="$2xl" />
        </BotRestartAvatar>
      );
    }

    // For group DMs, show group avatar as fallback
    if (channel.type === 'groupDm' && group) {
      return <GroupAvatar model={group} size="$2xl" />;
    }

    // For group channels
    if (channel.type === 'chat' && group) {
      const hasMultipleChannels = (group.channels?.length ?? 0) > 1;
      const hasGroupTitle = group.title && group.title.trim() !== '';
      const isSingleChannelGroup = !hasMultipleChannels && !hasGroupTitle;

      // Don't show group icons for channels within multi-channel groups when using horizontal layout
      if (!isSingleChannelGroup && !isWindowNarrow) {
        return null;
      }

      // If group has an avatar, use it
      if (group.iconImage) {
        return <GroupAvatar model={group} size="$2xl" />;
      }

      // For single-channel groups without explicit title, use group avatar
      if (isSingleChannelGroup) {
        return <GroupAvatar model={group} size="$2xl" />;
      }

      // For other cases (single-channel groups or vertical layout), use group avatar (with fallback)
      return <GroupAvatar model={group} size="$2xl" />;
    }

    // For notebook and gallery channels, show group avatar only in vertical layout (narrow/mobile)
    if (
      (channel.type === 'notebook' || channel.type === 'gallery') &&
      group &&
      isWindowNarrow
    ) {
      return <GroupAvatar model={group} size="$2xl" />;
    }

    return null;
  }, [channel, group, dmContactId, isWindowNarrow, botRestarting]);

  const handleTitlePress = useMemo(() => {
    // For DMs, navigate to profile
    if (channel.type === 'dm' && goToProfile) {
      return goToProfile;
    }

    // For group DMs, group chats, notebooks, notes, and galleries, navigate to chat details/group info
    if (
      (channel.type === 'groupDm' ||
        channel.type === 'chat' ||
        channel.type === 'notebook' ||
        channel.type === 'notes' ||
        channel.type === 'gallery' ||
        channel.type === 'buckets') &&
      goToChatDetails
    ) {
      return goToChatDetails;
    }

    return undefined;
  }, [channel.type, goToProfile, goToChatDetails]);

  const headerProps = {
    title: headerTitle,
    titleIcon: hideIdentity ? null : avatarElement || titleIcon,
    // Only flag a host that can't be reached; a healthy one needs no marker.
    titleBadge:
      !hideIdentity && isHostUnreachable && !isWindowNarrow ? (
        <Badge type="warning" size="micro" text="Offline" flexShrink={0} />
      ) : undefined,
    subtitle: hideIdentity ? undefined : displaySubtitle,
    testID: 'ChannelHeaderTitle',
    showSubtitle: !hideIdentity,
    borderBottom: true,
    loadingSubtitle:
      hideIdentity && !registeredLoadingSubtitle ? null : headerLoadingSubtitle,
    onTitlePress: hideIdentity ? undefined : handleTitlePress,
    useHorizontalTitleLayout: !isWindowNarrow,
  };
  const rightActions: ScreenHeaderAction[] = [
    {
      id: 'channel-search',
      icon: 'Search',
      label: 'Search',
      onPress: goToSearch,
      visible: showSearchButton,
    },
    {
      id: 'bot-settings',
      icon: 'Settings',
      label: 'Bot settings',
      onPress: goToBotSettings,
      testID: 'ChannelHeaderBotSettingsButton',
      visible: !!goToBotSettings,
    },
    {
      id: 'scheduled-tasks',
      icon: 'Clock',
      label: 'Scheduled tasks',
      onPress: goToScheduledTasks,
      testID: 'ChannelHeaderScheduledTasksButton',
      visible: !!goToScheduledTasks,
    },
    ...contextActions,
    {
      id: 'channel-edit',
      text: 'Edit',
      onPress: goToEdit,
      testID: 'ChannelHeaderEditButton',
      visible: showEditButton,
    },
    {
      id: 'channel-context-lens',
      // Project navigation already uses the sidebar icon. The info
      // circle matches the action beside a delivered bot reply.
      icon: projectPanel || isWindowNarrow ? 'InfoCircle' : 'RightSidebar',
      label:
        projectPanel || isWindowNarrow ? 'Bot runs' : 'Toggle context lens',
      onPress: onToggleContextLens,
      testID: 'ContextLensHeaderButton',
      tint: contextLensActive ? '$positiveActionText' : undefined,
      backgroundTint: contextLensOpen ? '$secondaryBackground' : undefined,
      visible: !!onToggleContextLens,
    },
    {
      id: 'project-panel',
      icon: 'RightSidebar',
      label: 'Channels and library',
      onPress: projectPanel?.onPress,
      testID: 'ProjectPanelButton',
      // Blank, so it is drawn as a dot.
      badge: projectPanel?.unreads ? ' ' : undefined,
      tint: projectPanel?.unreads ? '$primaryText' : undefined,
      // Gray unless a channel notifies, as the channels' own dots are.
      badgeTint:
        projectPanel?.unreads === 'notify'
          ? '$positiveActionText'
          : '$tertiaryText',
      badgeRing: '$background',
      visible: !!projectPanel,
    },
  ];
  const headerMode = channelHeaderMode(channel);
  const usesNavigationHeader = headerMode !== 'hidden';
  // The conversation list owns its scroll props, but this call installs the
  // matching native scroll-edge options on the navigator.
  useScreenScrollProps({
    enabled: headerMode === 'transparent',
    bottomEdgeEffect: 'soft',
  });
  // Under a header host the rest is stated too, so nothing the channel before
  // this one installed carries over: an opaque header for notes and buckets,
  // and none while this header is hidden or drawn in the content.
  const navigation = useContext(NavigationContext);
  const hasHeaderHost = !!useNativeHeaderHostContext();
  const hidesNativeHeader = !usesNavigationHeader || !!context?.headerHidden;
  const declaredOptions = useMemo(
    () => ({
      ...(headerMode === 'opaque' ? nativeHeaderScrollResetOptions : {}),
      ...(hidesNativeHeader ? hiddenHeaderOptions : {}),
    }),
    [headerMode, hidesNativeHeader]
  );
  useInstalledNavigationOptions(
    navigation ?? undefined,
    declaredOptions,
    hasHeaderHost && Object.keys(declaredOptions).length > 0
  );

  if (context?.headerHidden) {
    return null;
  }

  if (usesNavigationHeader) {
    // Native navigation headers accept declarative actions only. Element-style
    // registrations are reserved for inline bulletin and gallery headers.
    return (
      <ScreenHeader
        {...headerProps}
        placement="navigation"
        backAction={goBack}
        rightActions={rightActions}
      />
    );
  }

  return (
    <ScreenHeader
      {...headerProps}
      backAction={goBack}
      rightActions={rightActions}
      rightControls={
        contextItems.length ? (
          <>
            {/* this fragment/map is necessary to be able to provide a key to the items */}
            {contextItems.map((item, index) => (
              <Fragment key={index}>{item}</Fragment>
            ))}
          </>
        ) : null
      }
    />
  );
}

/**
 * A channel's header while its screen waits for what the posts need, so the
 * native header is in place as the screen slides in. It states what Channel's
 * own header will for the same channel, which takes over without a change.
 */
export function ChannelLoadingHeader({
  channel,
  group,
  goBack,
  goToChatDetails,
  goToSearch,
  goToScheduledTasks,
  isProjectMainChat,
  projectPanel,
}: {
  channel: db.Channel;
  group?: db.Group | null;
  goBack?: () => void;
  goToChatDetails?: () => void;
  goToSearch?: () => void;
  goToScheduledTasks?: () => void;
  isProjectMainChat: boolean;
  projectPanel?: { onPress: () => void; unreads: 'notify' | 'quiet' | null };
}) {
  const title = useChannelTitle(channel);
  return (
    <ChannelHeader
      channel={channel}
      group={group}
      title={title ?? ''}
      description=""
      goBack={goBack}
      goToChatDetails={goToChatDetails}
      goToSearch={goToSearch}
      goToScheduledTasks={goToScheduledTasks}
      isProjectMainChat={isProjectMainChat}
      projectPanel={projectPanel}
      showSearchButton={isChatChannel(channel) && !projectPanel}
    />
  );
}
