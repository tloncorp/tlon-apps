import { createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { Button, useIsWindowNarrow } from '@tloncorp/ui';
import { Icon } from '@tloncorp/ui';
import { useCallback } from 'react';
import Sortable, { SortableGridRenderItem } from 'react-native-sortables';

import { useDuplicateMembershipRepair } from '../../../hooks/useDuplicateMembershipRepair';
import {
  SortableListItem,
  useChannelOrdering,
} from '../../../hooks/useSortableChannelNav';
import { useManageChannelsScrollRef } from './ManageChannelsScrollContainer';
import {
  ChannelItem,
  ManageChannelsProvider,
  ManageChannelsScreenViewProps,
  SectionHeader,
  useManageChannelsContext,
} from './ManageChannelsShared';

export function ManageChannelsScreenView({
  group,
  groupNavSectionsWithChannels,
  onGoBack,
  goToChannel,
  goToChannelDetails,
  createNavSection,
  deleteNavSection,
  updateNavSection,
  updateGroupNavigation,
  createdRoleId,
  createChannel,
}: ManageChannelsScreenViewProps) {
  return (
    <ManageChannelsProvider
      onGoBack={onGoBack}
      group={group}
      createNavSection={createNavSection}
      groupNavSectionsWithChannels={groupNavSectionsWithChannels}
      updateNavSection={updateNavSection}
      deleteNavSection={deleteNavSection}
      updateGroupNavigation={updateGroupNavigation}
      createdRoleId={createdRoleId}
      createChannel={createChannel}
    >
      <ManageChannelsContent
        groupId={group?.id}
        groupNavSectionsWithChannels={groupNavSectionsWithChannels}
        goToChannel={goToChannel}
        goToChannelDetails={goToChannelDetails}
        updateGroupNavigation={updateGroupNavigation}
      />
    </ManageChannelsProvider>
  );
}

function ManageChannelsContent({
  groupId,
  groupNavSectionsWithChannels,
  goToChannel,
  goToChannelDetails,
  updateGroupNavigation,
}: {
  groupId: string | undefined;
  groupNavSectionsWithChannels: ManageChannelsScreenViewProps['groupNavSectionsWithChannels'];
  goToChannel: (channelId: string) => void;
  goToChannelDetails: (channelId: string) => void;
  updateGroupNavigation: ManageChannelsScreenViewProps['updateGroupNavigation'];
}) {
  const { setEditSection, handleDeleteSection, isEditMode } =
    useManageChannelsContext();
  const scrollableRef = useManageChannelsScrollRef();
  const onDuplicatesDetected = useDuplicateMembershipRepair(groupId);

  const { sortableNavItems, handleActiveItemDropped } = useChannelOrdering({
    groupNavSectionsWithChannels,
    updateGroupNavigation,
    onDuplicatesDetected,
  });

  const renderItem: SortableGridRenderItem<SortableListItem> = useCallback(
    ({ item }) => {
      if (item.type === 'section-header') {
        return (
          <SectionHeader
            index={item.sectionIndex}
            section={item.section}
            isDefault={item.isDefault}
            isEditMode={isEditMode}
            dragHandle={
              <Sortable.Handle>
                <Icon color="$tertiaryText" type="Sorter" size="$m" />
              </Sortable.Handle>
            }
            // On Android the section's overflow button opens a native menu.
            // iOS's section menu also moves sections; here that's done by
            // dragging in edit mode.
            menuItems={[
              {
                key: 'rename',
                title: 'Rename',
                onPress: () => setEditSection(item.section),
              },
              {
                key: 'delete',
                title: 'Delete section',
                destructive: true,
                onPress: () => handleDeleteSection(item.section.id),
              },
            ]}
          />
        );
      }

      if (item.type === 'channel') {
        return (
          <ChannelItem
            channel={item.channel}
            index={item.channelIndex}
            onPress={() => goToChannel(item.channel.id)}
            onEdit={() => goToChannelDetails(item.channel.id)}
            isEditMode={isEditMode}
            dragHandle={
              <Sortable.Handle>
                <Icon color="$tertiaryText" type="Sorter" size="$m" />
              </Sortable.Handle>
            }
          />
        );
      }

      return null;
    },
    [
      setEditSection,
      handleDeleteSection,
      goToChannel,
      goToChannelDetails,
      isEditMode,
    ]
  );

  return (
    <Sortable.Grid
      columns={1}
      data={sortableNavItems}
      renderItem={renderItem}
      activeItemScale={1.05}
      enableActiveItemSnap={false}
      customHandle
      sortEnabled={isEditMode}
      dragActivationDelay={0}
      onActiveItemDropped={handleActiveItemDropped}
      scrollableRef={scrollableRef}
    />
  );
}
