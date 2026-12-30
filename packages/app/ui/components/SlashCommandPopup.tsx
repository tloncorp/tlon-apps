import type {
  SlashCommandArgumentCandidate,
  SlashCommandArgumentCompletion,
  SlashCommandOption,
} from '@tloncorp/shared/domain';
import { Pressable, Text } from '@tloncorp/ui';
import React, {
  PropsWithRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  ScrollView,
} from 'react-native';
import { View, XStack } from 'tamagui';

import { ContactList } from './ContactList';
import { ListItem } from './ListItem';
import { useBoundHandler } from './listItems/listItemUtils';
import { toIconType } from './slashCommandIcon';

export interface SlashCommandController {
  handleSlashCommandKey(key: 'ArrowUp' | 'ArrowDown' | 'Enter'): void;
}
export type SlashCommandPopupRef =
  React.RefObject<SlashCommandController | null>;

function SlashCommandOptionItem({
  selected,
  option,
  onPress,
}: {
  selected: boolean;
  option: SlashCommandOption;
  onPress: (option: SlashCommandOption) => void;
}) {
  const handlePress = useBoundHandler(option, onPress);
  const icon = toIconType(option.icon);
  const subtitle = option.subtitle
    ? `${option.command} · ${option.subtitle}`
    : option.command;

  return (
    <Pressable
      borderRadius="$xl"
      onPress={handlePress}
      data-testid={`${option.command}-slash-command`}
    >
      <ListItem
        alignItems="center"
        justifyContent="flex-start"
        paddingRight="$3xl"
        padding="$s"
        backgroundColor={selected ? '$positiveBackground' : 'unset'}
      >
        <ListItem.SystemIcon icon={icon} size="$4xl" />
        <ListItem.MainContent>
          <ListItem.Title>{option.title}</ListItem.Title>
          <ListItem.Subtitle>{subtitle}</ListItem.Subtitle>
        </ListItem.MainContent>
      </ListItem>
    </Pressable>
  );
}

function SlashCommandArgumentItem({
  selected,
  candidate,
  index,
  matched,
  onPress,
  onLayout,
}: {
  selected: boolean;
  candidate: SlashCommandArgumentCandidate;
  index: number;
  // How much of the value the typed word matched, shown in bold.
  matched: number;
  onPress: (candidate: SlashCommandArgumentCandidate) => void;
  onLayout: (index: number, event: LayoutChangeEvent) => void;
}) {
  const handlePress = useBoundHandler(candidate, onPress);
  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => onLayout(index, event),
    [index, onLayout]
  );

  return (
    <View onLayout={handleLayout}>
      <Pressable
        borderRadius="$xl"
        onPress={handlePress}
        data-testid={`${candidate.value}-slash-command-argument`}
      >
        <ListItem
          alignItems="center"
          justifyContent="flex-start"
          paddingRight="$3xl"
          padding="$s"
          backgroundColor={selected ? '$positiveBackground' : 'unset'}
        >
          <ListItem.MainContent>
            <ListItem.Title>
              {matched > 0 ? (
                <Text fontWeight="bold">
                  {candidate.value.slice(0, matched)}
                </Text>
              ) : null}
              {candidate.value.slice(matched)}
            </ListItem.Title>
            {candidate.description ? (
              <ListItem.Subtitle>{candidate.description}</ListItem.Subtitle>
            ) : null}
          </ListItem.MainContent>
        </ListItem>
      </Pressable>
    </View>
  );
}

function argumentCount(argument: SlashCommandArgumentCompletion): string {
  const shown = argument.candidates.length;
  if (argument.total === 0) return '';
  return shown === argument.total
    ? `${shown} ${shown === 1 ? 'choice' : 'choices'}`
    : `${shown} of ${argument.total}`;
}

// What the argument at the cursor is, and how many of its choices fit.
function SlashCommandArgumentHeader({
  argument,
}: {
  argument: SlashCommandArgumentCompletion;
}) {
  return (
    <XStack
      justifyContent="space-between"
      gap="$m"
      paddingHorizontal="$xs"
      testID="SlashCommandArgumentHeader"
    >
      <Text size="$label/s" color="$tertiaryText" numberOfLines={1} flex={1}>
        {argument.help ?? ''}
      </Text>
      <Text size="$label/s" color="$tertiaryText">
        {argumentCount(argument)}
      </Text>
    </XStack>
  );
}

// Every choice of an argument is listed, unlike command names, so a long list
// such as /work's actions scrolls.
const ARGUMENT_LIST_MAX_HEIGHT = Platform.OS === 'web' ? 360 : 240;

