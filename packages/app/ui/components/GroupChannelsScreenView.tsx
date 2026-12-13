import { FlashList, ListRenderItem } from '@shopify/flash-list';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import {
  SectionListHeader,
  Text,
  pluralize,
  useIsWindowNarrow,
} from '@tloncorp/ui';
import { LoadingSpinner } from '@tloncorp/ui';
import { capitalize } from 'lodash';
import React, { useCallback, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  View,
  YStack,
  getTokenValue,
  getVariableValue,
  useTheme,
} from 'tamagui';

import { useShipConnectionStatus } from '../../features/top/useShipConnectionStatus';
import { useRenderCount } from '../../hooks/useRenderCount';
import { useRootNavigation } from '../../navigation/utils';
import { useCurrentUserId } from '../contexts/appDataContext';
import { useChatOptions } from '../contexts/chatOptions';
import { useGroupTitle, useIsAdmin } from '../utils/channelUtils';
import {
  getGroupMemberCount,
  groupChannelsBySection,
} from '../utils/groupUtils';
import { Badge } from './Badge';
import { GroupAvatar } from './GroupAvatar';
import { CreateChannelSheet } from './ManageChannels/CreateChannelSheet';
import { ScreenHeader } from './ScreenHeader';
import SystemNotices from './SystemNotices';
import WayfindingNotice from './Wayfinding/Notices';
import { ChannelListItem } from './listItems/ChannelListItem';
import { useScreenScrollProps } from './useScreenScrollProps';

const EMPTY_CHANNELS: db.Channel[] = [];

type SectionHeaderData = { type: 'sectionHeader'; title: string; id: string };
type ChannelListData = db.Channel | SectionHeaderData;

function isSectionHeader(item: ChannelListData): item is SectionHeaderData {
  return 'type' in item && item.type === 'sectionHeader';
}

type GroupChannelsScreenViewProps = {
  group: db.Group | null;
  unjoinedChannels?: db.Channel[];
  onChannelPressed: (channel: db.Channel) => void;
  onJoinChannel: (channel: db.Channel) => void;
  onBackPressed: () => void;
  onGoToGroupMembers: () => void;
  onPressManageChannels: (groupId: string, fromChatDetails?: boolean) => void;
};

