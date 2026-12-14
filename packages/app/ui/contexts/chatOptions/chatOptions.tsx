import * as ub from '@tloncorp/api/urbit';
import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { ConfirmDialog, useIsWindowNarrow } from '@tloncorp/ui';
import { noop } from 'lodash';
import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';

import { ChatOptionsSheet } from '../../components/ChatOptionsSheet';
import { InviteUsersSheet } from '../../components/InviteUsersSheet';
import { useChannelTitle } from '../../utils';
import { ChatOptionsContext, ChatOptionsContextValue } from './context';

export type { ChatOptionsContextValue };

type ChatOptionsProviderProps = {
  children: ReactNode;
  listChats?: db.GroupedChats;
  /** The parent already requests a sync for this workspace. */
  parentGroupId?: string;
  onPressGroupMeta?: (
    groupId: string,
    fromBlankChannel?: boolean,
    fromChatDetails?: boolean
  ) => void;
  onPressGroupMembers?: (groupId: string, fromChatDetails?: boolean) => void;
  onPressManageChannels?: (groupId: string, fromChatDetails?: boolean) => void;
  onPressInvite?: (groupId: string) => void;
  onPressGroupPrivacy?: (groupId: string, fromChatDetails?: boolean) => void;
  onPressChannelMembers?: (channelId: string) => void;
  onPressChannelMeta?: (channelId: string) => void;
  onPressChannelTemplate?: (channelId: string) => void;
  onPressRoles?: (groupId: string, fromChatDetails?: boolean) => void;
  onPressChatDetails?: (chat: {
    type: 'group' | 'channel';
    id: string;
    groupId?: string;
  }) => void;
  onLeaveGroup?: () => void;
  onLeaveChannel?: (groupId: string, channelId: string) => void;
  initialChat?: {
    id: string;
    type: 'group' | 'channel';
    groupId?: string;
  };
};

