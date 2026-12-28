import {
  type Announcements,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Icon, Pressable } from '@tloncorp/ui';
import type { ReactNode } from 'react';
import { XStack } from 'tamagui';

// The library's default announcements include opaque chat and channel IDs.
export const sortAnnouncements: Announcements = {
  onDragStart: ({ active }) => `Picked up ${active.data.current?.label}.`,
  onDragOver: ({ active, over }) =>
    over && active.id !== over.id
      ? `Moving ${active.data.current?.label} over ${over.data.current?.label}.`
      : undefined,
  onDragEnd: ({ active, over }) =>
    over
      ? `Dropped ${active.data.current?.label}.`
      : `Cancelled moving ${active.data.current?.label}.`,
  onDragCancel: ({ active }) =>
    `Cancelled moving ${active.data.current?.label}.`,
};

export function useSortSensors() {
  return useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
}

export function SortableRow({
  id,
  label,
  testID,
  handleTestID,
  onMoveUp,
  onMoveDown,
  children,
}: {
  id: string;
  label: string;
  testID?: string;
  handleTestID: string;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  children: (controls: ReactNode) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, data: { label } });
  return (
    <div
      ref={setNodeRef}
      data-testid={testID}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.3 : 1,
        width: '100%',
      }}
    >
      {children(
        <XStack alignItems="center" gap="$xs">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Move ${label} up`}
            disabled={!onMoveUp}
            onPress={onMoveUp}
          >
            <Icon
              color={onMoveUp ? '$secondaryText' : '$border'}
              type="ChevronUp"
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Move ${label} down`}
            disabled={!onMoveDown}
            onPress={onMoveDown}
          >
            <Icon
              color={onMoveDown ? '$secondaryText' : '$border'}
              type="ChevronDown"
            />
          </Pressable>
          <div
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${label}`}
            data-testid={handleTestID}
            style={{ cursor: 'grab', touchAction: 'none' }}
          >
            <Icon color="$secondaryText" type="Sorter" />
          </div>
        </XStack>
      )}
    </div>
  );
}
