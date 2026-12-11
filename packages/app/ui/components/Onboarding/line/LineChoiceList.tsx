import { Pressable, Text } from '@tloncorp/ui';
import { View, XStack, YStack } from 'tamagui';

import { TEXT_ROUNDING } from './lineKit';

export type LineChoice = {
  id: string;
  title: string;
  /** A second, quieter line under the title. */
  meta?: string;
  /** A third line, under the meta. */
  detail?: string;
  /** A small tag after the title, such as Recommended. */
  badge?: string;
  testID?: string;
};

const RADIO = 22;
const RADIO_DOT = 12;
const RADIO_RING = 1.5;
/** The box's corners, as on the rest of onboarding's larger shapes. */
export const LINE_LIST_RADIUS = 16;
/** A one-line row's height, its divider included. */
const ROW_HEIGHT = 56;
/** A row with lines under its title pads its text this much above and below. */
const ROW_PADDING = 14;

/**
 * A box of choices, one picked, with a ring at the start of each row that
 * fills with a dot when it's the pick: the models on You choose the model,
 * the levels on Notifications.
 */
export function LineChoiceList({
  choices,
  selectedId,
  onSelect,
  accessibilityLabel,
  marginTop,
}: {
  choices: LineChoice[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
  accessibilityLabel: string;
  marginTop?: number;
}) {
  return (
    <YStack
      marginTop={marginTop}
      marginHorizontal="$2xl"
      borderRadius={LINE_LIST_RADIUS}
      borderWidth={1}
      borderColor="$border"
      backgroundColor="$background"
      overflow="hidden"
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {choices.map((choice, index) => (
        <LineChoiceRow
          key={choice.id}
          choice={choice}
          selected={choice.id === selectedId}
          last={index === choices.length - 1}
          onPress={() => onSelect(choice.id)}
        />
      ))}
    </YStack>
  );
}

function LineChoiceRow({
  choice,
  selected,
  last,
  onPress,
}: {
  choice: LineChoice;
  selected: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const multiline = !!choice.meta;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[choice.title, choice.meta, choice.detail]
        .filter(Boolean)
        .join(', ')}
      testID={choice.testID}
    >
      <XStack
        {...(multiline
          ? {
              paddingTop: ROW_PADDING,
              paddingBottom: ROW_PADDING - TEXT_ROUNDING,
              alignItems: 'flex-start',
            }
          : { minHeight: ROW_HEIGHT, alignItems: 'center' })}
        paddingHorizontal={16}
        gap={14}
        borderBottomWidth={last ? 0 : 1}
        borderColor="$border"
      >
        <View
          width={RADIO}
          height={RADIO}
          flexShrink={0}
          alignItems="center"
          justifyContent="center"
          borderRadius={RADIO / 2}
          borderWidth={RADIO_RING}
          borderColor={selected ? '$primaryText' : '$border'}
        >
          {selected ? (
            <View
              width={RADIO_DOT}
              height={RADIO_DOT}
              borderRadius={RADIO_DOT / 2}
              backgroundColor="$primaryText"
            />
          ) : null}
        </View>
        <YStack flex={1} gap={2 - TEXT_ROUNDING}>
          <XStack alignItems="center" gap={8}>
            <Text
              flexShrink={1}
              fontSize={17}
              lineHeight={23}
              letterSpacing={-0.2}
              color="$primaryText"
            >
              {choice.title}
            </Text>
            {choice.badge ? (
              <View
                paddingHorizontal={6}
                paddingVertical={1}
                borderWidth={1}
                borderColor="$border"
                borderRadius={6}
              >
                <Text fontSize={13} lineHeight={18} color="$secondaryText">
                  {choice.badge}
                </Text>
              </View>
            ) : null}
          </XStack>
          {choice.meta ? (
            <Text fontSize={15} lineHeight={20} color="$secondaryText">
              {choice.meta}
            </Text>
          ) : null}
          {choice.detail ? (
            <Text fontSize={15} lineHeight={20} color="$secondaryText">
              {choice.detail}
            </Text>
          ) : null}
        </YStack>
      </XStack>
    </Pressable>
  );
}
