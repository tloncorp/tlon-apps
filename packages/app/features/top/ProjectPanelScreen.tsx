import { StackActions } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { isChatChannel } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useCallback, useMemo } from 'react';

import { useChatSettingsNavigation } from '../../hooks/useChatSettingsNavigation';
import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { useGroupContext } from '../../hooks/useGroupContext';
import { useProjectMainChat } from '../../hooks/useProjectWorkspace';
import type { RootStackParamList } from '../../navigation/types';
import { useRootNavigation } from '../../navigation/utils';
import { ChatOptionsProvider, useIsAdmin } from '../../ui';
import { ProjectPanel } from '../../ui/components/ProjectPanel';
import { useShipConnectionStatus } from './useShipConnectionStatus';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectPanel'>;

/**
 * A project's channels, as a page over the channel it was opened from. What it
 * opens is pushed over it, so Back returns here and then to the channel.
 */
export function ProjectPanelScreen({ route, navigation }: Props) {
  const { groupId, channelId } = route.params;
  const { navigateToGroup } = useRootNavigation();

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      // Opened from its own URL, with nothing underneath.
      navigateToGroup(groupId);
    }
  }, [groupId, navigateToGroup, navigation]);

  return (
    <ProjectPanelContent
      groupId={groupId}
      channelId={channelId}
      navigation={navigation}
      onBack={handleBack}
    />
  );
}

function ProjectPanelContent({
  groupId,
  channelId,
  navigation,
  onBack,
}: {
  groupId: string;
  channelId: string;
  navigation: Props['navigation'];
  onBack: () => void;
}) {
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
  const pinnedChannelIds = useMemo(
    () =>
      new Set(logic.getProjectPinnedChannels(group).map((pinned) => pinned.id)),
    [group]
  );

  const handlePressChannel = useCallback(
    (channel: db.Channel) => {
      if (channel.id === channelId) {
        onBack();
        return;
      }
      // Like a sidebar: the chat under the page becomes the one picked, and
      // the page closes onto it.
      const state = navigation.getState();
      const below = state.routes[state.index - 1];
      const params = { channelId: channel.id, groupId };
      if (below?.name === 'Channel') {
        navigation.dispatch({
          ...StackActions.replace('Channel', params),
          source: below.key,
          target: state.key,
        });
        navigation.goBack();
        return;
      }
      // A pinned tab's main chat stays the tab; the channel goes over it.
      navigation.goBack();
      navigation.dispatch(StackActions.push('Channel', params));
    },
    [channelId, groupId, navigation, onBack]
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
        group={group}
        mainChat={mainChat}
        sections={sections}
        available={unjoinedChannels ?? []}
        currentChannelId={channelId}
        pinnedChannelIds={pinnedChannelIds}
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
