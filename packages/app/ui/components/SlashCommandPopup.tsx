import type {
  SlashCommandArgumentCandidate,
  SlashCommandArgumentCompletion,
  SlashCommandArgumentKind,
  SlashCommandFreeKind,
  SlashCommandOption,
} from '@tloncorp/shared/domain';
import { Icon, type IconType, Pressable, Text } from '@tloncorp/ui';
import React, {
  PropsWithRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform, ScrollView, type ScrollViewInstance } from 'react-native';
import { type TamaguiElement, View, XStack, getTokenValue } from 'tamagui';

import { ContactList } from './ContactList';
import { ListItem } from './ListItem';
import { useBoundHandler } from './listItems/listItemUtils';
import { toIconType } from './slashCommandIcon';

export interface SlashCommandController {
  handleSlashCommandKey(key: 'ArrowUp' | 'ArrowDown' | 'Enter'): void;
  // The argument candidate the keys would accept, if any.
  selectedArgument(): SlashCommandArgumentCandidate | null;
}
export type SlashCommandPopupRef =
  React.RefObject<SlashCommandController | null>;

// The rows that fit without scrolling. With nothing typed after the slash, a
// divider sets them apart from the rest of the list.
const HEAD_ROWS = Platform.OS === 'web' ? 7 : 4;

// The popup sits above the composer, so both lists run bottom-up: the best
// row is drawn last, next to the input, and the list opens scrolled to it.
function useScrolledToEnd() {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const onContentSizeChange = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: false });
  }, []);
  return { ref: scrollRef, onContentSizeChange };
}

// Arrow keys move the selection past the rows in view; keep it visible.
// A row is only ever selected on web, where it is a DOM element.
function useScrollIntoViewWhenSelected(selected: boolean) {
  const rowRef = useRef<TamaguiElement>(null);
  useEffect(() => {
    if (selected) {
      (rowRef.current as HTMLElement | null)?.scrollIntoView({
        block: 'nearest',
      });
    }
  }, [selected]);
  return rowRef;
}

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
  const rowRef = useScrollIntoViewWhenSelected(selected);
  const icon = toIconType(option.icon);
  const subtitle = option.subtitle
    ? `${option.command} · ${option.subtitle}`
    : option.command;

  return (
    <View ref={rowRef}>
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
    </View>
  );
}

// One shape per kind of argument, in one colour, so the kind never rests on
// colour alone. Letters and digits are set as text.
const KIND_ICONS: Record<SlashCommandArgumentKind, IconType | string> = {
  cmd: 'Prompt',
  tell: 'Radio',
  line: 'Lines',
  ship: 'Tilde',
  word: 'Aa',
  numb: '123',
};
const KIND_GLYPH_SIZES: Partial<Record<SlashCommandArgumentKind, number>> = {
  word: 17,
  numb: 12,
};

function KindIcon({ kind }: { kind: SlashCommandArgumentKind }) {
  const glyphSize = KIND_GLYPH_SIZES[kind];
  return (
    <View width="$2xl" alignItems="center" testID={`SlashCommandKind-${kind}`}>
      {glyphSize ? (
        <Text fontSize={glyphSize} color="$tertiaryText">
          {KIND_ICONS[kind]}
        </Text>
      ) : (
        <Icon
          type={KIND_ICONS[kind] as IconType}
          size="$m"
          color="$tertiaryText"
        />
      )}
    </View>
  );
}

const FREE_KIND_ROWS: Record<
  SlashCommandFreeKind,
  { label: string; subtitle: string }
> = {
  line: { label: 'text', subtitle: 'Or type anything' },
  word: { label: 'word', subtitle: 'Or type your own' },
  numb: { label: 'number', subtitle: 'Or type a number' },
  ship: { label: '~ship', subtitle: 'Or type a ship' },
};

function SlashCommandArgumentItem({
  selected,
  candidate,
  onPress,
}: {
  selected: boolean;
  candidate: SlashCommandArgumentCandidate;
  onPress: (candidate: SlashCommandArgumentCandidate) => void;
}) {
  const handlePress = useBoundHandler(candidate, onPress);
  const rowRef = useScrollIntoViewWhenSelected(selected);

  return (
    <View ref={rowRef}>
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
            <ListItem.Title>{candidate.value}</ListItem.Title>
            {candidate.own ? (
              <ListItem.Subtitle>Send it as typed</ListItem.Subtitle>
            ) : candidate.description ? (
              <ListItem.Subtitle>{candidate.description}</ListItem.Subtitle>
            ) : null}
          </ListItem.MainContent>
          <KindIcon kind={candidate.kind} />
        </ListItem>
      </Pressable>
    </View>
  );
}

// Names the kind of word the user may write instead of a candidate. It cannot
// be selected: what the user writes is the choice.
function SlashCommandFreeKindItem({ kind }: { kind: SlashCommandFreeKind }) {
  const { label, subtitle } = FREE_KIND_ROWS[kind];
  return (
    <ListItem
      alignItems="center"
      justifyContent="flex-start"
      paddingRight="$3xl"
      padding="$s"
      testID="SlashCommandFreeKind"
    >
      <ListItem.MainContent>
        <ListItem.Title color="$tertiaryText">{label}</ListItem.Title>
        <ListItem.Subtitle>{subtitle}</ListItem.Subtitle>
      </ListItem.MainContent>
      <KindIcon kind={kind} />
    </ListItem>
  );
}