function SlashCommandArgumentList({
  argument,
  selectedIndex,
  onPress,
}: {
  argument: SlashCommandArgumentCompletion;
  selectedIndex: number;
  onPress: (candidate: SlashCommandArgumentCandidate) => void;
}) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const rowsRef = useRef<{ y: number; height: number }[]>([]);
  const viewportRef = useRef({ offset: 0, height: 0 });

  const handleRowLayout = useCallback(
    (index: number, event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      rowsRef.current[index] = { y, height };
    },
    []
  );

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    viewportRef.current.height = event.nativeEvent.layout.height;
  }, []);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      viewportRef.current.offset = event.nativeEvent.contentOffset.y;
    },
    []
  );

  // Arrow keys move the selection past the rows in view; keep it visible.
  useEffect(() => {
    const row = rowsRef.current[selectedIndex];
    const { offset, height } = viewportRef.current;
    if (!row || height === 0) return;
    if (row.y < offset) {
      scrollRef.current?.scrollTo({ y: row.y, animated: false });
    } else if (row.y + row.height > offset + height) {
      scrollRef.current?.scrollTo({
        y: row.y + row.height - height,
        animated: false,
      });
    }
  }, [selectedIndex]);

  if (argument.candidates.length === 0) {
    return null;
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={{ maxHeight: ARGUMENT_LIST_MAX_HEIGHT }}
      keyboardShouldPersistTaps="handled"
      onLayout={handleLayout}
      onScroll={handleScroll}
      scrollEventThrottle={16}
    >
      {argument.candidates.map((candidate, index) => (
        <SlashCommandArgumentItem
          key={candidate.value}
          selected={index === selectedIndex && Platform.OS === 'web'}
          candidate={candidate}
          index={index}
          matched={argument.query.length}
          onPress={onPress}
          onLayout={handleRowLayout}
        />
      ))}
    </ScrollView>
  );
}

function SlashCommandPopupInternal(
  {
    options,
    onPress,
    argument,
    onPressArgument,
  }: PropsWithRef<{
    options: SlashCommandOption[];
    onPress: (option: SlashCommandOption) => void;
    // The argument after a command's name; replaces the list of names.
    argument?: SlashCommandArgumentCompletion | null;
    onPressArgument?: (candidate: SlashCommandArgumentCandidate) => void;
  }>,
  ref: React.Ref<SlashCommandController>
) {
  const maxResults = Platform.OS === 'web' ? 7 : 4;
  const subSet = useMemo(
    () => (argument ? [] : options.slice(0, maxResults)),
    [argument, options, maxResults]
  );
  const rowCount = argument ? argument.candidates.length : subSet.length;
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Reset selection when the visible options change — keyed on the command
  // identities, not the length, so a same-length filter change still resets.
  const subSetKey = useMemo(
    () =>
      argument
        ? `${argument.start} ${argument.candidates.map((c) => c.value).join(' ')}`
        : subSet.map((o) => o.command).join(' '),
    [argument, subSet]
  );
  useEffect(() => {
    setSelectedIndex(0);
  }, [subSetKey]);

  useImperativeHandle(ref, () => ({
    handleSlashCommandKey(key) {
      switch (key) {
        case 'ArrowUp':
          setSelectedIndex((prevIndex) =>
            prevIndex > 0 ? prevIndex - 1 : prevIndex
          );
          break;
        case 'ArrowDown':
          setSelectedIndex((prevIndex) =>
            prevIndex < rowCount - 1 ? prevIndex + 1 : prevIndex
          );
          break;
        case 'Enter':
          if (argument) {
            const candidate = argument.candidates[selectedIndex];
            if (candidate) {
              onPressArgument?.(candidate);
            }
          } else if (subSet[selectedIndex]) {
            onPress(subSet[selectedIndex]);
          }
          break;
      }
    },
  }));

  if (argument && onPressArgument) {
    return (
      <ContactList testID="SlashCommandPopup">
        {argument.help || argument.total > 0 ? (
          <SlashCommandArgumentHeader argument={argument} />
        ) : null}
        <SlashCommandArgumentList
          argument={argument}
          selectedIndex={selectedIndex}
          onPress={onPressArgument}
        />
      </ContactList>
    );
  }

  if (subSet.length === 0) {
    return null;
  }

  return (
    <ContactList testID="SlashCommandPopup">
      {subSet.map((option, index) => {
        return (
          <SlashCommandOptionItem
            key={option.command}
            selected={index === selectedIndex && Platform.OS === 'web'}
            option={option}
            onPress={onPress}
          />
        );
      })}
    </ContactList>
  );
}

const SlashCommandPopup = React.forwardRef(SlashCommandPopupInternal);
export default SlashCommandPopup;
