import { type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, isWeb, useTheme } from 'tamagui';

import { useIsDarkMode } from '../../../../hooks/useDarkMode';
import { ActionSheet } from '../../ActionSheet';

const SCRIM = 'rgba(26, 24, 24, 0.32)';
/** Dark enough to set the sheet off from a page of its own color. */
const DARK_SCRIM = 'rgba(0, 0, 0, 0.6)';
const RADIUS = 28;
const HANDLE = { width: 36, height: 5, top: 10 };
/** A sheet that scrolls drags by this much of its top alone. */
const HANDLE_REACH = 44;
/** Let go past this much of the sheet, or this fast, and it closes. */
const CLOSE_FRACTION = 0.3;
const CLOSE_VELOCITY = 800;
const SLIDE = {
  duration: 320,
  easing: Easing.bezier(0.32, 0.72, 0, 1),
};

type LineSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  testID?: string;
};

/**
 * Onboarding's sheet: full width, attached to the bottom edge. The system
 * sheet can't be, since iOS 26 floats any sheet shorter than the screen. It
 * covers its parent, so put it at the root of a full-screen view.
 */
export function LineSheet({
  open,
  onOpenChange,
  title,
  children,
  testID,
}: LineSheetProps) {
  if (isWeb) {
    return (
      <ActionSheet
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        modal
        compact
      >
        <ActionSheet.Content testID={testID}>{children}</ActionSheet.Content>
      </ActionSheet>
    );
  }
  return (
    <NativeLineSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      testID={testID}
    >
      {children}
    </NativeLineSheet>
  );
}

function NativeLineSheet({
  open,
  onOpenChange,
  title,
  children,
  testID,
}: LineSheetProps) {
  const theme = useTheme();
  const isDark = useIsDarkMode();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  const [contentHeight, setContentHeight] = useState(0);
  const maxContentHeight =
    windowHeight - insets.top - HANDLE.top - HANDLE.height;
  const scrolls = contentHeight > maxContentHeight;

  // How far down from its resting place the sheet sits. It starts under the
  // screen's edge until its own height is known.
  const height = useSharedValue(windowHeight);
  const offset = useSharedValue(windowHeight);
  const measured = contentHeight > 0;

  useEffect(() => {
    if (!mounted) return;
    if (open) {
      if (measured) offset.value = withTiming(0, SLIDE);
      return;
    }
    offset.value = withTiming(height.value, SLIDE, (finished) => {
      if (finished) runOnJS(setMounted)(false);
    });
  }, [height, measured, mounted, offset, open]);

  useEffect(() => {
    if (mounted) return;
    setContentHeight(0);
    height.value = windowHeight;
    offset.value = windowHeight;
  }, [height, mounted, offset, windowHeight]);

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        close();
        return true;
      }
    );
    return () => subscription.remove();
  }, [close, open]);

  const pan = Gesture.Pan()
    .enabled(open)
    .activeOffsetY(10)
    .failOffsetY(-10)
    .onUpdate((event) => {
      offset.value = Math.max(0, event.translationY);
    })
    .onEnd((event) => {
      const closing =
        event.velocityY > CLOSE_VELOCITY ||
        event.translationY > height.value * CLOSE_FRACTION;
      if (closing) {
        runOnJS(close)();
      } else {
        offset.value = withTiming(0, SLIDE);
      }
    });
  if (scrolls) pan.hitSlop({ top: 0, height: HANDLE_REACH });

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(offset.value, [0, height.value], [1, 0], 'clamp'),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
  }));

  if (!mounted) return null;
  return (
    <View
      position="absolute"
      top={0}
      left={0}
      right={0}
      bottom={0}
      zIndex={10}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityViewIsModal
      onAccessibilityEscape={close}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: isDark ? DARK_SCRIM : SCRIM },
          scrimStyle,
        ]}
      >
        <Pressable
          style={{ flex: 1 }}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          accessibilityLabel={title}
          testID={testID}
          style={[
            {
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              paddingTop: HANDLE.top,
              borderTopLeftRadius: RADIUS,
              borderTopRightRadius: RADIUS,
              overflow: 'hidden',
              backgroundColor: theme.background.val,
            },
            sheetStyle,
          ]}
          onLayout={(event) => {
            height.value = event.nativeEvent.layout.height;
          }}
        >
          <View
            alignSelf="center"
            width={HANDLE.width}
            height={HANDLE.height}
            borderRadius={3}
            backgroundColor="$border"
          />
          <ScrollView
            style={{ flexGrow: 0, maxHeight: maxContentHeight }}
            scrollEnabled={scrolls}
            showsVerticalScrollIndicator={scrolls}
            bounces={false}
            onContentSizeChange={(_width, next) => setContentHeight(next)}
          >
            <View paddingBottom={Math.max(insets.bottom, 14)}>{children}</View>
          </ScrollView>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