// Stands where the bot's values will be while they are first read. It
// cannot be selected.
function SlashCommandLoadingItem() {
  return (
    <ListItem
      alignItems="center"
      justifyContent="flex-start"
      paddingRight="$3xl"
      padding="$s"
      testID="SlashCommandLoading"
    >
      <ListItem.MainContent>
        <ListItem.Title color="$tertiaryText">Loading…</ListItem.Title>
      </ListItem.MainContent>
    </ListItem>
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

// A long list such as /work's actions scrolls.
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
  const scrolledToEnd = useScrolledToEnd();
  if (
    argument.candidates.length === 0 &&
    !argument.freeKind &&
    !argument.loading
  ) {
    return null;
  }

  return (
    <ScrollView
      {...scrolledToEnd}
      style={{ maxHeight: ARGUMENT_LIST_MAX_HEIGHT }}
      keyboardShouldPersistTaps="handled"
    >
      {argument.freeKind ? (
        <SlashCommandFreeKindItem kind={argument.freeKind} />
      ) : null}
      {/* Live values land here, beyond the declared rows, so the rows
          nearest the input stay where they are. */}
      {argument.loading ? <SlashCommandLoadingItem /> : null}
      {argument.candidates
        .map((candidate, index) => (
          <SlashCommandArgumentItem
            key={`${candidate.own ? 'own' : candidate.live ? 'live' : 'fixed'} ${candidate.value}`}
            selected={index === selectedIndex && Platform.OS === 'web'}
            candidate={candidate}
            onPress={onPress}
          />
        ))
        .reverse()}
    </ScrollView>
  );
}

// Tall enough for the head rows and the divider (a line and its two
// margins), and half of the next row to show that the list scrolls.
function nameListMaxHeight() {
  const rowHeight =
    getTokenValue('$4xl', 'size') + 2 * getTokenValue('$s', 'space');
  return (HEAD_ROWS + 0.5) * rowHeight + 1 + 2 * getTokenValue('$xs', 'space');
}

function SlashCommandNameList({
  options,
  divided,
  selectedIndex,
  onPress,
}: {
  options: SlashCommandOption[];
  // Draw the divider after the head rows.
  divided: boolean;
  selectedIndex: number;
  onPress: (option: SlashCommandOption) => void;
}) {
  const scrolledToEnd = useScrolledToEnd();
  return (
    <ScrollView
      {...scrolledToEnd}
      style={{ maxHeight: nameListMaxHeight() }}
      keyboardShouldPersistTaps="handled"
    >
      {options
        .map((option, index) => (
          <React.Fragment key={option.command}>
            <SlashCommandOptionItem
              selected={index === selectedIndex && Platform.OS === 'web'}
              option={option}
              onPress={onPress}
            />
            {divided && index === HEAD_ROWS ? (
              <View
                height={1}
                marginVertical="$xs"
                backgroundColor="$border"
                testID="SlashCommandDivider"
              />
            ) : null}
          </React.Fragment>
        ))
        .reverse()}
    </ScrollView>
  );
}

function SlashCommandPopupInternal(
  {
    options,
    query,
    onPress,
    argument,
    onPressArgument,
  }: PropsWithRef<{
    options: SlashCommandOption[];
    // What is typed after the slash; `options` are its matches.
    query: string;
    onPress: (option: SlashCommandOption) => void;
    // The argument after a command's name; replaces the list of names.
    argument?: SlashCommandArgumentCompletion | null;
    onPressArgument?: (candidate: SlashCommandArgumentCandidate) => void;
  }>,
  ref: React.Ref<SlashCommandController>
) {
  const subSet = useMemo(() => (argument ? [] : options), [argument, options]);
  const rowCount = argument ? argument.candidates.length : subSet.length;
  const [chosenIndex, setSelectedIndex] = useState(0);
  // A refreshed answer may bring fewer live rows than were chosen among.
  const selectedIndex = Math.min(chosenIndex, Math.max(rowCount - 1, 0));

  // Reset selection when the visible options change — keyed on the command
  // identities, not the length, so a same-length filter change still resets.
  // Live values add rows beyond the rest, so their landing keeps the
  // selection where it is.
  const subSetKey = useMemo(
    () =>
      argument
        ? [
            argument.start,
            argument.query,
            ...argument.candidates.filter((c) => !c.live).map((c) => c.value),
          ].join(' ')
        : subSet.map((o) => o.command).join(' '),
    [argument, subSet]
  );
  useEffect(() => {
    setSelectedIndex(0);
  }, [subSetKey]);

  // Rows run bottom-up, so ArrowUp moves to the next-best row.
  useImperativeHandle(ref, () => ({
    selectedArgument() {
      return argument?.candidates[selectedIndex] ?? null;
    },
    handleSlashCommandKey(key) {
      switch (key) {
        case 'ArrowUp':
          setSelectedIndex(
            Math.min(selectedIndex + 1, Math.max(rowCount - 1, 0))
          );
          break;
        case 'ArrowDown':
          setSelectedIndex(Math.max(selectedIndex - 1, 0));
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
      <SlashCommandNameList
        options={subSet}
        divided={query === '' && subSet.length > HEAD_ROWS}
        selectedIndex={selectedIndex}
        onPress={onPress}
      />
    </ContactList>
  );
}

const SlashCommandPopup = React.forwardRef(SlashCommandPopupInternal);
export default SlashCommandPopup;