export const ChatOptionsProvider = ({
  children,
  listChats,
  parentGroupId,
  initialChat,
  onPressGroupMeta,
  onPressGroupMembers = noop,
  onPressManageChannels,
  onPressInvite,
  onPressGroupPrivacy,
  onPressChannelMembers,
  onPressChannelMeta,
  onPressChannelTemplate = noop,
  onPressRoles,
  onPressChatDetails = noop,
  onLeaveGroup: navigateOnLeave,
  onLeaveChannel: navigateToGroupOnLeave,
}: ChatOptionsProviderProps) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMountGeneration, setSheetMountGeneration] = useState<
    number | null
  >(null);
  const sheetGenerationRef = useRef(0);
  const sheetOpenRef = useRef(false);
  const [inviteSheetOpen, setInviteSheetOpen] = useState(false);
  const [inviteGroupId, setInviteGroupId] = useState<string>();
  const pendingInvite = useRef<{ generation: number; groupId: string } | null>(
    null
  );
  const inviteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelPendingInvite = useCallback(() => {
    pendingInvite.current = null;
    if (inviteTimer.current !== null) {
      clearTimeout(inviteTimer.current);
      inviteTimer.current = null;
    }
  }, []);
  useEffect(() => cancelPendingInvite, [cancelPendingInvite]);
  const [leaveChannelDialogOpen, setLeaveChannelDialogOpen] = useState(false);
  const [leaveChannelTitle, setLeaveChannelTitle] = useState<string | null>(
    null
  );
  const [leaveChannelData, setLeaveChannelData] = useState<db.Channel | null>(
    null
  );
  const [chat, setChat] = useState<{
    id: string;
    type: 'group' | 'channel';
  } | null>(initialChat ?? null);
  const isWindowNarrow = useIsWindowNarrow();

  const openSheet = useCallback(
    (chatId: string, chatType: 'group' | 'channel') => {
      trackEvent(AnalyticsEvent.ChatOptionsOpened, { type: chatType });
      cancelPendingInvite();
      const generation = sheetGenerationRef.current + 1;
      sheetGenerationRef.current = generation;
      setChat({
        id: chatId,
        type: chatType,
      });
      setSheetMountGeneration(generation);
      sheetOpenRef.current = true;
      setSheetOpen(true);
    },
    [cancelPendingInvite]
  );

  const closeInviteSheet = useCallback(() => {
    setInviteSheetOpen(false);
  }, []);

  const closeSheet = useCallback(() => {
    sheetOpenRef.current = false;
    setSheetOpen(false);
    return true;
  }, []);

  const handleSheetOpenChange = useCallback((open: boolean) => {
    sheetOpenRef.current = open;
    setSheetOpen(open);
  }, []);

  const handleSheetDismissed = useCallback((generation: number) => {
    if (sheetGenerationRef.current !== generation || sheetOpenRef.current) {
      return;
    }

    setChat(null);
    setSheetMountGeneration(null);
    const invite = pendingInvite.current;
    pendingInvite.current = null;
    if (invite?.generation === generation) {
      setInviteGroupId(invite.groupId);
      setInviteSheetOpen(true);
    }
  }, []);

  const updateChat = useCallback(
    (newChat: { id: string; type: 'group' | 'channel' } | null) => {
      setChat(newChat);
    },
    []
  );

  // Defensive: restore chat from initialChat if cleared unexpectedly.
  // This handles edge cases where setChat(null) is called (e.g., when
  // ChatOptionsSheet closes) but we're still on a screen that needs
  // the chat context (e.g., after navigating to ChatDetailsScreen and back).
  // Without this, groupId becomes undefined and actions like "Customize"
  // in EmptyChannelNotice fail silently.
  useEffect(() => {
    if (chat === null && initialChat) {
      setChat(initialChat);
    }
  }, [chat, initialChat]);

  useEffect(() => {
    if (!isWindowNarrow) {
      cancelPendingInvite();
      sheetOpenRef.current = false;
      setSheetOpen(false);
      setSheetMountGeneration(null);
    }
  }, [isWindowNarrow, cancelPendingInvite]);

  const isChannel = chat?.type === 'channel';
  const isGroup = chat?.type === 'group';

  const { data: channel } = store.useChannel({
    id: isChannel ? chat.id : undefined,
  });
  const channelTitle = useChannelTitle(channel ?? null);
  const groupId = isGroup
    ? chat.id
    : (channel?.groupId ?? initialChat?.groupId ?? undefined);
  const channelId = isChannel ? chat.id : undefined;
  // Desktop menus have no roster header. The live list already has the
  // actions' fields, but includes unjoined channels that getGroup omits.
  const listGroup = useMemo(() => {
    if (!listChats || !isGroup || isWindowNarrow) return;
    const matches = (item: db.Chat) =>
      item.type === 'group' && item.id === groupId;
    const item =
      listChats.pinned.find(matches) ?? listChats.unpinned.find(matches);
    if (item?.type !== 'group') return;
    return {
      ...item.group,
      channels: item.group.channels?.filter(
        (channel) => channel.currentUserIsMember
      ),
    };
  }, [listChats, isGroup, isWindowNarrow, groupId]);
  const { data: fullGroup } = store.useGroup({
    id: listGroup ? undefined : groupId,
  });
  const group = listGroup ?? fullGroup;

  useEffect(() => {
    async function syncGroup() {
      if (!groupId || groupId === parentGroupId) return;

      try {
        await store.syncGroup(groupId, {
          priority: store.SyncPriority.Low,
        });
      } catch (error) {
        console.error('sync failed for', groupId, error);
      }
    }

    syncGroup();
  }, [groupId, parentGroupId]);

  const togglePinned = useCallback(async () => {
    if (!chat) return;
    // A previous pin can still be propagating to the list.
    const current = await db.getChatForPin(chat);
    if (!current) {
      console.warn(`Chat ${chat.id} not found`);
      return;
    }
    const res = logic.whichPin({
      chat,
      channel:
        chat.type === 'channel' && channel
          ? { ...channel, pin: current.pin }
          : null,
      group:
        chat.type === 'group' && group ? { ...group, pin: current.pin } : null,
    });

    await logic.doPin(res, {
      unpinItem: store.unpinItem,
      pinChannel: store.pinChannel,
      pinGroup: store.pinGroup,
    });
  }, [chat, channel, group]);

  const updateVolume = useCallback(
    async (level: ub.NotificationLevel | null) => {
      let didUpdate = false;
      if (chat?.type === 'group' && group) {
        didUpdate = await store.setGroupVolumeLevel({ group, level });
      } else if (chat?.type === 'channel' && channel) {
        didUpdate = await store.setChannelVolumeLevel({ channel, level });
      }
      if (didUpdate) {
        trackEvent(AnalyticsEvent.NotificationLevelChanged, {
          level: level ?? 'default',
        });
      }
    },
    [channel, chat, group]
  );

  const leaveGroup = useCallback(async () => {
    if (groupId) {
      await store.leaveGroup(groupId);
    }
    navigateOnLeave?.();
    closeSheet();
  }, [closeSheet, groupId, navigateOnLeave]);

  const onLeaveChannelConfirmed = useCallback(async () => {
    if (!leaveChannelData) {
      return;
    }
    const isDm =
      leaveChannelData.type === 'dm' || leaveChannelData.type === 'groupDm';

    if (isDm) {
      // Leaving a DM - navigate to Messages tab
      store.respondToDMInvite({
        channel: leaveChannelData,
        accept: false,
      });
      navigateOnLeave?.();
    } else if (leaveChannelData.groupId) {
      // Leaving a channel in a group - navigate to the first available channel
      store.leaveGroupChannel(leaveChannelData.id);
      await navigateToGroupOnLeave?.(
        leaveChannelData.groupId,
        leaveChannelData.id
      );
    } else {
      // Fallback
      store.leaveGroupChannel(leaveChannelData.id);
      navigateOnLeave?.();
    }
    setLeaveChannelData(null);
    closeSheet();
  }, [leaveChannelData, closeSheet, navigateOnLeave, navigateToGroupOnLeave]);

  const leaveChannel = useCallback(() => {
    setLeaveChannelTitle(channelTitle);
    setLeaveChannelData(channel ?? null);
    setLeaveChannelDialogOpen(true);
  }, [channelTitle, channel]);

  const markGroupRead = useCallback(async () => {
    closeSheet();
    if (groupId && (await store.markGroupRead(groupId, true))) {
      trackEvent(AnalyticsEvent.ChatMarkedRead);
    }
  }, [closeSheet, groupId]);

  const markChannelRead = useCallback(
    async ({ includeThreads }: { includeThreads?: boolean } = {}) => {
      if (
        channelId &&
        (await store.markChannelRead({
          id: channelId,
          groupId: groupId,
          includeThreads,
        }))
      ) {
        trackEvent(AnalyticsEvent.ChatMarkedRead);
      }
    },
    [channelId, groupId]
  );

  const setChannelSortPreference = useCallback(
    async (sortBy: 'recency' | 'arranged') => {
      closeSheet();
      if ((await db.channelSortPreference.getValue(true)) !== sortBy) {
        await db.channelSortPreference.setValue(sortBy);
        trackEvent(AnalyticsEvent.ChannelSortChanged, { sort: sortBy });
      }
    },
    [closeSheet]
  );

  const handlePressInvite = useCallback(() => {
    if (groupId) {
      if (onPressInvite) {
        closeSheet();
        onPressInvite?.(groupId);
      } else {
        // if not handled by the parent, open built in invite sheet
        cancelPendingInvite();
        if (
          Platform.OS !== 'web' &&
          isWindowNarrow &&
          sheetOpenRef.current &&
          sheetMountGeneration !== null
        ) {
          pendingInvite.current = {
            generation: sheetMountGeneration,
            groupId,
          };
          closeSheet();
          return;
        }
        closeSheet();
        inviteTimer.current = setTimeout(() => {
          inviteTimer.current = null;
          setInviteGroupId(groupId);
          setInviteSheetOpen(true);
        }, 300);
      }
    }
  }, [
    closeSheet,
    groupId,
    onPressInvite,
    cancelPendingInvite,
    isWindowNarrow,
    sheetMountGeneration,
  ]);

  const handlePressChannelMeta = useCallback(() => {
    if (channelId) {
      onPressChannelMeta?.(channelId);
      closeSheet();
    }
  }, [channelId, closeSheet, onPressChannelMeta]);

  const handlePressGroupMeta = useCallback(
    (fromBlankChannel?: boolean) => {
      if (groupId) {
        onPressGroupMeta?.(groupId, fromBlankChannel, true);
        closeSheet();
      }
    },
    [closeSheet, groupId, onPressGroupMeta]
  );

  const handlePressManageChannels = useCallback(() => {
    if (groupId) {
      onPressManageChannels?.(groupId, true);
      closeSheet();
    }
  }, [groupId, onPressManageChannels, closeSheet]);

  const handlePressChannelMembers = useCallback(() => {
    if (channelId) {
      onPressChannelMembers?.(channelId);
      closeSheet();
    }
  }, [channelId, closeSheet, onPressChannelMembers]);

  const handlePressGroupMembers = useCallback(() => {
    if (groupId) {
      onPressGroupMembers(groupId, true);
      closeSheet();
    }
  }, [closeSheet, groupId, onPressGroupMembers]);

  const handlePressGroupPrivacy = useCallback(() => {
    if (groupId) {
      onPressGroupPrivacy?.(groupId, true);
      closeSheet();
    }
  }, [closeSheet, groupId, onPressGroupPrivacy]);

  const handlePressGroupRoles = useCallback(() => {
    if (groupId) {
      onPressRoles?.(groupId, true);
    }
  }, [groupId, onPressRoles]);

  const handlePressChannelTemplate = useCallback(() => {
    if (channelId) {
      onPressChannelTemplate(channelId);
      closeSheet();
    }
  }, [channelId, closeSheet, onPressChannelTemplate]);

  const handlePressChatDetails = useCallback(
    (params: { type: 'group' | 'channel'; id: string; groupId?: string }) => {
      onPressChatDetails(params);
      closeSheet();
    },
    [closeSheet, onPressChatDetails]
  );

  const contextValue: ChatOptionsContextValue = useMemo(
    () => ({
      group,
      channel,
      markGroupRead,
      markChannelRead,
      onPressGroupMeta: handlePressGroupMeta,
      onPressChannelTemplate: handlePressChannelTemplate,
      onPressGroupMembers: handlePressGroupMembers,
      onPressManageChannels: handlePressManageChannels,
      onPressInvite: handlePressInvite,
      onPressGroupPrivacy: handlePressGroupPrivacy,
      onPressRoles: handlePressGroupRoles,
      onPressChatDetails: handlePressChatDetails,
      leaveGroup,
      leaveChannel,
      togglePinned,
      updateVolume,
      open: openSheet,
      onPressChannelMembers: handlePressChannelMembers,
      onPressChannelMeta: handlePressChannelMeta,
      setChannelSortPreference,
      setChat: updateChat,
    }),
    [
      group,
      channel,
      markGroupRead,
      markChannelRead,
      handlePressGroupMeta,
      handlePressChannelTemplate,
      handlePressGroupMembers,
      handlePressManageChannels,
      handlePressInvite,
      handlePressGroupPrivacy,
      handlePressGroupRoles,
      handlePressChatDetails,
      leaveGroup,
      leaveChannel,
      togglePinned,
      updateVolume,
      openSheet,
      handlePressChannelMembers,
      handlePressChannelMeta,
      setChannelSortPreference,
      updateChat,
    ]
  );

  return (
    <ChatOptionsContext.Provider value={contextValue}>
      {children}
      {isWindowNarrow && (
        <>
          {sheetMountGeneration !== null && (
            <ChatOptionsSheet
              key={sheetMountGeneration}
              open={
                sheetOpen && (chat?.type === 'channel' ? !!channel : !!group)
              }
              onOpenChange={handleSheetOpenChange}
              onNativeDismissed={() =>
                handleSheetDismissed(sheetMountGeneration)
              }
              chat={chat}
            />
          )}
          <InviteUsersSheet
            open={inviteSheetOpen}
            onOpenChange={closeInviteSheet}
            onInviteComplete={() => closeInviteSheet()}
            groupId={inviteGroupId}
          />
        </>
      )}
      <ConfirmDialog
        open={leaveChannelDialogOpen && !!leaveChannelTitle}
        onOpenChange={(open) => {
          setLeaveChannelDialogOpen(open);
          if (!open) {
            setLeaveChannelTitle(null);
            setLeaveChannelData(null);
          }
        }}
        title={`Leave ${leaveChannelTitle ?? 'channel'}?`}
        description="You will no longer receive updates from this channel."
        confirmText="Leave"
        destructive
        onConfirm={onLeaveChannelConfirmed}
      />
    </ChatOptionsContext.Provider>
  );
};
