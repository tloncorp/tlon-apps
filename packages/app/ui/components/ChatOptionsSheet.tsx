import * as ub from '@tloncorp/api/urbit';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { ActionSheetContext, Icon, useIsWindowNarrow } from '@tloncorp/ui';
import { IconButton } from '@tloncorp/ui';
import { isEqual } from 'lodash';
import React, {
  ReactElement,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Popover, type TamaguiWebElement, isWeb } from 'tamagui';

import {
  type DesktopMenuPosition,
  desktopMenuPosition,
  useDesktopMenu,
} from '../../platform/desktopMenu';
import { useCurrentUserId } from '../contexts/appDataContext';
import { ChatOptionsContext } from '../contexts/chatOptions/context';
import { useChatOptions } from '../contexts/chatOptions/useChatOptions';
import { useChatVolumeOptions } from '../contexts/chatOptions/useChatVolumeOptions';
import { useProjectPinActions } from '../../hooks/useProjectPinActions';
import { useTabBarPinToggle } from '../../hooks/useTabBarPins';
import { useCopyChannelLink } from '../hooks/useCopyChannelLink';
import { useIsNativeSheet } from '../hooks/useIsNativeSheet';
import * as utils from '../utils';
import {
  Action,
  ActionGroup,
  ActionSheet,
  DESKTOP_FLYOUT_MIN_WIDTH,
  createActionGroups,
  desktopFlyoutContentProps,
  desktopFlyoutPopoverProps,
} from './ActionSheet';
import { ListItem } from './ListItem';
import { labelPopover } from './useDialogFocus';
import { OverflowTriggerButton } from './OverflowMenuButton';
import { ExpoUIActionContent, ExpoUIPaneStack } from './ExpoUISheet';

function getNotificationTitle(
  volumeSettings: { level: ub.NotificationLevel } | null | undefined,
  baseVolumeLevel: ub.NotificationLevel
): string {
  const hasCustomSetting = !!volumeSettings?.level;

  if (hasCustomSetting && volumeSettings) {
    const levelName = ub.NotificationNamesShort[volumeSettings.level];
    return `${levelName} (custom)`;
  }

  const defaultLevelName = ub.NotificationNamesShort[baseVolumeLevel];
  return `${defaultLevelName} (app default)`;
}

// Keep the menu mounted while focus moves from a chat to its sibling button.
export function useChatRowMenu(
  id: string,
  type: 'channel' | 'group',
  disabled: boolean
) {
  const { setChat } = useChatOptions(disabled);
  const [menu, setMenu] = useState<boolean | DesktopMenuPosition>(false);
  const open = !!menu;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const containerRef = React.useRef<TamaguiWebElement>(null);
  const restoreFocus = React.useRef(false);
  const onEscapeKeyDown = useCallback(() => {
    restoreFocus.current = true;
    setFocused(true);
  }, []);
  React.useLayoutEffect(() => {
    if (!open && restoreFocus.current) {
      restoreFocus.current = false;
      const row = containerRef.current;
      // The rail's button goes away with its menu, leaving only the icon.
      const target =
        row?.querySelector<HTMLElement>('[aria-haspopup="dialog"]') ??
        row?.querySelector<HTMLElement>('[role="button"]');
      target?.focus({ preventScroll: true });
    }
  }, [open]);
  useEffect(() => {
    const row = containerRef.current;
    if (!isWeb || disabled || !row) return;
    const onFocus = () => setFocused(true);
    const onBlur = (event: FocusEvent) => {
      if (
        !(
          event.relatedTarget instanceof Node &&
          row.contains(event.relatedTarget)
        )
      ) {
        setFocused(false);
      }
    };
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      setMenu(desktopMenuPosition(event) ?? true);
      setChat({ id, type });
    };
    row.addEventListener('focusin', onFocus);
    row.addEventListener('focusout', onBlur);
    row.addEventListener('contextmenu', onContextMenu);
    return () => {
      row.removeEventListener('focusin', onFocus);
      row.removeEventListener('focusout', onBlur);
      row.removeEventListener('contextmenu', onContextMenu);
    };
  }, [disabled, id, setChat, type]);

  const handleOpenChange = useCallback(
    (isOpen: boolean) => {
      setMenu(isOpen);
      if (!isOpen) {
        setChat(null);
        setHovered(false);
      }
    },
    [setChat]
  );

  return {
    open,
    contextMenu: typeof menu === 'object' ? menu : undefined,
    handleOpenChange,
    containerRef,
    onEscapeKeyDown,
    showMenu: isWeb && !disabled && (open || hovered || focused),
    handleHoverIn: isWeb ? () => setHovered(true) : undefined,
    handleHoverOut: isWeb ? () => setHovered(false) : undefined,
  };
}

