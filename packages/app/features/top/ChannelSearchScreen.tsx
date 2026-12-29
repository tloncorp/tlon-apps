import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useChannel, useGroup } from '@tloncorp/shared';

import { useProjectMainChat } from '../../hooks/useProjectWorkspace';
import type { RootStackParamList } from '../../navigation/types';
import { ScreenHeader, YStack, hasGroupChannelAccess } from '../../ui';
import { ReadOnlyNotice } from '../../ui/components/Channel/ReadOnlyNotice';
import { useChatTitle } from '../../ui/utils/channelUtils';
import { UniversalSearchView } from './UniversalSearchScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'ChannelSearch'>;

export default function ChannelSearchScreen({ route, navigation }: Props) {
  const { channelId } = route.params;
  const { data: channel, isLoading: loadingChannel } = useChannel({
    id: channelId,
  });
  const groupId = channel?.groupId || route.params.groupId;
  const { data: group, isLoading: loadingGroup } = useGroup({ id: groupId });
  const canSearch =
    channel &&
    (groupId
      ? channel.currentUserIsMember && hasGroupChannelAccess(group, channel)
      : channel.type === 'dm' || channel.type === 'groupDm');
  // A workspace's main chat goes by the workspace's name, as in its header.
  const isMainChat = useProjectMainChat(group)?.id === channelId;
  const title = useChatTitle(isMainChat ? null : channel, group);

  if (!canSearch) {
    return (
      <YStack flex={1} backgroundColor="$background">
        <ScreenHeader
          title="Search"
          backAction={navigation.goBack}
          borderBottom
        />
        {!loadingChannel && !loadingGroup && (
          <ReadOnlyNotice type="no-longer-read" />
        )}
      </YStack>
    );
  }

  return (
    <UniversalSearchView
      key={channelId}
      params={{ channelId, groupId: groupId || undefined }}
      conversation={{
        title: title || channelId,
        kind: groupId ? 'messages' : 'dms',
      }}
    />
  );
}
