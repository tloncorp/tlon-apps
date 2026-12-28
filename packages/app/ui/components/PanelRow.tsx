import { Icon, type IconType, Pressable, Text } from '@tloncorp/ui';
import type { ReactNode } from 'react';
import { View, isWeb } from 'tamagui';

/** Space on either side of a row, outside its background. */
export const PANEL_ROW_EDGE = 10;

// A row under the pointer takes the lighter shade, so where there is a pointer
// the selected row needs the stronger one, as in the chat list.
const SELECTED_BACKGROUND = isWeb ? '$shadow' : '$secondaryBackground';

export function PanelSection({ title }: { title: string }) {
  if (!title) {
    return <View height="$m" />;
  }
  return (
    <Text
      size="$label/m"
      marginTop={0}
      marginBottom={0}
      paddingHorizontal={PANEL_ROW_EDGE * 2}
      paddingTop={14}
      paddingBottom="$xs"
      lineHeight={18}
      color="$tertiaryText"
      numberOfLines={1}
    >
      {title}
    </Text>
  );
}

export function PanelRow({
  icon,
  title,
  selected,
  end,
  onPress,
  onLongPress,
  testID,
}: {
  icon: IconType;
  title: string;
  selected?: boolean;
  end?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  testID?: string;
}) {
  const selectedBackground = selected ? SELECTED_BACKGROUND : undefined;
  return (
    <Pressable
      paddingHorizontal={PANEL_ROW_EDGE}
      height={44}
      borderRadius="$l"
      flexDirection="row"
      alignItems="center"
      gap="$l"
      backgroundColor={selectedBackground}
      hoverStyle={{
        backgroundColor: selectedBackground ?? '$secondaryBackground',
      }}
      pressStyle={{ backgroundColor: '$secondaryBackground' }}
      onPress={onPress}
      onLongPress={onLongPress}
      role="button"
      aria-selected={selected}
      testID={testID}
    >
      <Icon type={icon} customSize={[20, 20]} color="$secondaryText" />
      <Text
        flex={1}
        minWidth={0}
        size="$label/l"
        lineHeight={21}
        color="$primaryText"
        numberOfLines={1}
      >
        {title}
      </Text>
      {end}
    </Pressable>
  );
}