type ChatOptionsSheetProps = {
  triggerLabel?: string;
  onEscapeKeyDown?: () => void;
  // Make open/onOpenChange optional since we can use context
  open?: boolean;
  contextMenu?: DesktopMenuPosition;
  onOpenChange?: (open: boolean) => void;
  chat?: {
    type: 'group' | 'channel';
    id: string;
  } | null;
  onNativeDismissed?: () => void;
};

export const ChatOptionsSheet = React.memo(function ChatOptionsSheet({
  chat,
  triggerLabel,
  onEscapeKeyDown,
  open: propOpen,
  contextMenu,
  onOpenChange: propOnOpenChange,
  onNativeDismissed,
}: ChatOptionsSheetProps) {
  const { open: contextOpen, setChat, group, channel } = useChatOptions();
  // Use props for explicit control (popovers). The provider owns native sheets.
  const isOpen = propOpen ?? false;
  const preserveChatOnDismiss = useIsNativeSheet();
  const isWindowNarrow = useIsWindowNarrow();
  const isDesktopFlyout = !!contextMenu || (isWeb && !isWindowNarrow);

  // Handle open state changes
  const handleOpenChange = useCallback(
    (open: boolean, clearChat = true) => {
      if (open && chat && !contextMenu) {
        // Set chat state for both popovers and sheets
        contextOpen(chat.id, chat.type);
      } else if (
        !open &&
        clearChat &&
        !isDesktopFlyout &&
        !preserveChatOnDismiss
      ) {
        // Desktop rows clear the chat on close. A delayed clear there can
        // dismiss the next menu. Native sheets wait for dismissal completion.
        setTimeout(() => setChat(null), 100);
      }

      propOnOpenChange?.(open);
    },
    [
      chat,
      contextOpen,
      contextMenu,
      isDesktopFlyout,
      setChat,
      propOnOpenChange,
      preserveChatOnDismiss,
    ]
  );

  // The provider owns native host lifetime through dismissal completion.
  if (!chat || (!isOpen && !preserveChatOnDismiss && !isDesktopFlyout)) {
    return null;
  }

  // The OS takes a snapshot. Wait for the workspace before deciding whether
  // a channel should show its own actions or the single-channel workspace's.
  if (
    contextMenu &&
    chat.type === 'channel' &&
    channel?.groupId &&
    group === undefined
  ) {
    return null;
  }

  const groupId =
    chat.type === 'group'
      ? chat.id
      : (isOpen || preserveChatOnDismiss) &&
          channel?.id === chat.id &&
          group?.id === channel.groupId &&
          group?.channels?.length === 1
        ? group.id
        : undefined;
  const props = {
    open: isOpen,
    onOpenChange: handleOpenChange,
    contextMenu,
    onNativeDismissed,
    isDesktopFlyout,
  };
  const content = groupId ? (
    <GroupOptionsSheetLoader {...props} groupId={groupId} />
  ) : (
    <ChannelOptionsSheetLoader {...props} channelId={chat.id} />
  );

  if (contextMenu || !isDesktopFlyout) return content;

  // A pointer crossing the list only needs the button. Mounting the
  // popover on hover also runs its positioning work on a normal row click.
  const trigger = (
    <OverflowTriggerButton
      aria-haspopup="dialog"
      aria-label={triggerLabel ?? 'Chat actions'}
      paddingRight="$s"
      marginHorizontal="$-m"
      role="button"
      aria-expanded={isOpen}
      testID={
        groupId ? 'GroupOptionsSheetTrigger' : 'ChannelOptionsSheetTrigger'
      }
      onPress={(event) => {
        event.stopPropagation();
        if (!isOpen) handleOpenChange(true);
      }}
    />
  );
  // Don't position a desktop popover against the empty shell of a pending read.
  const loaded = groupId ? group?.id === groupId : channel?.id === chat.id;
  if (!isOpen || !loaded) return trigger;

  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => handleOpenChange(open, false)}
      {...desktopFlyoutPopoverProps}
    >
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Content
        ref={labelPopover(triggerLabel ?? 'Chat actions')}
        onEscapeKeyDown={onEscapeKeyDown}
        {...desktopFlyoutContentProps}
      >
        {content}
      </Popover.Content>
    </Popover>
  );
}, isEqual);

