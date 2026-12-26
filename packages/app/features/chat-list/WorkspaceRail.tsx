import { FlashList, FlashListRef } from '@shopify/flash-list';
import * as db from '@tloncorp/shared/db';
import { HEADER_HEIGHT, Pressable, Text } from '@tloncorp/ui';
import { type ReactNode, memo, useCallback, useMemo, useRef } from 'react';
import { Tooltip, View } from 'tamagui';

import type { SectionedChatData } from '../../hooks/useFilteredChats';
import { useNavigation } from '../../ui';
import { useContact } from '../../ui/contexts/appDataContext';
import { ChatOptionsSheet } from '../../ui/components/ChatOptionsSheet';
import { GroupAvatar } from '../../ui/components/GroupAvatar';
import { useRowOptionsMenu } from '../../ui/components/listItems/useRowOptionsMenu';
import { useGroupTitle } from '../../ui/utils';
import {
  type RailItem,
  type WorkspaceChat,
  buildRailItems,
} from './ChatList.helpers';

const keyExtractor = (item: RailItem) => `${item.type}-${item.id}`;
const getItemType = (item: RailItem) => item.type;

/** The workspace list as a column of icons, beside an open workspace. */
export function WorkspaceRail({
  sections,
  onPressItem,
}: {
  sections: SectionedChatData;
  onPressItem: (chat: db.Chat) => void;
}) {
  const items = useMemo(() => buildRailItems(sections), [sections]);
  const { focusedGroupId } = useNavigation();
  const listRef = useRef<FlashListRef<RailItem>>(null);

  const showFocused = useCallback(() => {
    const index = items.findIndex((item) => item.id === focusedGroupId);
    if (index > 0) {
      void listRef.current?.scrollToIndex({
        index,
        viewPosition: 0.5,
        animated: false,
      });
    }
  }, [focusedGroupId, items]);

  const renderItem = useCallback(
    ({ item }: { item: RailItem }) =>
      item.type === 'line' ? (
        <View
          height={1}
          marginVertical="$m"
          marginHorizontal="$m"
          backgroundColor="$border"
          testID="WorkspaceRailLine"
        />
      ) : (
        <RailIcon
          chat={item}
          isFocused={item.id === focusedGroupId}
          onPress={onPressItem}
        />
      ),
    [focusedGroupId, onPressItem]
  );

  return (
    <>
      {/* The sidebar's button sits here. */}
      <View height={HEADER_HEIGHT} />
      <View flex={1}>
        <FlashList
          ref={listRef}
          data={items}
          keyExtractor={keyExtractor}
          getItemType={getItemType}
          renderItem={renderItem}
          onLoad={showFocused}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 6, paddingBottom: 6 }}
          maintainVisibleContentPosition={{ disabled: true }}
          testID="WorkspaceRail"
        />
      </View>
    </>
  );
}

function RailTooltip({
  label,
  disabled,
  children,
}: {
  label: string;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip
      placement="right"
      delay={{ open: 150, close: 0 }}
      offset={8}
      open={disabled ? false : undefined}
    >
      <Tooltip.Trigger>{children}</Tooltip.Trigger>
      <Tooltip.Content
        paddingVertical="$s"
        paddingHorizontal="$m"
        maxWidth={260}
        backgroundColor="$background"
        borderWidth={1}
        borderColor="$border"
        borderRadius="$s"
        testID="WorkspaceRailTooltip"
      >
        <Text size="$label/m" numberOfLines={1}>
          {label}
        </Text>
      </Tooltip.Content>
    </Tooltip>
  );
}

const RailIcon = memo(function RailIcon({
  chat,
  isFocused,
  onPress,
}: {
  chat: WorkspaceChat;
  isFocused: boolean;
  onPress: (chat: db.Chat) => void;
}) {
  const { group } = chat;
  const title = useGroupTitle(group, useContact(group.hostUserId)) ?? '';
  const { containerRef, open, onOpenChange } = useRowOptionsMenu({
    type: 'group',
    id: group.id,
    disabled: chat.isPending,
  });
  const handlePress = useCallback(() => onPress(chat), [chat, onPress]);

  return (
    <View ref={containerRef}>
      <RailTooltip label={title} disabled={open}>
        <Pressable
          padding={6}
          borderRadius="$l"
          backgroundColor={isFocused ? '$shadow' : undefined}
          hoverStyle={{
            backgroundColor: isFocused ? '$shadow' : '$secondaryBackground',
          }}
          onPress={open ? undefined : handlePress}
          aria-label={title}
          testID={`WorkspaceRailIcon-${title}`}
        >
          <GroupAvatar
            model={group}
            memberCount={group.memberCount ?? undefined}
          />
          {open ? (
            // The menu's anchor: its trigger has no room here.
            <View position="absolute" right={0} top="$2xl" opacity={0}>
              <ChatOptionsSheet
                open={open}
                onOpenChange={onOpenChange}
                chat={{ type: 'group', id: group.id }}
              />
            </View>
          ) : null}
        </Pressable>
      </RailTooltip>
    </View>
  );
});
