import { DndContext, closestCenter } from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useCallback, useEffect, useRef, useState } from 'react';
import { YStack } from 'tamagui';

import {
  SortableRow,
  sortAnnouncements,
  useSortSensors,
} from '../SortableRow.web';
import { useDuplicateMembershipRepair } from '../../../hooks/useDuplicateMembershipRepair';
import {
  SortableListItem,
  useChannelOrdering,
} from '../../../hooks/useSortableChannelNav';
import {
  ChannelItem,
  ManageChannelsProvider,
  ManageChannelsScreenViewProps,
  SectionHeader,
  defaultSectionTitle,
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
  createChannel,
}: ManageChannelsScreenViewProps) {
  const onDuplicatesDetected = useDuplicateMembershipRepair(group?.id);

  const { sortableNavItems, handleActiveItemDropped } = useChannelOrdering({
    groupNavSectionsWithChannels,
    updateGroupNavigation,
    onDuplicatesDetected,
  });

  const [localItems, setLocalItems] =
    useState<SortableListItem[]>(sortableNavItems);

  const isUpdatingRef = useRef(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isUpdatingRef.current) {
      return;
    }
    setLocalItems(sortableNavItems);
  }, [sortableNavItems]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const sensors = useSortSensors();

  return (
    <ManageChannelsProvider
      onGoBack={onGoBack}
      group={group}
      createNavSection={createNavSection}
      groupNavSectionsWithChannels={groupNavSectionsWithChannels}
      updateNavSection={updateNavSection}
      deleteNavSection={deleteNavSection}
      updateGroupNavigation={updateGroupNavigation}
      createChannel={createChannel}
    >
      <ManageChannelsContent
        goToChannel={goToChannel}
        goToChannelDetails={goToChannelDetails}
        localItems={localItems}
        setLocalItems={setLocalItems}
        isUpdatingRef={isUpdatingRef}
        timeoutRef={timeoutRef}
        sensors={sensors}
        handleActiveItemDropped={handleActiveItemDropped}
      />
    </ManageChannelsProvider>
  );
}

function ManageChannelsContent({
  goToChannel,
  goToChannelDetails,
  localItems,
  setLocalItems,
  isUpdatingRef,
  timeoutRef,
  sensors,
  handleActiveItemDropped,
}: {
  goToChannel: (channelId: string) => void;
  goToChannelDetails: (channelId: string) => void;
  localItems: SortableListItem[];
  setLocalItems: (items: SortableListItem[]) => void;
  isUpdatingRef: React.MutableRefObject<boolean>;
  timeoutRef: React.MutableRefObject<NodeJS.Timeout | null>;
  sensors: ReturnType<typeof useSortSensors>;
  handleActiveItemDropped: ReturnType<
    typeof useChannelOrdering
  >['handleActiveItemDropped'];
}) {
  const { setSectionMenuSection, isEditMode } = useManageChannelsContext();

  const moveItem = useCallback(
    async (activeIndex: number, overIndex: number) => {
      if (activeIndex === overIndex || activeIndex < 0 || overIndex < 0) return;

      const reordered = arrayMove(localItems, activeIndex, overIndex);
      // As on native, channels above the first heading belong to that
      // section. The persistence layer only reads channels after a heading.
      const firstHeading = reordered.findIndex(
        (item) => item.type === 'section-header'
      );
      if (firstHeading > 0) {
        reordered.unshift(...reordered.splice(firstHeading, 1));
      }

      // Recalculate sectionIndex and channelIndex values based on new positions
      let sectionCounter = 0;
      let channelCounter = 0;
      const reorderedWithUpdatedIndices = reordered.map((item) => {
        if (item.type === 'section-header') {
          const updatedItem = {
            ...item,
            sectionIndex: sectionCounter,
          };
          sectionCounter++;
          channelCounter = 0;
          return updatedItem;
        } else if (item.type === 'channel') {
          const updatedItem = {
            ...item,
            channelIndex: channelCounter,
            sectionIndex: sectionCounter - 1, // belongs to previous section
          };
          channelCounter++;
          return updatedItem;
        }
        return item;
      });

      setLocalItems(reorderedWithUpdatedIndices);

      const indexToKey = reordered.map((item) => item.id);

      isUpdatingRef.current = true;

      try {
        await handleActiveItemDropped({
          fromIndex: activeIndex,
          toIndex: overIndex,
          indexToKey,
        });
      } finally {
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }
        timeoutRef.current = setTimeout(() => {
          isUpdatingRef.current = false;
          timeoutRef.current = null;
        }, 500);
      }
    },
    [
      localItems,
      handleActiveItemDropped,
      setLocalItems,
      isUpdatingRef,
      timeoutRef,
    ]
  );

  const draggableIds = localItems.map((item) => item.id);

  return (
    <DndContext
      accessibility={{ announcements: sortAnnouncements }}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over)
          void moveItem(
            draggableIds.indexOf(String(active.id)),
            draggableIds.indexOf(String(over.id))
          );
      }}
    >
      <SortableContext
        items={draggableIds}
        strategy={verticalListSortingStrategy}
      >
        <YStack width="100%" flex={1} overflow="hidden" gap="$xs">
          {localItems.map((item, index) => {
            const section = item.type === 'section-header';
            const label = section
              ? item.isDefault
                ? defaultSectionTitle
                : `${item.sectionTitle} section`
              : item.channel.title;
            const handleTestID = section
              ? `SectionDragHandle-${item.sectionTitle}-${item.sectionIndex}`
              : `ChannelDragHandle-${item.channel.title}-${item.channelIndex}`;
            // Moving the first heading below its own channels does nothing
            // until it crosses the next heading.
            const down =
              index === 0
                ? localItems.findIndex(
                    (row, i) => i > 0 && row.type === 'section-header'
                  )
                : index + 1;
            return (
              <SortableRow
                key={item.id}
                id={item.id}
                label={label}
                handleTestID={handleTestID}
                onMoveUp={
                  index > (section ? 0 : 1)
                    ? () => void moveItem(index, index - 1)
                    : undefined
                }
                onMoveDown={
                  down > 0 && down < localItems.length
                    ? () => void moveItem(index, down)
                    : undefined
                }
              >
                {(controls) =>
                  section ? (
                    <SectionHeader
                      index={item.sectionIndex}
                      section={item.section}
                      isDefault={item.isDefault}
                      isEditMode={isEditMode}
                      dragHandle={controls}
                      onOpenMenu={() =>
                        setSectionMenuSection({
                          section: item.section,
                          isEmpty: item.isEmpty,
                        })
                      }
                    />
                  ) : (
                    <ChannelItem
                      channel={item.channel}
                      index={item.channelIndex}
                      onPress={() => goToChannel(item.channel.id)}
                      onEdit={() => goToChannelDetails(item.channel.id)}
                      isEditMode={isEditMode}
                      dragHandle={controls}
                    />
                  )
                }
              </SortableRow>
            );
          })}
        </YStack>
      </SortableContext>
    </DndContext>
  );
}