type SheetLoaderProps = {
  contextMenu?: DesktopMenuPosition;
  open: boolean;
  onOpenChange: (open: boolean, clearChat?: boolean) => void;
  onNativeDismissed?: () => void;
  isDesktopFlyout: boolean;
};

function GroupOptionsSheetLoader({
  groupId,
  contextMenu,
  open,
  onOpenChange,
  onNativeDismissed,
  isDesktopFlyout,
}: SheetLoaderProps & { groupId: string }) {
  const [pane, setPane] = useState<
    'initial' | 'notifications' | 'sort' | 'edit'
  >('initial');
  const chatOptions = useChatOptions();
  const { group } = chatOptions;
  const isNativeSheet = useIsNativeSheet();

  const handlePressNotifications = useCallback(() => {
    setPane('notifications');
  }, [setPane]);

  const handlePressSort = useCallback(() => {
    setPane('sort');
  }, [setPane]);

  const resetPane = useCallback(() => {
    setPane('initial');
  }, [setPane]);

  const handleNativeDismissed = useCallback(() => {
    resetPane();
    onNativeDismissed?.();
  }, [onNativeDismissed, resetPane]);

  useEffect(() => {
    if (!open && !isNativeSheet) {
      resetPane();
    }
  }, [open, resetPane, isNativeSheet]);

  const title = utils.useGroupTitle(group) ?? 'Loading...';
  const currentUserId = useCurrentUserId();
  const currentUserIsAdmin = utils.useIsAdmin(groupId, currentUserId);
  if (group?.id !== groupId) return null;

  const initial = (
    <GroupOptionsSheetContent
      contextMenu={contextMenu}
      currentUserIsAdmin={currentUserIsAdmin}
      onPressNotifications={handlePressNotifications}
      onPressSort={handlePressSort}
      chatTitle={title}
      group={group}
      onOpenChange={onOpenChange}
    />
  );
  const notifications = (
    <NotificationsSheetContent chatTitle={title} onPressBack={resetPane} />
  );
  const sort = (
    <SortChannelsSheetContent chatTitle={title} onPressBack={resetPane} />
  );
  const content =
    pane === 'notifications' ? (
      notifications
    ) : pane === 'edit' ? (
      <EditGroupSheetContent
        chatTitle={title}
        onPressBack={resetPane}
        onOpenChange={onOpenChange}
      />
    ) : pane === 'sort' ? (
      sort
    ) : (
      initial
    );

  if (isDesktopFlyout) return content;

  return (
    <ActionSheet
      open={open}
      onOpenChange={onOpenChange}
      modal
      nativeExpoUI
      onNativeDismissed={handleNativeDismissed}
    >
      <ChatOptionsContext.Provider value={chatOptions}>
        {isNativeSheet && pane !== 'edit' ? (
          <ExpoUIPaneStack
            selected={pane}
            onSelectionChange={(selected) => setPane(selected)}
            initial={initial}
            notifications={notifications}
            sort={sort}
          />
        ) : (
          content
        )}
      </ChatOptionsContext.Provider>
    </ActionSheet>
  );
}

