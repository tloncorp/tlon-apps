import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AnalyticsEvent, createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useCallback, useEffect, useState } from 'react';

import { useChatSettingsNavigation } from '../../hooks/useChatSettingsNavigation';
import { useGroupContext } from '../../hooks/useGroupContext';
import { useProjectMainChat } from '../../hooks/useProjectWorkspace';
import { getTopLevelTabRoute } from '../../navigation/topLevelTabs';
import type { RootStackParamList } from '../../navigation/types';
import { useRootNavigation } from '../../navigation/utils';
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
  const mainChatId = useProjectMainChat(group)?.id;
  const isFocused = useIsFocused();

  // A project has no channel list of its own. Deep links, restored state and
  // the back stack can still land here, so send those to its main chat.
  useEffect(() => {
    if (isFocused && mainChatId) {
      navigation.replace('Channel', {
        channelId: mainChatId,
        groupId,
        disableTransition: true,
      });
    }
  }, [groupId, isFocused, mainChatId, navigation]);

  return mainChatId ? null : <GroupChannelsScreenContent groupId={groupId} />;
}

export function GroupChannelsScreenContent({
  groupId: id,
  focusedChannelId,
}: {
  groupId: string;
  focusedChannelId?: string;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const { group } = useGroupContext({ groupId: id });
  const [inviteSheetGroup, setInviteSheetGroup] = useState<string | null>(null);
  const { data: unjoinedChannels } = store.useUnjoinedGroupChannels(
    group?.id ?? ''
  );
  const { navigateToChannel, navigation } = useRootNavigation();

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
    if (isWindowNarrow) {
      const route = getTopLevelTabRoute('ChatList');
      navigation.navigate(route.name, route.params, { pop: true });
    } else {
      // Reset is necessary on desktop to ensure that the ChannelStack is cleared
      navigation.reset({
        index: 0,
        routes: [{ name: 'Home' }],
      });
    }
  }, [navigation, isWindowNarrow]);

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
      initialChat={{ type: 'group', id }}
      {...chatSettingsNav}
      onLeaveChannel={handleLeaveChannel}
    >
      <NavigationProvider focusedChannelId={focusedChannelId}>
        <GroupChannelsScreenView
          onChannelPressed={handleChannelSelected}
          onBackPressed={handleGoBackPressed}
          onJoinChannel={handleJoinChannel}
          onGoToGroupMembers={handleGoToGroupMembers}
          onPressManageChannels={chatSettingsNav.onPressManageChannels}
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
