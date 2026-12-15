import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useMemo } from 'react';

import { useHandleGoBack } from '../../hooks/useChatSettingsNavigation';
import { useGroupContext } from '../../hooks/useGroupContext';
import { GroupSettingsStackParamList } from '../../navigation/types';
import { useRootNavigation } from '../../navigation/utils';
import { ManageChannelsScreenView } from '../../ui';
import { groupChannelsBySection } from '../../ui/utils/groupUtils';

type Props = NativeStackScreenProps<
  GroupSettingsStackParamList,
  'ManageChannels'
>;

export function ManageChannelsScreen(props: Props) {
  const { groupId, fromChatDetails, createdRoleId, createChannel } =
    props.route.params;
  const { navigation } = props;

  const {
    group,
    groupChannels,
    groupNavSections,
    createNavSection,
    deleteNavSection,
    updateNavSection,
    updateGroupNavigation,
  } = useGroupContext({ groupId });

  const groupNavSectionsWithChannels = useMemo(
    () =>
      groupChannelsBySection(groupChannels, groupNavSections).sections.map(
        ({ section, entries }) => ({
          ...section,
          channels: entries.map(({ channel, index }) => ({
            ...channel,
            index,
          })),
        })
      ),
    [groupChannels, groupNavSections]
  );

  const handleGoBack = useHandleGoBack(navigation, {
    groupId,
    fromChatDetails,
  });

  const { navigateToChannel } = useRootNavigation();
  const goToChannel = useCallback(
    (channelId: string) => {
      const channel = group?.channels?.find(({ id }) => id === channelId);
      if (channel) {
        navigateToChannel(channel);
      }
    },
    [group, navigateToChannel]
  );

  const goToChannelDetails = useCallback(
    (channelId: string) => {
      // Use push() instead of navigate() to ensure ChannelInfo is pushed onto the
      // stack. This guarantees goBack() from ChannelInfo returns to ManageChannels.
      // Using navigate() could potentially replace screens if React Navigation
      // determines they're in the same "group" in certain navigation states.
      navigation.push('ChannelInfo', {
        chatType: 'channel',
        chatId: channelId,
        groupId,
      });
    },
    [navigation, groupId]
  );

  return (
    <ManageChannelsScreenView
      group={group}
      onGoBack={handleGoBack}
      goToChannel={goToChannel}
      goToChannelDetails={goToChannelDetails}
      groupNavSectionsWithChannels={groupNavSectionsWithChannels}
      createNavSection={createNavSection}
      deleteNavSection={deleteNavSection}
      updateNavSection={updateNavSection}
      updateGroupNavigation={updateGroupNavigation}
      createdRoleId={createdRoleId}
      createChannel={createChannel}
    />
  );
}
