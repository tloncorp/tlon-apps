import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TextInputKeyPressEvent } from 'react-native';

import { useOpenUniversalSearch } from '../../navigation/utils';
import {
  Pressable,
  TextInput,
  TlonText,
  XStack,
  YStack,
  useGlobalSearch,
} from '../../ui';
import { SearchDialog } from '../../ui/components/SearchDialog';
import { FilteredChatList, FilteredChatListRef } from './FilteredChatList';

export interface GlobalSearchProps {
  navigateToGroup: (id: string) => void;
  navigateToChannel: (channel: db.Channel) => void;
}

export function GlobalSearch({
  navigateToGroup,
  navigateToChannel,
}: GlobalSearchProps) {
  const { isOpen, setIsOpen } = useGlobalSearch();
  const openSearch = useOpenUniversalSearch();
  const [searchQuery, setSearchQuery] = useState('');
  const listRef = useRef<FilteredChatListRef>(null);

  const onPressItem = useCallback(
    async (item: db.Chat) => {
      trackEvent(AnalyticsEvent.GlobalSearchResultSelected, {
        type: item.type === 'group' ? 'group' : item.channel.type,
      });
      if (item.type === 'group') {
        navigateToGroup(item.group.id);
      } else {
        navigateToChannel(item.channel);
      }
      setIsOpen(false);
    },
    [navigateToGroup, navigateToChannel, setIsOpen]
  );

  const handleNavigationKey = useCallback((key: string) => {
    switch (key) {
      case 'ArrowDown':
        listRef.current?.selectNext();
        break;
      case 'ArrowUp':
        listRef.current?.selectPrevious();
        break;
      case 'Enter':
        listRef.current?.pressSelected();
        break;
    }
  }, []);

  const handleKeyPress = useCallback(
    (e: TextInputKeyPressEvent) => {
      const key = e.nativeEvent.key;
      if (key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
      } else if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter') {
        e.preventDefault();
        handleNavigationKey(key);
      }
    },
    [handleNavigationKey, setIsOpen]
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsOpen(!isOpen);
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, setIsOpen]);

  useEffect(() => {
    if (isOpen) {
      trackEvent(AnalyticsEvent.GlobalSearchOpened);
      setSearchQuery('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <SearchDialog
      title="Search conversations"
      maxWidth={600}
      onOpenChange={setIsOpen}
    >
      <TextInput
        aria-label="Search conversations"
        placeholder={`Navigate to workspaces, DMs, or channels (${
          navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl+K'
        })`}
        icon="Search"
        value={searchQuery}
        onChangeText={setSearchQuery}
        onKeyPress={handleKeyPress}
        rightControls={
          <TextInput.InnerButton
            label="Close"
            onPress={() => setIsOpen(false)}
          />
        }
        spellCheck={false}
        autoCorrect={false}
        autoCapitalize="none"
      />
      <Pressable
        testID="openUniversalSearch"
        onPress={() => {
          setIsOpen(false);
          openSearch({ initialQuery: searchQuery });
        }}
      >
        <TlonText.Text
          size="$label/m"
          color="$positiveActionText"
          numberOfLines={1}
        >
          {searchQuery.trim()
            ? `Search everywhere for “${searchQuery.trim()}”`
            : 'Search messages, files and notes'}
        </TlonText.Text>
      </Pressable>
      <YStack gap="$m" flexShrink={1} minHeight={0} height={400}>
        <FilteredChatList
          searchQuery={searchQuery}
          ref={listRef}
          onPressItem={onPressItem}
        />
      </YStack>

      <XStack justifyContent="center" gap="$l" paddingTop="$xs">
        <XStack gap="$xs" alignItems="center">
          <TlonText.Text size="$label/s" color="$primaryText">
            ↑↓
          </TlonText.Text>
          <TlonText.Text size="$label/s" color="$secondaryText">
            to navigate
          </TlonText.Text>
        </XStack>
        <XStack gap="$xs" alignItems="center">
          <TlonText.Text size="$label/s" color="$primaryText">
            enter
          </TlonText.Text>
          <TlonText.Text size="$label/s" color="$secondaryText">
            to select
          </TlonText.Text>
        </XStack>
        <XStack gap="$xs" alignItems="center">
          <TlonText.Text size="$label/s" color="$primaryText">
            esc
          </TlonText.Text>
          <TlonText.Text size="$label/s" color="$secondaryText">
            or
          </TlonText.Text>
          <TlonText.Text size="$label/s" color="$primaryText">
            {navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl+K'}
          </TlonText.Text>
          <TlonText.Text size="$label/s" color="$secondaryText">
            to close
          </TlonText.Text>
        </XStack>
      </XStack>
    </SearchDialog>
  );
}
