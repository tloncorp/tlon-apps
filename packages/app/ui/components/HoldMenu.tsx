import {
  Icon,
  type IconType,
  Pressable,
  Text,
  triggerHaptic,
} from '@tloncorp/ui';
import {
  type ComponentRef,
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Modal,
  Platform,
  Pressable as RNPressable,
  View as RNView,
  StyleSheet,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, useTheme } from 'tamagui';

import { useIsDarkMode } from '../../hooks/useDarkMode';

export interface HoldMenuItem {
  key: string;
  title: string;
  icon: IconType;
  onPress: () => void;
}

const MENU_RADIUS = 16;
const MENU_ROW_HEIGHT = 48;
const SCREEN_MARGIN = 12;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getHoldMenuPosition({
  anchor,
  align,
  gap,
  itemCount,
  menuWidth,
  window,
  insets,
}: {
  anchor: Rect;
  align: 'center' | 'end';
  gap: number;
  itemCount: number;
  menuWidth: number;
  window: { width: number; height: number };
  insets: { top: number; bottom: number };
}) {
  const height = itemCount * MENU_ROW_HEIGHT + Math.max(0, itemCount - 1);
  const wantedLeft =
    align === 'end'
      ? anchor.x + anchor.width - SCREEN_MARGIN - menuWidth
      : anchor.x + (anchor.width - menuWidth) / 2;
  const left = Math.max(
    SCREEN_MARGIN,
    Math.min(wantedLeft, window.width - SCREEN_MARGIN - menuWidth)
  );
  const below = anchor.y + anchor.height + gap;
  const fitsBelow =
    below + height <= window.height - insets.bottom - SCREEN_MARGIN;
  return {
    left,
    top: fitsBelow
      ? below
      : Math.max(insets.top + SCREEN_MARGIN, anchor.y - gap - height),
  };
}

/**
 * A short menu that opens beside what was held, which is lifted over the dimmed
 * screen. Right-clicking opens it on the web, where a hold does nothing.
 */
export function HoldMenu({
  items,
  align,
  gap,
  menuWidth,
  renderLifted,
  liftedInset,
  liftedRadius,
  style,
  children,
}: {
  items: HoldMenuItem[];
  align: 'center' | 'end';
  /** Between what was held and the menu. */
  gap: number;
  menuWidth: number;
  /** What was held, drawn again over the dimmed screen. */
  renderLifted: () => ReactNode;
  /** Trims the lifted copy on each side. */
  liftedInset?: { horizontal: number; vertical: number };
  liftedRadius: number;
  style?: ViewStyle;
  children: (open: (() => void) | undefined) => ReactNode;
}) {
  const anchorRef = useRef<ComponentRef<typeof RNView>>(null);
  const [anchor, setAnchor] = useState<Rect | null>(null);
  const afterClose = useRef<(() => void) | null>(null);
  const theme = useTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hasItems = items.length > 0;

  const open = useCallback(() => {
    anchorRef.current?.measureInWindow((x, y, width, height) => {
      triggerHaptic('sheetOpen');
      setAnchor({ x, y, width, height });
    });
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || !hasItems) {
      return;
    }
    const element = anchorRef.current as unknown as HTMLElement | null;
    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      open();
    };
    element?.addEventListener('contextmenu', handleContextMenu);
    return () => element?.removeEventListener('contextmenu', handleContextMenu);
  }, [hasItems, open]);

  // iOS can't present what an item opens until the menu is gone.
  const runAfterClose = useCallback(() => {
    const run = afterClose.current;
    afterClose.current = null;
    run?.();
  }, []);
  const close = useCallback(
    (then?: () => void) => {
      afterClose.current = then ?? null;
      setAnchor(null);
      if (Platform.OS !== 'ios') {
        runAfterClose();
      }
    },
    [runAfterClose]
  );

  const inset = liftedInset ?? { horizontal: 0, vertical: 0 };
  // In a dark theme a surface is told from what it is over by being lighter.
  const isDark = useIsDarkMode();
  const background = isDark
    ? theme.secondaryBackground?.val
    : theme.background?.val;

  return (
    <>
      <RNView ref={anchorRef} collapsable={false} style={style}>
        {children(hasItems ? open : undefined)}
      </RNView>
      <Modal
        visible={!!anchor}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => close()}
        onDismiss={runAfterClose}
      >
        <RNPressable
          style={[
            StyleSheet.absoluteFill,
            isDark ? styles.dimDark : styles.dim,
          ]}
          onPress={() => close()}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          testID="HoldMenuDim"
        />
        {anchor ? (
          <>
            <RNView
              pointerEvents="none"
              style={[
                styles.lifted,
                {
                  left: anchor.x + inset.horizontal,
                  top: anchor.y + inset.vertical,
                  width: anchor.width - 2 * inset.horizontal,
                  height: anchor.height - 2 * inset.vertical,
                  borderRadius: liftedRadius,
                  backgroundColor: background,
                },
              ]}
            >
              {renderLifted()}
            </RNView>
            <RNView
              accessibilityViewIsModal
              style={[
                styles.menuShadow,
                getHoldMenuPosition({
                  anchor,
                  align,
                  gap,
                  itemCount: items.length,
                  menuWidth,
                  window,
                  insets,
                }),
                { width: menuWidth, backgroundColor: background },
              ]}
            >
              {items.map((item, index) => (
                <Fragment key={item.key}>
                  {index > 0 ? (
                    <View
                      height={1}
                      backgroundColor={
                        isDark ? 'rgba(255, 255, 255, 0.12)' : '$border'
                      }
                    />
                  ) : null}
                  <Pressable
                    height={MENU_ROW_HEIGHT}
                    paddingHorizontal="$xl"
                    flexDirection="row"
                    alignItems="center"
                    justifyContent="space-between"
                    onPress={() => close(item.onPress)}
                    accessibilityRole="menuitem"
                    testID={`HoldMenuItem-${item.title}`}
                  >
                    <Text size="$label/xl" color="$primaryText">
                      {item.title}
                    </Text>
                    <Icon
                      type={item.icon}
                      customSize={[20, 20]}
                      color="$primaryText"
                    />
                  </Pressable>
                </Fragment>
              ))}
            </RNView>
          </>
        ) : null}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  dim: {
    backgroundColor: 'rgba(26, 24, 24, 0.12)',
  },
  dimDark: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  lifted: {
    position: 'absolute',
    justifyContent: 'center',
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.16)',
  },
  menuShadow: {
    position: 'absolute',
    borderRadius: MENU_RADIUS,
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.16)',
  },
});
