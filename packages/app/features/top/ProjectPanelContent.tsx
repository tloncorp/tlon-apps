import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { isChatChannel } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useCallback, useMemo } from 'react';
import { Platform } from 'react-native';

import { useChatSettingsNavigation } from '../../hooks/useChatSettingsNavigation';
import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { useGroupContext } from '../../hooks/useGroupContext';
import { useProjectMainChat } from '../../hooks/useProjectWorkspace';
import type { RootStackParamList } from '../../navigation/types';
import { ChatOptionsProvider, useIsAdmin } from '../../ui';
import {
  ProjectPanel,
  type ProjectPanelProps,
} from '../../ui/components/ProjectPanel';
import { useShipConnectionStatus } from './useShipConnectionStatus';

/**
 * A workspace's channels and where each thing in them leads, for the page and
 * for the panel pulled in over a chat.
 */
export function ProjectPanelContent({
  groupId,
  channelId,
  selectedChannelId = channelId,
  navigation,
  onBack,
  onSelectChannel,
  ownsHeader,
  topInset,
  bottomInset,
}: {
  groupId: string;
  /** The channel underneath. */
  channelId: string;
  /** The row to mark, when a channel was just picked over that one. */
  selectedChannelId?: string;
  navigation: Pick<NativeStackNavigationProp<RootStackParamList>, 'navigate'>;
  onBack: () => void;
  onSelectChannel: (channel: db.Channel) => void;
} & Pick<ProjectPanelProps, 'ownsHeader' | 'topInset' | 'bottomInset'>) {
  const currentUserId = useCurrentUserId();
  const { group } = useGroupContext({ groupId });
  const mainChat = useProjectMainChat(group);
  const { data: unjoinedChannels } = store.useUnjoinedGroupChannels(groupId);
  const isAdmin = useIsAdmin(groupId, currentUserId);
  const hostStatus = useShipConnectionStatus(group?.hostUserId ?? '', {
    enabled: !!group,
  });

  const { data: currentChannel } = store.useChannel({ id: channelId });

  const sortBy = db.channelSortPreference.useValue();
  const { sections } = useMemo(
    () => logic.getProjectNavSections(group, sortBy),
    [group, sortBy]
  );

  const handlePressChannel = useCallback(
    (channel: db.Channel) => {
      if (channel.id === channelId) {
        onBack();
        return;
      }
      if (Platform.OS === 'ios') void store.prefetchChannel(channel.id);
      onSelectChannel(channel);
    },
    [channelId, onBack, onSelectChannel]
  );

  const handlePressChatDetails = useCallback(
    (chat: { type: 'group' | 'channel'; id: string }) => {
      navigation.navigate('ChatDetails', {
        chatType: chat.type,
        chatId: chat.id,
        groupId,
      });
    },
    [groupId, navigation]
  );
  const handlePressInfo = useCallback(
    () => handlePressChatDetails({ type: 'group', id: groupId }),
    [groupId, handlePressChatDetails]
  );
  const handlePressChannelTemplate = useCallback(
    (templateChannelId: string) => {
      navigation.navigate('ChannelTemplate', { channelId: templateChannelId });
    },
    [navigation]
  );
  const openManageChannels = useCallback(
    (createChannel: boolean) => {
      navigation.navigate('GroupSettings', {
        state: {
          routes: [
            { name: 'ManageChannels', params: { groupId, createChannel } },
          ],
          index: 0,
        },
      });
    },
    [groupId, navigation]
  );
  const handlePressJoinRequests = useCallback(() => {
    navigation.navigate('GroupSettings', {
      state: {
        routes: [{ name: 'GroupMembers', params: { groupId } }],
        index: 0,
      },
    });
  }, [groupId, navigation]);
  const handlePressSearch = useCallback(() => {
    navigation.navigate('ChannelSearch', { channelId, groupId });
  }, [channelId, groupId, navigation]);
  const handlePressActivity = useCallback(() => {
    navigation.navigate('WorkspaceActivity', { groupId });
  }, [groupId, navigation]);

  const handlePressJoin = useCallback(
    (channel: db.Channel) => {
      // As in the channel list: %buckets decides its own membership.
      if (channel.type === 'buckets') {
        handlePressChannel(channel);
        return;
      }
      store
        .joinGroupChannel({ channelId: channel.id, groupId })
        .catch((error) => {
          console.error('Failed to join channel:', error);
        });
    },
    [groupId, handlePressChannel]
  );

  const chatSettingsNav = useChatSettingsNavigation();
  const initialChat = useMemo(
    () => ({ type: 'group', id: groupId }) as const,
    [groupId]
  );
  // Leaving a channel from the list keeps the list open, unless it is the one
  // underneath.
  const handleLeaveChannel = useCallback(
    async (leftGroupId: string, leftChannelId: string) => {
      if (leftChannelId === channelId) {
        await chatSettingsNav.onLeaveChannel(leftGroupId, leftChannelId);
      }
    },
    [channelId, chatSettingsNav]
  );

  if (!group) {
    return null;
  }

  return (
    <ChatOptionsProvider
      {...chatSettingsNav}
      initialChat={initialChat}
      onPressChatDetails={handlePressChatDetails}
      onPressChannelTemplate={handlePressChannelTemplate}
      onLeaveChannel={handleLeaveChannel}
    >
      <ProjectPanel
        onPressBack={onBack}
        ownsHeader={ownsHeader}
        topInset={topInset}
        bottomInset={bottomInset}
        group={group}
        mainChat={mainChat}
        sections={sections}
        available={unjoinedChannels ?? []}
        currentChannelId={selectedChannelId}
        canEditChannels={
          isAdmin && hostStatus.complete && hostStatus.status === 'yes'
        }
        searchChannel={
          currentChannel && isChatChannel(currentChannel)
            ? currentChannel
            : null
        }
        onPressSearch={handlePressSearch}
        onPressActivity={handlePressActivity}
        onPressInfo={handlePressInfo}
        onPressChannel={handlePressChannel}
        onPressJoin={handlePressJoin}
        onPressAdd={() => openManageChannels(true)}
        onPressEditChannels={() => openManageChannels(false)}
        onPressJoinRequests={handlePressJoinRequests}
      />
    </ChatOptionsProvider>
  );
}
