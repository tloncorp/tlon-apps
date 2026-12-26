import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AnalyticsEvent, createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useChatSettingsNavigation } from '../../hooks/useChatSettingsNavigation';
import { useGroupContext } from '../../hooks/useGroupContext';
import { useProjectMainChat } from '../../hooks/useProjectWorkspace';
import { getTopLevelTabRoute } from '../../navigation/topLevelTabs';
import type { RootStackParamList } from '../../navigation/types';
import {
  useNavigateToWorkspaceActivity,
  useOpenUniversalSearch,
  useRootNavigation,
  useUsesRootStack,
} from '../../navigation/utils';
import {
  ChatOptionsProvider,
  GroupChannelsScreenView,
  InviteUsersSheet,
  NavigationProvider,
  useIsWindowNarrow,
} from '../../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'GroupChannels'>;

const logger = createDevLogger('GroupChannelsScreen', false);

export function GroupChannelsScreen({ route, navigation }: Props) {
  const { groupId } = route.params;
  const { data: group } = store.useGroup({ id: groupId });
  const entryChannelId = useMemo(
    () => logic.getGroupEntryChannel(group)?.id,
    [group]
  );
  const isFocused = useIsFocused();

  // A workspace's channels are in its side panel, so the list is only for a
  // group with nothing to open yet. Deep links, restored state and the back
  // stack can still land here, so send those to the channel it opens on.
  useEffect(() => {
    if (isFocused && entryChannelId) {
      navigation.replace('Channel', {
        channelId: entryChannelId,
        groupId,
        disableTransition: true,
      });
    }
  }, [entryChannelId, groupId, isFocused, navigation]);

  return entryChannelId ? null : (
    <GroupChannelsScreenContent groupId={groupId} />
  );
}

export function GroupChannelsScreenContent({
  groupId: id,
  focusedChannelId,
  focusedScreen,
}: {
  groupId: string;
  focusedChannelId?: string;
  /** The screen showing within the workspace. */
  focusedScreen?: string;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const usesRootStack = useUsesRootStack();
  const { group } = useGroupContext({ groupId: id });
  const [inviteSheetGroup, setInviteSheetGroup] = useState<string | null>(null);
  const { data: unjoinedChannels } = store.useUnjoinedGroupChannels(
    group?.id ?? ''
  );
  const { navigateToChannel, navigation } = useRootNavigation();
  const mainChat = useProjectMainChat(group);
  const navigateToWorkspaceActivity = useNavigateToWorkspaceActivity();
  const handlePressActivity = useCallback(() => {
    if (group && mainChat) {
      navigateToWorkspaceActivity(group.id, mainChat.id);
    }
  }, [group, mainChat, navigateToWorkspaceActivity]);

  const openSearch = useOpenUniversalSearch();
  const handlePressSearch = useCallback(() => {
    openSearch({ groupId: id });
  }, [id, openSearch]);

  const handleGoToGroupMembers = useCallback(() => {
    if (group) {
      navigation.navigate('GroupSettings', {
        state: {
          routes: [{ name: 'GroupMembers', params: { groupId: group.id } }],
          index: 0,
        },
      });
    }
  }, [group, navigation]);

  const handleChannelSelected = useCallback(
    (channel: db.Channel) => {
      logger.trackEvent(
        AnalyticsEvent.ActionGroupChannelSelected,
        logic.getModelAnalytics({ channel })
      );
      navigateToChannel(channel);
    },
    [navigateToChannel]
  );

  const handleGoBackPressed = useCallback(() => {
    const route = getTopLevelTabRoute('ChatList');
    navigation.navigate(route.name, route.params, { pop: true });
  }, [navigation]);

  const handleJoinChannel = useCallback(
    async (channel: db.Channel) => {
      // A Bucket's membership comes from %buckets, not %channels, so there is
      // nothing to join here: one listed as unjoined is one %buckets has not
      // reported, which on a ship without it is every Bucket. A %channels join
      // for it fails and rolls back, so the tap did nothing. Open it instead
      // and let its renderer say whether this ship can use it.
      if (channel.type === 'buckets') {
        handleChannelSelected(channel);
        return;
      }
      try {
        await store.joinGroupChannel({
          channelId: channel.id,
          groupId: id,
        });
      } catch (error) {
        console.error('Failed to join channel:', error);
      }
    },
    [handleChannelSelected, id]
  );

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

  const chatSettingsNav = useChatSettingsNavigation();

  const handleLeaveChannel = useCallback(() => {
    // When leaving a channel from the channels list, don't navigate
    // This should be a no-op as the channel will be removed from the list
  }, []);

  return (
    <ChatOptionsProvider
      onPressInvite={handlePressInvite}
      parentGroupId={id}
      initialChat={{ type: 'group', id }}
      {...chatSettingsNav}
      onLeaveChannel={handleLeaveChannel}
    >
      <NavigationProvider
        focusedChannelId={
          focusedScreen === 'WorkspaceActivity' ? undefined : focusedChannelId
        }
      >
        <GroupChannelsScreenView
          onChannelPressed={handleChannelSelected}
          // On desktop this is a sidebar, which the icon rail leads out of.
          onBackPressed={usesRootStack ? handleGoBackPressed : undefined}
          onJoinChannel={handleJoinChannel}
          onGoToGroupMembers={handleGoToGroupMembers}
          onPressManageChannels={chatSettingsNav.onPressManageChannels}
          onPressActivity={mainChat ? handlePressActivity : undefined}
          onPressSearch={handlePressSearch}
          onPressCreateChannel={chatSettingsNav.onPressCreateChannel}
          focusedScreen={focusedScreen}
          group={group}
          unjoinedChannels={unjoinedChannels}
        />
      </NavigationProvider>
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
