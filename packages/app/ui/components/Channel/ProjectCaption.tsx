import { Text } from '@tloncorp/ui';
import { StyleSheet } from 'react-native';
import { View } from 'tamagui';

import { useConversationScrollViewNativeID } from '../../contexts/scroll';
import { ScrollEdgeElementContainer } from '../ScrollEdgeElementContainer';
import { floatingHeaderCaptionClearance } from '../conversationScrollChrome';

/** Names the project a channel is in, under the channel's header. */
export function ProjectCaption({
  title,
  floating,
  floatingHeaderHeight,
}: {
  title: string;
  floating: boolean;
  floatingHeaderHeight: number;
}) {
  const scrollViewNativeID = useConversationScrollViewNativeID();
  const caption = (
    <View
      height={floatingHeaderCaptionClearance}
      // A header with a border below it needs room before the name.
      marginTop={floating ? -2 : '$m'}
      paddingHorizontal="$xl"
      alignItems="center"
      pointerEvents="none"
    >
      <Text
        size="$label/m"
        marginTop={0}
        marginBottom={0}
        color="$secondaryText"
        numberOfLines={1}
        testID="ProjectCaption"
      >
        {title}
      </Text>
    </View>
  );
  if (!floating) {
    return caption;
  }
  return (
    <ScrollEdgeElementContainer
      edge="top"
      scrollViewNativeID={scrollViewNativeID}
      pointerEvents="none"
      style={[styles.floating, { top: floatingHeaderHeight }]}
    >
      {caption}
    </ScrollEdgeElementContainer>
  );
}

const styles = StyleSheet.create({
  floating: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 20,
  },
});