export const GroupChannelsScreenView = React.memo(
  function GroupChannelsScreenViewComponent({
    group,
    unjoinedChannels = EMPTY_CHANNELS,
    onChannelPressed,
    onJoinChannel,
    onBackPressed,
    onGoToGroupMembers,
    onPressManageChannels,
  }: GroupChannelsScreenViewProps) {
    useRenderCount('GroupChannelsScreenView');
    const [showCreateChannel, setShowCreateChannel] = useState(false);
    const sortBy = db.channelSortPreference.useValue();
    const insets = useSafeAreaInsets();
    const userId = useCurrentUserId();
    const isGroupAdmin = useIsAdmin(group?.id ?? '', userId);
    const hostStatus = useShipConnectionStatus(group?.hostUserId || '', {
      enabled: !!group,
    });
    const canEdit = hostStatus.complete && hostStatus.status === 'yes';

    const chatOptions = useChatOptions();
    const { navigateToChatDetails } = useRootNavigation();

    const handleTitlePress = useCallback(() => {
      if (group) {
        navigateToChatDetails({ type: 'group', id: group.id });
      }
    }, [group, navigateToChatDetails]);

    const isPersonalGroup = useMemo(() => {
      return logic.isPersonalGroup(group, userId);
    }, [group, userId]);

    const handleOpenChannelOptions = useCallback(
      (channel: db.Channel) => {
        if (group) {
          chatOptions.open(channel.id, 'channel');
        }
      },
      [group, chatOptions]
    );

    const title = useGroupTitle(group);

    const subtitle = useMemo(() => {
      if (group?.description) {
        return group.description;
      }
      const memberCount = group ? getGroupMemberCount(group) : 0;
      const privacy = group?.privacy
        ? `${capitalize(group.privacy)} workspace`
        : 'Workspace';

      if (memberCount > 0) {
        return `${privacy} with ${memberCount} ${pluralize(memberCount, 'member')}`;
      }
      return privacy;
    }, [group]);

    const listSectionTitleColor = getVariableValue(useTheme().secondaryText);
    const isWindowNarrow = useIsWindowNarrow();
    const screenScrollProps = useScreenScrollProps({
      enabled: (group?.channels?.length ?? 0) > 0,
    });

    const channels = group?.channels;
    const navSections = group?.navSections;
    const unjoinedIds = useMemo(
      () => new Set(unjoinedChannels.map((channel) => channel.id)),
      [unjoinedChannels]
    );
    const listItems: ChannelListData[] = useMemo(() => {
      if (!channels?.length) {
        return [];
      }

      const result: ChannelListData[] = [];

      // Add regular channels - either by section or by recency
      if (sortBy === 'recency') {
        // Sort channels by recency: whichever is newer of the latest post
        // or the activity summary's recency — non-post activity (e.g. a
        // note in a notebook channel, which never has posts) also counts
        const channelsSortedByRecency = [...channels].sort((a, b) => {
          const aRecency = Math.max(
            a.lastPostAt ?? 0,
            a.unread?.updatedAt ?? 0
          );
          const bRecency = Math.max(
            b.lastPostAt ?? 0,
            b.unread?.updatedAt ?? 0
          );
          return bRecency - aRecency;
        });

        if (channelsSortedByRecency.length > 0) {
          result.push({
            type: 'sectionHeader',
            title: 'Recent Channels',
            id: 'recent-channels',
          });
          result.push(...channelsSortedByRecency);
        }
      } else {
        const { sections, ungrouped } = groupChannelsBySection(
          channels,
          navSections ?? []
        );
        for (const { section, entries } of sections) {
          if (!entries.length) continue;
          result.push({
            type: 'sectionHeader',
            title: section.title ?? '',
            id: `section-${section.id}`,
          });
          for (const { channel } of entries) result.push(channel);
        }

        if (ungrouped.length > 0) {
          result.push({
            type: 'sectionHeader',
            title: 'All Channels',
            id: 'all-channels',
          });
          result.push(...ungrouped);
        }
      }

      // Add unjoined channels section
      if (unjoinedChannels.length > 0) {
        result.push({
          type: 'sectionHeader',
          title: 'Available Channels',
          id: 'available-channels',
        });
        result.push(...unjoinedChannels);
      }

      return result;
    }, [channels, navSections, unjoinedChannels, sortBy]);

    const renderItem: ListRenderItem<ChannelListData> = useCallback(
      ({ item }) => {
        if (isSectionHeader(item)) {
          return (
            <SectionListHeader>
              <SectionListHeader.Text color={listSectionTitleColor}>
                {item.title}
              </SectionListHeader.Text>
            </SectionListHeader>
          );
        }

        // Check if it's an unjoined channel
        const isUnjoined = unjoinedIds.has(item.id);

        return (
          <ChannelListItem
            key={item.id}
            model={item}
            onPress={isUnjoined ? onJoinChannel : onChannelPressed}
            onLongPress={!isUnjoined ? handleOpenChannelOptions : undefined}
            useTypeIcon={true}
            dimmed={isUnjoined}
            disableOptions={isUnjoined}
            EndContent={
              isUnjoined ? (
                <View justifyContent="center">
                  <Badge text="Join" />
                </View>
              ) : undefined
            }
          />
        );
      },
      [
        unjoinedIds,
        onJoinChannel,
        onChannelPressed,
        handleOpenChannelOptions,
        listSectionTitleColor,
      ]
    );

    const keyExtractor = useCallback((item: ChannelListData) => item.id, []);

    const getItemType = useCallback((item: ChannelListData) => {
      return isSectionHeader(item) ? 'sectionHeader' : 'channel';
    }, []);

    return (
      <View flex={1}>
        <ScreenHeader
          title={title}
          titleIcon={group ? <GroupAvatar model={group} size="$2xl" /> : null}
          testID="GroupChannelsHeaderTrigger"
          subtitle={subtitle}
          showSubtitle={isWindowNarrow}
          borderBottom={isWindowNarrow}
          backAction={onBackPressed}
          onTitlePress={handleTitlePress}
          rightActions={[
            {
              id: 'edit-channels',
              icon: 'EditList',
              label: 'Edit channels',
              onPress: group
                ? () => onPressManageChannels(group.id, false)
                : undefined,
              disabled: !canEdit,
              visible: !!group && isGroupAdmin,
            },
          ]}
          placement="navigation"
        />
        {isPersonalGroup &&
          group &&
          (!group.channels || group.channels.length === 0) && (
            <WayfindingNotice.GroupChannels group={group} />
          )}
        {group && group.joinStatus === 'joining' ? (
          // Show loading spinner while group is syncing
          <YStack flex={1} justifyContent="center" alignItems="center">
            <LoadingSpinner />
          </YStack>
        ) : group && group.channels && group.channels.length > 0 ? (
          <YStack flex={1} minHeight={0}>
            <FlashList
              data={listItems}
              renderItem={renderItem}
              keyExtractor={keyExtractor}
              getItemType={getItemType}
              {...screenScrollProps}
              ListHeaderComponent={
                <YStack width="100%" minWidth="100%" alignSelf="stretch">
                  {isPersonalGroup ? (
                    <WayfindingNotice.GroupChannels group={group} />
                  ) : null}
                  <SystemNotices.ConnectedJoinRequestNotice
                    group={group}
                    onViewRequests={onGoToGroupMembers}
                    horizontalInset={false}
                  />
                </YStack>
              }
              ListHeaderComponentStyle={{
                width: '100%',
                minWidth: '100%',
                alignSelf: 'stretch',
              }}
              contentContainerStyle={{
                paddingTop: getTokenValue('$l'),
                paddingHorizontal: getTokenValue('$l'),
                paddingBottom: insets.bottom,
              }}
            />
          </YStack>
        ) : group && group.channels && group.channels.length === 0 ? (
          // Only show "no channels" message when we're certain the group has fully synced
          <YStack
            flex={1}
            justifyContent="center"
            alignItems="center"
            gap="$m"
            padding="$m"
          >
            <Text color="$primaryText" fontSize="$m" textAlign="center">
              No channels available in this workspace yet.
            </Text>
            <Text color="$primaryText" fontSize="$m" textAlign="center">
              {isGroupAdmin
                ? 'Create a channel to get started.'
                : 'The workspace host can create channels or grant you access to existing ones.'}
            </Text>
          </YStack>
        ) : (
          // Show loading spinner while waiting for group data
          <YStack flex={1} justifyContent="center" alignItems="center">
            <LoadingSpinner />
          </YStack>
        )}

        {showCreateChannel && group && (
          <CreateChannelSheet
            onOpenChange={(open) => setShowCreateChannel(open)}
            group={group}
          />
        )}
      </View>
    );
  }
);
