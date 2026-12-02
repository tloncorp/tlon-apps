import type { NativeStackScreenProps } from '@react-navigation/native-stack';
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
import { useShownTabBarPins } from '../../hooks/useTabBarPins';
import { getProjectChannelStack } from '../../navigation/routeHelpers';
import { PINNED_TABS } from '../../navigation/topLevelTabs';
import type { RootStackParamList } from '../../navigation/types';
import { useRootNavigation, useTypedReset } from '../../navigation/utils';
import { ChatOptionsProvider, useIsAdmin } from '../../ui';
import { useContextLensController } from '../../ui/components/Channel/ContextLens';
import {
  ProjectPanel,
  ProjectPanelFrame,
} from '../../ui/components/ProjectPanel';
import { WorkspaceInstructionsSheet } from '../../ui/components/WorkspaceInstructionsSheet';
import { useShipConnectionStatus } from './useShipConnectionStatus';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectPanel'>;

/** A project's channels, over the channel the panel was opened from. */
export function ProjectPanelScreen({ route, navigation }: Props) {
  const { groupId, channelId, fromTab } = route.params;
  const { navigateToGroup } = useRootNavigation();

  const handleClosed = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      // Opened from its own URL, with nothing underneath.
      navigateToGroup(groupId);
    }
  }, [groupId, navigateToGroup, navigation]);

  return (
    <ProjectPanelFrame onClosed={handleClosed}>
      {(close) => (
        <ProjectPanelContent
          groupId={groupId}
          channelId={channelId}
          fromTab={!!fromTab}
          navigation={navigation}
          close={close}
        />
      )}
    </ProjectPanelFrame>
  );
}

function ProjectPanelContent({
  groupId,
  channelId,
  fromTab,
  navigation,
  close,
}: {
  groupId: string;
  channelId: string;
  fromTab: boolean;
  navigation: Props['navigation'];
  close: (then?: () => void) => void;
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
  const reset = useTypedReset();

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

  const mainChatId = mainChat?.id;
  const pins = useShownTabBarPins();
  const handlePressChannel = useCallback(
    (channel: db.Channel) => {
      if (channel.id === channelId) {
        close();
        return;
      }
      close(() => {
        const { routes } = navigation.getState();
        // A pinned tab can show the main chat under everything opened from
        // it, even when the panel was opened from a channel above the tab.
        const tabPin = focusedTabPin(routes, pins);
        reset(
          getProjectChannelStack(routes, {
            groupId,
            mainChatId,
            channelId: channel.id,
            mainChatInTab:
              fromTab ||
              (!!tabPin && (tabPin === groupId || tabPin === mainChatId)),
          })
        );
      });
    },
    [channelId, close, fromTab, groupId, mainChatId, navigation, pins, reset]
  );

  // These take the panel's place, so going back from them returns to the
  // channel rather than to an open panel.
  const handlePressChatDetails = useCallback(
    (chat: { type: 'group' | 'channel'; id: string }) => {
      close(() =>
        navigation.replace('ChatDetails', {
          chatType: chat.type,
          chatId: chat.id,
          groupId,
        })
      );
    },
    [close, groupId, navigation]
  );
  const handlePressInfo = useCallback(
    () => handlePressChatDetails({ type: 'group', id: groupId }),
    [groupId, handlePressChatDetails]
  );
  const handlePressChannelTemplate = useCallback(
    (templateChannelId: string) => {
      close(() =>
        navigation.replace('ChannelTemplate', { channelId: templateChannelId })
      );
    },
    [close, navigation]
  );
  const openManageChannels = useCallback(
    (createChannel: boolean) => {
      close(() =>
        navigation.replace('GroupSettings', {
          state: {
            routes: [
              {
                name: 'ManageChannels',
                params: { groupId, createChannel },
              },
            ],
            index: 0,
          },
        })
      );
    },
    [close, groupId, navigation]
  );
  const handlePressJoinRequests = useCallback(() => {
    close(() =>
      navigation.replace('GroupSettings', {
        state: {
          routes: [{ name: 'GroupMembers', params: { groupId } }],
          index: 0,
        },
      })
    );
  }, [close, groupId, navigation]);
  const handlePressContextLens = useCallback(() => {
    close(() => navigation.replace('ContextLensRuns', { channelId }));
  }, [channelId, close, navigation]);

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
        onPressClose={() => close()}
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

type RouteLike = {
  name: string;
  state?: { index?: number; routes?: ReadonlyArray<{ name: string }> };
};

/** What the focused pinned tab under the stack shows, if one is focused. */
function focusedTabPin(
  routes: ReadonlyArray<RouteLike>,
  pins: readonly string[]
): string | undefined {
  const tabs = routes.find((route) => route.name === 'MainTabs')?.state;
  const focused = tabs?.routes?.[tabs.index ?? 0]?.name;
  const slot = (PINNED_TABS as readonly string[]).indexOf(focused ?? '');
  return slot >= 0 ? pins[slot] : undefined;
}