export function GroupOptionsSheetContent({
  contextMenu,
  chatTitle,
  group,
  currentUserIsAdmin,
  onPressNotifications,
  onPressSort,
  onOpenChange,
}: {
  contextMenu?: DesktopMenuPosition;
  group: db.Group;
  chatTitle: string;
  currentUserIsAdmin: boolean;
  onPressNotifications: () => void;
  onPressSort: () => void;
  onOpenChange: (open: boolean, clearChat?: boolean) => void;
}) {
  const { markGroupRead, onPressChatDetails, togglePinned, onPressInvite } =
    useChatOptions();
  const canMarkRead = group.unread?.count !== 0;
  const canSortChannels = (group.channels?.length ?? 0) > 1;
  const canInvite = currentUserIsAdmin || group.privacy === 'public';
  const isPinned = group?.pin;
  const isErrored = group?.joinStatus === 'errored';
  const baseVolumeLevel = store.useBaseVolumeLevel();
  const tabBarToggle = useTabBarPinToggle(group.id, { title: chatTitle });

  const wrappedAction = useCallback(
    (action: () => void, clearChat = true) => {
      action();
      if (!contextMenu) onOpenChange(false, clearChat);
    },
    [contextMenu, onOpenChange]
  );

  const wrappedInviteAction = useCallback(() => {
    // Just call the invite handler - let the context manage the sheet lifecycle
    if (onPressInvite) {
      onPressInvite();
    }
  }, [onPressInvite]);

  const handlePressChatDetails = useCallback(() => {
    onPressChatDetails({ type: 'group', id: group.id });
  }, [group.id, onPressChatDetails]);

  const handleCancel = useCallback(async () => {
    await store.cancelGroupJoin(group);
    store.leaveGroup(group.id);
  }, [group]);

  const notificationTitle = useMemo(
    () => getNotificationTitle(group.volumeSettings, baseVolumeLevel),
    [group.volumeSettings, baseVolumeLevel]
  );

  const actionGroups = useMemo(
    () =>
      createActionGroups(
        [
          'neutral',
          {
            title: 'Workspace notifications',
            description: notificationTitle,
            action: onPressNotifications,
            endIcon: 'ChevronRight',
          },
          canMarkRead && {
            title: 'Mark all as read',
            action: wrappedAction.bind(null, markGroupRead),
          },
          {
            title: isPinned ? 'Unpin' : 'Pin',
            endIcon: 'Pin',
            action: wrappedAction.bind(null, togglePinned),
          },
          tabBarToggle && {
            title: tabBarToggle.title,
            endIcon: 'Home',
            action: wrappedAction.bind(null, tabBarToggle.action),
          },
          canSortChannels && {
            title: 'Sort channels',
            endIcon: 'ChevronRight',
            action: onPressSort,
          },
        ],
        [
          'neutral',
          canInvite
            ? {
                title: 'Invite people',
                action: wrappedInviteAction,
                endIcon: 'ChevronRight',
                testID: 'GroupOptionsInvitePeopleButton',
              }
            : {
                accent: 'disabled',
                title: 'Invites disabled',
                description: 'Only admins may invite people to this workspace.',
              },
          {
            title: 'Workspace info & settings',
            action: wrappedAction.bind(null, handlePressChatDetails, false),
            endIcon: 'ChevronRight',
            testID: 'GroupOptionsGroupInfoButton',
          },
        ],
        // this is CYA in case the group somehow looks joined but isn't
        isErrored && [
          'negative',
          {
            title: 'Cancel join',
            description: 'Workspace joining failed or timed out',
            action: wrappedAction.bind(null, handleCancel),
          },
        ]
      ),
    [
      notificationTitle,
      canInvite,
      canMarkRead,
      canSortChannels,
      handlePressChatDetails,
      isPinned,
      markGroupRead,
      onPressNotifications,
      onPressSort,
      tabBarToggle,
      togglePinned,
      wrappedAction,
      wrappedInviteAction,
      handleCancel,
      isErrored,
    ]
  );

  const memberCount = group ? utils.getGroupMemberCount(group) : 0;
  const privacy = group?.privacy
    ? group.privacy.charAt(0).toUpperCase() + group.privacy.slice(1)
    : '';
  const subtitle = memberCount
    ? `${privacy} workspace with ${memberCount} member${memberCount === 1 ? '' : 's'}`
    : '';

  if (contextMenu) {
    return (
      <DesktopChatMenu
        position={contextMenu}
        groups={actionGroups}
        onPressNotifications={onPressNotifications}
        onPressSort={onPressSort}
        onOpenChange={onOpenChange}
      />
    );
  }

  return (
    <ChatOptionsSheetContent
      title={chatTitle}
      subtitle={subtitle}
      actionGroups={actionGroups}
      icon={<ListItem.GroupIcon model={group} />}
    />
  );
}

