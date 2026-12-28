import { FlashList, FlashListRef } from '@shopify/flash-list';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { HEADER_HEIGHT, Icon, Pressable, Text } from '@tloncorp/ui';
import { type ReactNode, memo, useCallback, useMemo, useRef } from 'react';
import { Tooltip, View } from 'tamagui';

import type { SectionedChatData } from '../../hooks/useFilteredChats';
import {
  getWorkspaceUnread,
  useWorkspacePreview,
} from '../../hooks/useWorkspacePreview';
import { useNavigation } from '../../ui';
import { useContact } from '../../ui/contexts/appDataContext';
import {
  ChatOptionsSheet,
  useChatRowMenu,
} from '../../ui/components/ChatOptionsSheet';
import { GroupAvatar } from '../../ui/components/GroupAvatar';
import { numberWithMax, useGroupTitle } from '../../ui/utils';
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
  hasHeader = true,
  onPressItem,
}: {
  sections: SectionedChatData;
  /** Leaves room above the icons for the sidebar's button. */
  hasHeader?: boolean;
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
      {hasHeader ? <View height={HEADER_HEIGHT} /> : null}
      <View flex={1}>
        <FlashList
          ref={listRef}
          data={items}
          keyExtractor={keyExtractor}
          getItemType={getItemType}
          renderItem={renderItem}
          onLoad={showFocused}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 6,
            paddingTop: hasHeader ? 0 : 6,
            paddingBottom: 6,
          }}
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
  const { containerRef, open, contextMenu, onEscapeKeyDown, handleOpenChange } =
    useChatRowMenu(group.id, 'group', chat.isPending);
  const handlePress = useCallback(() => onPress(chat), [chat, onPress]);
  const { count, notify } = getWorkspaceUnread(
    group,
    useWorkspacePreview(group)
  );
  const unreadCount = chat.isPending ? 0 : count;
  const muted = logic.isMuted(group.volumeSettings?.level, 'group');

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
          aria-label={[
            title,
            unreadCount > 0 && `${unreadCount} unread`,
            muted && 'muted',
          ]
            .filter(Boolean)
            .join(', ')}
          testID={`WorkspaceRailIcon-${title}`}
        >
          <GroupAvatar
            model={group}
            memberCount={group.memberCount ?? undefined}
          />
          {unreadCount > 0 ? (
            <RailUnreadBadge count={unreadCount} notify={notify} />
          ) : null}
          {muted ? <RailMutedOverlay /> : null}
        </Pressable>
      </RailTooltip>
      {open ? (
        // The menu's anchor: its trigger has no room here.
        <View position="absolute" right={0} top="$2xl" opacity={0}>
          <ChatOptionsSheet
            onEscapeKeyDown={onEscapeKeyDown}
            triggerLabel={`Actions for ${title}`}
            open={open}
            contextMenu={contextMenu}
            onOpenChange={handleOpenChange}
            chat={{ type: 'group', id: group.id }}
          />
        </View>
      ) : null}
    </View>
  );
});

/** Blue when something unread notifies, such as a mention; gray otherwise. */
function RailUnreadBadge({
  count,
  notify,
}: {
  count: number;
  notify: boolean;
}) {
  return (
    <View
      position="absolute"
      top={0}
      right={0}
      minWidth={20}
      height={20}
      paddingHorizontal="$xs"
      alignItems="center"
      justifyContent="center"
      borderRadius={10}
      borderWidth={2}
      borderColor="$background"
      backgroundColor={notify ? '$blue' : '$secondaryText'}
      pointerEvents="none"
      testID={notify ? 'WorkspaceRailAlertBadge' : 'WorkspaceRailUnreadBadge'}
    >
      <Text
        size="$label/s"
        fontSize={11}
        lineHeight={16}
        fontWeight="600"
        color={notify ? '$white' : '$background'}
      >
        {numberWithMax(count, 99)}
      </Text>
    </View>
  );
}

function RailMutedOverlay() {
  return (
    <View
      position="absolute"
      bottom={0}
      right={0}
      width={20}
      height={20}
      alignItems="center"
      justifyContent="center"
      borderRadius={10}
      borderWidth={2}
      borderColor="$background"
      backgroundColor="$secondaryBackground"
      pointerEvents="none"
      testID="WorkspaceRailMuted"
    >
      <Icon type="Muted" customSize={[12, 12]} color="$secondaryText" />
    </View>
  );
}
