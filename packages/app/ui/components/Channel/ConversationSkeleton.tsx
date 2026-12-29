import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from 'tamagui';

const widths = ['82%', '48%', '65%', '90%', '34%', '72%', '54%'] as const;

export function ConversationSkeleton({
  fullScreen = false,
}: {
  fullScreen?: boolean;
}) {
  const { top, bottom } = useSafeAreaInsets();
  const theme = useTheme();
  const fill = { backgroundColor: theme.primaryText.val, opacity: 0.11 };

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading conversation"
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.container,
        {
          paddingTop: top + 8,
          paddingBottom: bottom + 16,
          backgroundColor: theme.background.val,
        },
      ]}
    >
      {fullScreen && <View style={[styles.title, fill]} />}
      <View style={styles.messages}>
        <View style={[styles.avatar, fill]} />
        {widths.map((width) => (
          <View key={width} style={[styles.line, fill, { width }]} />
        ))}
      </View>
      {fullScreen && <View style={[styles.composer, fill]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16 },
  title: { alignSelf: 'center', width: 118, height: 18, borderRadius: 9 },
  messages: {
    flex: 1,
    paddingLeft: 40,
    paddingBottom: 96,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    gap: 28,
  },
  avatar: {
    width: 26,
    height: 26,
    marginLeft: -36,
    marginBottom: -48,
    borderRadius: 6,
  },
  line: { height: 12, borderRadius: 6 },
  composer: { height: 46, borderRadius: 23 },
});
