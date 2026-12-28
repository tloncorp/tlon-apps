import { FlashList, ListRenderItem } from '@shopify/flash-list';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { Text, pluralize, useIsWindowNarrow } from '@tloncorp/ui';
import { LoadingSpinner } from '@tloncorp/ui';
import { capitalize } from 'lodash';
import React, { useCallback, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, YStack } from 'tamagui';

import { useShipConnectionStatus } from '../../features/top/useShipConnectionStatus';
import { useRenderCount } from '../../hooks/useRenderCount';
import { useRootNavigation } from '../../navigation/utils';
import { useCurrentUserId } from '../contexts/appDataContext';
import { useChatOptions } from '../contexts/chatOptions';
import { useGroupTitle, useIsAdmin } from '../utils/channelUtils';
import { getGroupMemberCount } from '../utils/groupUtils';
import { GroupAvatar } from './GroupAvatar';
import { PANEL_ROW_EDGE, PanelRow, PanelSection } from './PanelRow';
import { ScreenHeader } from './ScreenHeader';
import SystemNotices from './SystemNotices';
import WayfindingNotice from './Wayfinding/Notices';
import {
  AvailableChannelRow,
  ChannelPanelRow,
} from './listItems/ChannelPanelRow';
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
  /** Leaves the workspace; no back button is shown without it. */
  onBackPressed?: () => void;
  onGoToGroupMembers: () => void;
  onPressManageChannels: (groupId: string, fromChatDetails?: boolean) => void;
  /** Opens the workspace's Activity screen; no row is shown without it. */
  onPressActivity?: () => void;
  /** Searches the workspace; no row is shown without it. */
  onPressSearch?: () => void;
  onPressCreateChannel?: (groupId: string) => void;
  /** The screen showing within the workspace, to mark the row that opens it. */
  focusedScreen?: string;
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
    onPressActivity,
    onPressSearch,
    onPressCreateChannel,
    focusedScreen,
  }: GroupChannelsScreenViewProps) {
    useRenderCount('GroupChannelsScreenView');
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

    const isWindowNarrow = useIsWindowNarrow();
    const hasChannels =
      (group?.channels?.length ?? 0) > 0 || unjoinedChannels.length > 0;
    const screenScrollProps = useScreenScrollProps({
      enabled: hasChannels,
    });

    const unjoinedIds = useMemo(
      () => new Set(unjoinedChannels.map((channel) => channel.id)),
      [unjoinedChannels]
    );
    const { mainChat, sections } = useMemo(
      () => logic.getProjectNavSections(group, sortBy),
      [group, sortBy]
    );

    const listItems: ChannelListData[] = useMemo(() => {
      if (!group?.channels) {
        return [];
      }

      const result: ChannelListData[] = [];

      // Keep the workspace's main chat directly below Activity, ahead of any
      // section headers.
      if (mainChat) {
        result.push(mainChat);
      }

      for (const section of sections) {
        result.push({
          type: 'sectionHeader',
          title: section.title,
          id: `section-${section.id}`,
        });
        result.push(...section.channels);
      }

      // Add unjoined channels section
      if (unjoinedChannels.length > 0) {
        result.push({
          type: 'sectionHeader',
          title: 'Available',
          id: 'available-channels',
        });
        result.push(...unjoinedChannels);
      }

      return result;
    }, [group?.channels, mainChat, sections, unjoinedChannels]);

    const mainChatId = mainChat?.id;
    const renderItem: ListRenderItem<ChannelListData> = useCallback(
      ({ item }) => {
        if (isSectionHeader(item)) {
          return <PanelSection title={item.title} />;
        }
        return (
          <View paddingHorizontal={PANEL_ROW_EDGE}>
            {unjoinedIds.has(item.id) ? (
              <AvailableChannelRow channel={item} onPress={onJoinChannel} />
            ) : (
              <ChannelPanelRow
                channel={item}
                isMainChat={item.id === mainChatId}
                onPress={onChannelPressed}
                onLongPress={handleOpenChannelOptions}
              />
            )}
          </View>
        );
      },
      [
        unjoinedIds,
        mainChatId,
        onJoinChannel,
        onChannelPressed,
        handleOpenChannelOptions,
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
        {isPersonalGroup && group && !hasChannels && (
          <WayfindingNotice.GroupChannels group={group} />
        )}
        {group && group.joinStatus === 'joining' ? (
          // Show loading spinner while group is syncing
          <YStack flex={1} justifyContent="center" alignItems="center">
            <LoadingSpinner />
          </YStack>
        ) : group?.channels && hasChannels ? (
          <YStack flex={1} minHeight={0}>
            <FlashList
              data={listItems}
              renderItem={renderItem}
              keyExtractor={keyExtractor}
              getItemType={getItemType}
              {...screenScrollProps}
              ListHeaderComponent={
                <YStack
                  width="100%"
                  minWidth="100%"
                  alignSelf="stretch"
                  gap="$m"
                >
                  {isPersonalGroup ? (
                    <WayfindingNotice.GroupChannels group={group} />
                  ) : null}
                  <SystemNotices.ConnectedJoinRequestNotice
                    group={group}
                    onViewRequests={onGoToGroupMembers}
                    // The desktop panel is too narrow for the one-line banner.
                    presentation={isWindowNarrow ? undefined : 'expanded'}
                  />
                  <View paddingHorizontal={PANEL_ROW_EDGE}>
                    {onPressSearch ? (
                      <PanelRow
                        icon="Search"
                        title="Search"
                        selected={focusedScreen === 'UniversalSearch'}
                        onPress={onPressSearch}
                        testID="GroupChannelsSearch"
                      />
                    ) : null}
                    {onPressActivity ? (
                      <PanelRow
                        icon="Notifications"
                        title="Activity"
                        selected={focusedScreen === 'WorkspaceActivity'}
                        onPress={onPressActivity}
                        testID="GroupChannelsActivity"
                      />
                    ) : null}
                  </View>
                </YStack>
              }
              ListHeaderComponentStyle={{
                width: '100%',
                minWidth: '100%',
                alignSelf: 'stretch',
              }}
              contentContainerStyle={{ paddingVertical: 8 }}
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

        {group && isGroupAdmin && canEdit && onPressCreateChannel ? (
          <View
            paddingHorizontal={PANEL_ROW_EDGE}
            paddingTop={8}
            paddingBottom={insets.bottom + 8}
          >
            <PanelRow
              icon="Add"
              title="New channel"
              onPress={() => onPressCreateChannel(group.id)}
              testID="GroupChannelsNewChannel"
            />
          </View>
        ) : null}
      </View>
    );
  }
);
