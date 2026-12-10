import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { isChatChannel } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useCallback, useMemo, useState } from 'react';

import { useChatSettingsNavigation } from '../../hooks/useChatSettingsNavigation';
import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { useGroupContext } from '../../hooks/useGroupContext';
import {
  useProjectBotId,
  useProjectMainChat,
} from '../../hooks/useProjectWorkspace';
import type { RootStackParamList } from '../../navigation/types';
import { useRootNavigation } from '../../navigation/utils';
import { ChatOptionsProvider, useIsAdmin } from '../../ui';
import { useContextLensController } from '../../ui/components/Channel/ContextLens';
import { ProjectPanel } from '../../ui/components/ProjectPanel';
import { WorkspaceInstructionsSheet } from '../../ui/components/WorkspaceInstructionsSheet';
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
  // As in workspace info: bots honor instructions only in groups their owner
  // hosts, so only the host gets the editor.
  const supportsInstructions =
    store.useDeskSupportsStewardBots() === true &&
    group?.hostUserId === currentUserId;
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const botId = useProjectBotId(group);

  const { data: currentChannel } = store.useChannel({ id: channelId });
  const { contextLensAvailable } = useContextLensController({
    channel: currentChannel ?? undefined,
  });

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
      navigation.push('Channel', { channelId: channel.id, groupId });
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
  const handlePressContextLens = useCallback(() => {
    navigation.navigate('ContextLensRuns', { channelId });
  }, [channelId, navigation]);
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
        botId={botId}
        canEditInstructions={supportsInstructions}
        showContextLens={contextLensAvailable}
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
        onPressInstructions={() => setInstructionsOpen(true)}
        onPressContextLens={handlePressContextLens}
      />
      {instructionsOpen ? (
        <WorkspaceInstructionsSheet
          group={group}
          onClose={() => setInstructionsOpen(false)}
        />
      ) : null}
    </ChatOptionsProvider>
  );
}