function DesktopChatMenu({
  position,
  groups,
  onPressNotifications,
  onPressSort,
  onOpenChange,
}: {
  position: DesktopMenuPosition;
  groups: ActionGroup[];
  onPressNotifications: () => void;
  onPressSort?: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { currentLevel, options, updateVolume, isLoading } =
    useChatVolumeOptions();
  const sort = useSortActions(db.channelSortPreference.useValue());
  const notifications = options.map(({ title, value }) => ({
    title,
    selected: currentLevel === value,
    action: () => updateVolume(value),
  }));
  const menu = groups.map(({ actions, accent }) => ({
    accent,
    actions: actions.map((item) => {
      if (item.action === onPressNotifications) {
        return { ...item, submenu: [{ actions: notifications }] };
      }
      if (onPressSort && item.action === onPressSort) {
        return { ...item, submenu: sort };
      }
      return item;
    }),
  }));
  useDesktopMenu(isLoading ? undefined : position, menu, (shown) =>
    onOpenChange(!shown)
  );
  return null;
}

function useSortActions(selected?: string | null) {
  const { setChannelSortPreference } = useChatOptions();

  return useMemo(
    () =>
      createActionGroups([
        'neutral',
        {
          title: 'Sort by recency',
          selected: selected === 'recency',
          action: () => setChannelSortPreference?.('recency'),
        },
        {
          title: 'Sort by arrangement',
          selected: selected === 'arranged',
          action: () => setChannelSortPreference?.('arranged'),
        },
      ]),
    [selected, setChannelSortPreference]
  );
}

function SortChannelsSheetContent({
  chatTitle,
  onPressBack,
}: {
  chatTitle: string;
  onPressBack: () => void;
}) {
  const sortActions = useSortActions();

  return (
    <ChatOptionsSheetContent
      title={'Sort channels in ' + chatTitle}
      subtitle="Choose your display preference"
      actionGroups={sortActions}
      icon={<SheetBackButton onPress={onPressBack} />}
      onBack={onPressBack}
    />
  );
}

function EditGroupSheetContent({
  chatTitle,
  onPressBack,
  onOpenChange,
}: {
  chatTitle: string;
  onPressBack: () => void;
  onOpenChange: (open: boolean, clearChat?: boolean) => void;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const { onPressGroupMeta, onPressManageChannels, onPressGroupPrivacy } =
    useChatOptions();

  const wrappedAction = useCallback(
    (action: () => void, clearChat = true) => {
      action();
      onOpenChange(false, clearChat);
    },
    [onOpenChange]
  );

  const editActions = useMemo(
    () =>
      createActionGroups([
        'neutral',
        {
          title: 'Edit workspace info',
          description: 'Change name, description, and image',
          action: wrappedAction.bind(null, onPressGroupMeta, false),
          endIcon: 'ChevronRight',
          testID: 'GroupOptionsEditGroupInfoButton',
        },
        {
          title: 'Manage channels',
          description: 'Add or remove channels in this workspace',
          action: wrappedAction.bind(null, onPressManageChannels, false),
          endIcon: 'ChevronRight',
        },
        {
          title: 'Privacy',
          description: 'Change who can find or join this workspace',
          action: wrappedAction.bind(null, onPressGroupPrivacy, false),
          endIcon: 'ChevronRight',
        },
        !isWindowNarrow && {
          title: 'Back',
          action: onPressBack,
          startIcon: 'ChevronLeft',
        },
      ]),
    [
      onPressGroupMeta,
      onPressGroupPrivacy,
      onPressManageChannels,
      onPressBack,
      isWindowNarrow,
      wrappedAction,
    ]
  );

  return (
    <ChatOptionsSheetContent
      title={'Edit ' + chatTitle}
      subtitle="Edit workspace details"
      actionGroups={editActions}
      icon={<SheetBackButton onPress={onPressBack} />}
      onBack={onPressBack}
    />
  );
}

type ChannelPanes = 'initial' | 'notifications';

const ChannelOptionsSheetLoader = memo(
  ({
    channelId,
    contextMenu,
    open,
    onOpenChange,
    onNativeDismissed,
    isDesktopFlyout,
  }: SheetLoaderProps & { channelId: string }) => {
    const [pane, setPane] = useState<ChannelPanes>('initial');
    const chatOptions = useChatOptions();
    const isNativeSheet = useIsNativeSheet();
    const { channel, group } = chatOptions;
    const groupTitle = utils.useGroupTitle(group) ?? 'workspace';
    const channelTitle = utils.useChannelTitle(channel ?? null) ?? 'channel';
    const isSingleChannelGroup = group?.channels?.length === 1;
    const chatTitle = isSingleChannelGroup ? groupTitle : channelTitle;
    const handlePressNotifications = useCallback(() => {
      setPane('notifications');
    }, [setPane]);

    const resetPane = useCallback(() => {
      setPane('initial');
    }, [setPane]);

    const handleNativeDismissed = useCallback(() => {
      resetPane();
      onNativeDismissed?.();
    }, [onNativeDismissed, resetPane]);

    useEffect(() => {
      if (!open && !isNativeSheet) {
        resetPane();
      }
    }, [open, resetPane, isNativeSheet]);

    if (channel?.id !== channelId) return null;

    const initial = (
      <ChannelOptionsSheetContent
        contextMenu={contextMenu}
        chatTitle={chatTitle}
        channel={channel}
        onPressNotifications={handlePressNotifications}
        onOpenChange={onOpenChange}
      />
    );
    const notifications = (
      <NotificationsSheetContent
        chatTitle={chatTitle}
        onPressBack={resetPane}
      />
    );
    const content = pane === 'notifications' ? notifications : initial;

    if (isDesktopFlyout) return content;

    return (
      <ActionSheet
        open={open}
        onOpenChange={onOpenChange}
        modal
        nativeExpoUI
        onNativeDismissed={handleNativeDismissed}
      >
        <ChatOptionsContext.Provider value={chatOptions}>
          {isNativeSheet ? (
            <ExpoUIPaneStack
              selected={pane}
              onSelectionChange={(selected) => {
                if (selected !== 'sort') {
                  setPane(selected);
                }
              }}
              initial={initial}
              notifications={notifications}
            />
          ) : (
            content
          )}
        </ChatOptionsContext.Provider>
      </ActionSheet>
    );
  }
);
ChannelOptionsSheetLoader.displayName = 'ChannelOptionsSheetLoader';

export function ChannelOptionsSheetContent({
  contextMenu,
  chatTitle,
  channel,
  onPressNotifications,
  onOpenChange,
}: {
  contextMenu?: DesktopMenuPosition;
  chatTitle: string;
  channel: db.Channel;
  onPressNotifications: () => void;
  onOpenChange: (open: boolean, clearChat?: boolean) => void;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const isWideWeb = isWeb && !isWindowNarrow;
  const {
    group,
    onPressChatDetails,
    onPressChannelMembers,
    onPressChannelMeta,
    onPressChannelTemplate,
    togglePinned,
    leaveChannel,
    markChannelRead,
  } = useChatOptions();
  const { data: hooksPreview } = store.useChannelHooksPreview(channel.id);
  const projectPinActions = useProjectPinActions({ channel, group });
  const visibleProjectActions = useMemo(
    () =>
      isWideWeb
        ? projectPinActions.filter((action) => action.id === 'setMainChat')
        : projectPinActions,
    [isWideWeb, projectPinActions]
  );
  const channelTitle = utils.useChannelTitle(channel) ?? 'this channel';
  const tabBarToggle = useTabBarPinToggle(
    channel.groupId && !isWideWeb ? channel.id : undefined,
    { title: channelTitle }
  );

  const currentUserIsChannelHost = channel.currentUserIsHost ?? false;
  const channelActionCapabilities = utils.getChannelActionCapabilities(
    channel,
    group
  );

  const groupTitle = utils.useGroupTitle(group) ?? 'workspace';
  const isSingleChannelGroup = group?.channels?.length === 1;
  // A Bucket has no unread row at all, so the bare `!== 0` test read
  // `undefined` as unread and offered the action; +readChannel then retries
  // an %activity operation that cannot succeed for this channel type.
  const canMarkRead =
    utils.channelSupportsNotifications(channel) && channel.unread?.count !== 0;
  const baseVolumeLevel = store.useBaseVolumeLevel();

  const handlePressGroupDetails = useCallback(() => {
    if (!group) {
      throw new Error("Channel doesn't have a group");
    }
    onPressChatDetails({ type: 'group', id: group.id });
  }, [group, onPressChatDetails]);

  const handlePressChannelDetails = useCallback(() => {
    onPressChatDetails({
      type: 'channel',
      id: channel.id,
      groupId: channel.groupId ?? undefined,
    });
  }, [channel.id, channel.groupId, onPressChatDetails]);

  const handleCopyChannelLink = useCopyChannelLink(channel.id);

  const wrappedAction = useCallback(
    (action: () => void, clearChat = true) => {
      action();
      if (!contextMenu) onOpenChange(false, clearChat);
    },
    [contextMenu, onOpenChange]
  );

  const notificationTitle = useMemo(
    () => getNotificationTitle(channel.volumeSettings, baseVolumeLevel),
    [channel.volumeSettings, baseVolumeLevel]
  );

  const actionGroups: ActionGroup[] = useMemo(
    () =>
      createActionGroups(
        [
          'neutral',
          utils.channelSupportsNotifications(channel) && {
            title: group ? 'Channel notifications' : 'Chat notifications',
            description: notificationTitle,
            endIcon: 'ChevronRight',
            action: onPressNotifications,
          },
          {
            title: channel?.pin ? 'Unpin' : 'Pin',
            endIcon: 'Pin',
            action: wrappedAction.bind(null, togglePinned),
          },
          tabBarToggle && {
            title: tabBarToggle.title,
            endIcon: 'Home',
            action: wrappedAction.bind(null, tabBarToggle.action),
          },
          ...visibleProjectActions.map(({ id, title, icon, action }) => ({
            // Beside the home list's own Pin, this needs saying in full.
            title: id === 'moveToFront' ? 'Move to front of home pins' : title,
            endIcon: icon,
            action: wrappedAction.bind(null, action),
          })),
          canMarkRead && {
            title: 'Mark as read',
            action: wrappedAction.bind(null, () =>
              markChannelRead({ includeThreads: true })
            ),
          },
        ],
        channel.type === 'groupDm' && [
          'neutral',
          {
            title: 'Edit group info',
            endIcon: 'ChevronRight',
            action: wrappedAction.bind(null, onPressChannelMeta, false),
          },
          {
            title: 'Members',
            endIcon: 'ChevronRight',
            action: wrappedAction.bind(null, onPressChannelMembers, false),
          },
        ],
        group && [
          'neutral',
          {
            title: 'Channel info & settings',
            action: wrappedAction.bind(null, handlePressChannelDetails, false),
            endIcon: 'ChevronRight',
          },
          {
            title: 'Workspace info & settings',
            action: wrappedAction.bind(null, handlePressGroupDetails, false),
            endIcon: 'ChevronRight',
            testID: 'GroupOptionsGroupInfoButton',
          },
          {
            title: 'Copy link to channel',
            endIcon: 'Copy',
            action: wrappedAction.bind(null, handleCopyChannelLink),
          },
        ],

        // Templating copies the source channel's type, and a bulletin
        // ('notebook', the %diary type) can no longer be created.
        hooksPreview &&
          channel.type !== 'notebook' && [
            'neutral',
            {
              title: 'Use channel as template',
              description: 'Create a new channel based on this one',
              endIcon: 'Copy',
              action: wrappedAction.bind(null, onPressChannelTemplate),
            },
          ],
        currentUserIsChannelHost &&
          channelActionCapabilities.canDelete && [
            'negative',
            {
              title: 'Cannot leave channel',
              description: 'Host (you) must delete to leave',
              disabled: true,
            },
          ],
        !currentUserIsChannelHost &&
          channelActionCapabilities.canLeave && [
            'negative',
            {
              title: group ? `Leave channel` : 'Leave chat',
              endIcon: 'LogOut',
              action: wrappedAction.bind(null, leaveChannel),
            },
          ]
      ),
    [
      notificationTitle,
      onPressNotifications,
      channel,
      wrappedAction,
      togglePinned,
      tabBarToggle,
      visibleProjectActions,
      canMarkRead,
      markChannelRead,
      onPressChannelMeta,
      onPressChannelMembers,
      group,
      handlePressChannelDetails,
      handlePressGroupDetails,
      handleCopyChannelLink,
      hooksPreview,
      onPressChannelTemplate,
      currentUserIsChannelHost,
      channelActionCapabilities.canDelete,
      channelActionCapabilities.canLeave,
      leaveChannel,
    ]
  );

  const subtitle = useMemo(() => {
    if (!channel) {
      return '';
    }
    switch (channel.type) {
      case 'dm':
        return `Chat with ${channel.contactId}`;
      case 'groupDm':
        return channel.members && channel.members?.length > 2
          ? `Chat with ${channel.members[0].contactId} and ${channel.members?.length - 1} others`
          : 'Group chat';
      default:
        return group
          ? isSingleChannelGroup
            ? `Workspace with ${utils.getGroupMemberCount(group)} members`
            : `Channel in ${groupTitle}`
          : '';
    }
  }, [channel, group, groupTitle, isSingleChannelGroup]);

  if (contextMenu) {
    return (
      <DesktopChatMenu
        position={contextMenu}
        groups={actionGroups}
        onPressNotifications={onPressNotifications}
        onOpenChange={onOpenChange}
      />
    );
  }

  return (
    <ChatOptionsSheetContent
      title={chatTitle ?? ''}
      subtitle={subtitle}
      actionGroups={actionGroups}
      icon={<ListItem.ChannelIcon model={channel} />}
    />
  );
}

export function ChatOptionsSheetContent({
  actionGroups,
  title,
  subtitle,
  icon,
  onBack,
}: {
  actionGroups: ActionGroup[];
  title: string;
  subtitle: string;
  icon?: ReactElement;
  onBack?: () => void;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const { nativePresentation } = useContext(ActionSheetContext);
  const isDesktopFlyout = isWeb && !isWindowNarrow;

  if (nativePresentation) {
    return (
      <ExpoUIActionContent
        title={title}
        subtitle={subtitle}
        icon={icon}
        onBack={onBack}
        actionGroups={actionGroups}
      />
    );
  }

  return (
    <>
      {isWindowNarrow && (
        <ActionSheet.Header leadingIcon={!!icon}>
          {icon}
          <ActionSheet.ActionContent>
            <ListItem.Title>{title}</ListItem.Title>
            <ListItem.Subtitle $gtSm={{ maxWidth: '100%' }}>
              {subtitle}
            </ListItem.Subtitle>
          </ActionSheet.ActionContent>
        </ActionSheet.Header>
      )}
      <ActionSheet.Content
        width={
          isDesktopFlyout
            ? DESKTOP_FLYOUT_MIN_WIDTH
            : isWindowNarrow
              ? '100%'
              : 240
        }
      >
        <ActionSheet.SimpleActionGroupList actionGroups={actionGroups} />
      </ActionSheet.Content>
    </>
  );
}

function NotificationsSheetContent({
  chatTitle,
  onPressBack,
}: {
  chatTitle?: string | null;
  onPressBack: () => void;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const { currentLevel, options, updateVolume } = useChatVolumeOptions();

  const notificationActions = useMemo(
    () =>
      createActionGroups([
        'neutral',
        ...options.map(
          ({ title, value }): Action => ({
            title,
            accent: currentLevel === value ? 'positive' : 'neutral',
            action: () => updateVolume(value),
            endIcon: currentLevel === value ? 'Checkmark' : undefined,
          })
        ),
        !isWindowNarrow && {
          title: 'Back',
          action: onPressBack,
          startIcon: 'ChevronLeft',
        },
      ]),
    [currentLevel, updateVolume, isWindowNarrow, onPressBack, options]
  );
  return (
    <ChatOptionsSheetContent
      title={chatTitle ? 'Notifications for ' + chatTitle : 'Notifications'}
      actionGroups={notificationActions}
      subtitle={'Set what you want to be notified about'}
      icon={<SheetBackButton onPress={onPressBack} />}
      onBack={onPressBack}
    />
  );
}

function SheetBackButton({ onPress }: { onPress: () => void }) {
  return (
    <IconButton width="$4xl" onPress={onPress}>
      <Icon type="ChevronLeft" />
    </IconButton>
  );
}
