import { requireNativeViewManager } from 'expo-modules-core';
import {
  type ReactNode,
  type Ref,
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { FILE_PREVIEW_ICON } from '@tloncorp/ui';
import {
  Image,
  type NativeSyntheticEvent,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { getConfig, getFontSize, getTokens, useTheme } from 'tamagui';

import {
  CHAT_IMAGE_MAX_WINDOW_HEIGHT_FRACTION,
  CHAT_REF_LIKE_MAX_WIDTH,
} from '../../../../constants';

import type { NativeCardPress } from './nativeCards';
import type { NativeMessageMenuSelection } from '../../ChatMessage/nativeMessageMenu';
import type { NativeRowPress } from './nativeRowPresses';
import type { NativeVoiceMemoScrub } from './nativeVoiceMemos';
import type {
  NativeMessageListHandle,
  NativeMessageListLayoutReport,
  NativeMessageListProps,
  NativeMessageListArrival,
  NativeMessageListVisibleRows,
} from './NativeMessageList.types';
import { nativeTextStyle } from './nativeTextStyle';

// Named as in the Tamagui theme.
type NativeTheme = {
  background: string;
  secondaryBackground: string;
  primaryText: string;
  secondaryText: string;
  tertiaryText: string;
  border: string;
  positiveActionText: string;
  positiveBackground: string;
  negativeActionText: string;
  activeBorder: string;
  positiveBorder: string;
  neutralUnreadDot: string;
  orange: string;
  orangeSoft: string;
};

/** Tamagui's SizableText at a size: the body font's `$true` by default. */
function sizableTextStyle(size: 'true' | 's' = 'true') {
  const body = getConfig().fonts.body;
  const key = `$${size}` as const;
  return {
    fontSize: Number(body.size[key] ?? body.size[size]),
    lineHeight: Number(body.lineHeight?.[key] ?? body.lineHeight?.[size]),
    letterSpacing: Number(body.letterSpacing?.[key] ?? 0),
    fontWeight: '400',
    fontFamily: null,
    trimTop: 0,
    trimBottom: 0,
  };
}

/**
 * The type ramp and tokens the rows are drawn with, taken from the design
 * system rather than copied into native code. Fixed for the app's lifetime.
 */
function buildNativeStyle() {
  const { space, radius, size } = getTokens();
  return {
    body: nativeTextStyle('$body'),
    labelS: nativeTextStyle('$label/s'),
    labelM: nativeTextStyle('$label/m'),
    labelL: nativeTextStyle('$label/l'),
    labelXl: nativeTextStyle('$label/xl'),
    label2xl: nativeTextStyle('$label/2xl'),
    label3xl: nativeTextStyle('$label/3xl'),
    monoM: nativeTextStyle('$mono/m'),
    emojiL: nativeTextStyle('$emoji/l'),
    sizableText: sizableTextStyle(),
    // Badge's text (BotBadge): SizableText at $s.
    badgeText: sizableTextStyle('s'),
    // UnreadDot: a $m circle.
    unreadDotSize: size.m.val,
    space: {
      xxs: space['2xs'].val,
      xs: space.xs.val,
      s: space.s.val,
      m: space.m.val,
      l: space.l.val,
      xl: space.xl.val,
      xxxxl: space['4xl'].val,
    },
    radius: {
      xxs: radius['2xs'].val,
      xs: radius.xs.val,
      s: radius.s.val,
      m: radius.m.val,
      l: radius.l.val,
      xl: radius.xl.val,
      xxl: radius['2xl'].val,
    },
    avatarSize: size['2xl'].val,
    smallAvatarSize: size.xl.val,
    // ReactionsDisplay's chips: $3xl tall, emoji at font size $s with
    // SizableEmoji's extra 4pt of line height.
    reactionHeight: size['3xl'].val,
    emojiFontSize: getFontSize('$s'),
    emojiLineHeight: getFontSize('$s') + 4,
    // Button.Frame's height (packages/ui/src/components/Button.tsx).
    buttonHeight: 56,
    // Icon's `$s` size draws at the `$l` size token.
    iconSize: size.l.val,
    refMaxWidth: CHAT_REF_LIKE_MAX_WIDTH,
    imageMaxWindowHeightFraction: CHAT_IMAGE_MAX_WINDOW_HEIGHT_FRACTION,
    fileIconUri: Image.resolveAssetSource(FILE_PREVIEW_ICON)?.uri ?? null,
    mediaScrim: getTokens().color.mediaScrim.val,
  };
}

type NativeProps = {
  // The view manager exposes scrollToEnd and scrollToKey on its ref.
  ref?: Ref<NativeMessageListHandle>;
  style: object;
  children?: ReactNode;
  rowsJson: string;
  avatarsJson: string;
  styleJson: string;
  theme: NativeTheme;
  topInset: number;
  bottomInset: number;
  keyboardOpenedOffset?: number;
  highlightKeys: string[];
  arrivals: NativeMessageListArrival[];
  scrollEnabled: boolean;
  followsEnd: boolean;
  rowTapsHandled: boolean;
  fontScale: number;
  voiceMemo?: NativeMessageListProps['voiceMemo'];
  onScrubVoiceMemo?: (
    event: NativeSyntheticEvent<NativeVoiceMemoScrub & { key: string }>
  ) => void;
  initialAnchor: NativeMessageListProps['initialAnchor'];
  onStartReached?: () => void;
  onEndReached?: () => void;
  onVisibleRowsChange?: (
    event: NativeSyntheticEvent<NativeMessageListVisibleRows>
  ) => void;
  onPressRow?: (event: NativeSyntheticEvent<{ key: string }>) => void;
  onPressCard?: (
    event: NativeSyntheticEvent<{
      key: string;
      card: number;
      control: NativeCardPress['control'];
      id: string;
    }>
  ) => void;
  onPressControl?: (
    event: NativeSyntheticEvent<{
      key: string;
      control: string;
      id: string;
      frame?: NativeRowPress['frame'];
    }>
  ) => void;
  onLongPressRow?: (
    event: NativeSyntheticEvent<{ key: string; kind: 'menu' | 'reactions' }>
  ) => void;
  onMenuSelect?: (
    event: NativeSyntheticEvent<NativeMessageMenuSelection & { key: string }>
  ) => void;
  onLayoutReport?: (
    event: NativeSyntheticEvent<NativeMessageListLayoutReport>
  ) => void;
};

const NativeView = requireNativeViewManager<NativeProps>(
  'TlonMessageList',
  'TlonMessageListView'
);

export const isNativeMessageListAvailable = true;

export const NativeMessageList = forwardRef<
  NativeMessageListHandle,
  NativeMessageListProps
>(function NativeMessageList(
  {
    rows,
    avatars,
    initialAnchor = null,
    topInset = 0,
    bottomInset = 0,
    keyboardOpenedOffset,
    highlightKeys = NO_KEYS,
    arrivals = NO_ARRIVALS,
    scrollEnabled = true,
    followsEnd = true,
    onStartReached,
    onEndReached,
    onVisibleRowsChange,
    onPressRow,
    onPressCard,
    onPressControl,
    onLongPressRow,
    onMenuSelect,
    onLayoutReport,
    voiceMemo = null,
    onScrubVoiceMemo,
    footer,
    contentBefore,
    hostedBlocks,
  },
  ref
) {
  const nativeRef = useRef<NativeMessageListHandle>(null);
  useImperativeHandle(
    ref,
    () => ({
      presentMenu: (postId, menu) =>
        nativeRef.current?.presentMenu(postId, menu) ?? Promise.resolve(false),
      scrollToEnd: (animated) =>
        nativeRef.current?.scrollToEnd(animated) ?? Promise.resolve(),
      jumpToNewest: () =>
        nativeRef.current?.jumpToNewest() ?? Promise.resolve(),
      holdForSend: (hold) =>
        nativeRef.current?.holdForSend(hold) ?? Promise.resolve(),
      scrollToKey: (key, position, animated) =>
        nativeRef.current?.scrollToKey(key, position, animated) ??
        Promise.resolve(false),
    }),
    []
  );

  const rowsJson = useMemo(() => JSON.stringify(rows), [rows]);
  const avatarsJson = useMemo(() => JSON.stringify(avatars ?? {}), [avatars]);
  const styleJson = useMemo(() => JSON.stringify(buildNativeStyle()), []);
  // Text grows with the reader's text size, as React Native's does.
  const { fontScale } = useWindowDimensions();

  const tamaguiTheme = useTheme();
  const theme = useMemo<NativeTheme>(
    () => ({
      background: tamaguiTheme.background.val,
      secondaryBackground: tamaguiTheme.secondaryBackground.val,
      primaryText: tamaguiTheme.primaryText.val,
      secondaryText: tamaguiTheme.secondaryText.val,
      tertiaryText: tamaguiTheme.tertiaryText.val,
      border: tamaguiTheme.border.val,
      positiveActionText: tamaguiTheme.positiveActionText.val,
      positiveBackground: tamaguiTheme.positiveBackground.val,
      negativeActionText: tamaguiTheme.negativeActionText.val,
      activeBorder: tamaguiTheme.activeBorder.val,
      positiveBorder: tamaguiTheme.positiveBorder.val,
      neutralUnreadDot: tamaguiTheme.neutralUnreadDot.val,
      orange: tamaguiTheme.orange.val,
      orangeSoft: tamaguiTheme.orangeSoft.val,
    }),
    [tamaguiTheme]
  );

  return (
    <NativeView
      ref={nativeRef}
      style={styles.list}
      rowsJson={rowsJson}
      avatarsJson={avatarsJson}
      styleJson={styleJson}
      theme={theme}
      topInset={topInset}
      bottomInset={bottomInset}
      keyboardOpenedOffset={keyboardOpenedOffset}
      highlightKeys={highlightKeys}
      arrivals={arrivals}
      scrollEnabled={scrollEnabled}
      followsEnd={followsEnd}
      // A pressable message keeps the keyboard up when tapped; otherwise a
      // tap on the list puts it away (keyboardShouldPersistTaps "handled").
      rowTapsHandled={onPressRow != null}
      fontScale={fontScale}
      voiceMemo={voiceMemo}
      onScrubVoiceMemo={
        onScrubVoiceMemo &&
        ((event) => {
          const { phase, fraction, id } = event.nativeEvent;
          onScrubVoiceMemo({ phase, fraction, id });
        })
      }
      initialAnchor={initialAnchor}
      onStartReached={onStartReached}
      onEndReached={onEndReached}
      onVisibleRowsChange={
        onVisibleRowsChange &&
        ((event) => onVisibleRowsChange(event.nativeEvent))
      }
      onPressRow={onPressRow && ((event) => onPressRow(event.nativeEvent.key))}
      onPressCard={
        onPressCard &&
        ((event) => {
          const { key, card, control, id } = event.nativeEvent;
          onPressCard({ postId: key, card, control, id });
        })
      }
      onPressControl={
        onPressControl &&
        ((event) => {
          const { key, control, id, frame } = event.nativeEvent;
          onPressControl({
            postId: key,
            control: control as NativeRowPress['control'],
            id,
            frame,
          });
        })
      }
      onLongPressRow={
        onLongPressRow &&
        ((event) =>
          onLongPressRow(event.nativeEvent.key, event.nativeEvent.kind))
      }
      onMenuSelect={
        onMenuSelect &&
        ((event) => {
          const { key, ...selection } = event.nativeEvent;
          onMenuSelect(key, selection);
        })
      }
      onLayoutReport={
        onLayoutReport && ((event) => onLayoutReport(event.nativeEvent))
      }
    >
      {[...(contentBefore ?? [])].flatMap(([key, content]) =>
        (
          [
            ['NativeMessageListAbove', content.aboveDivider],
            ['NativeMessageListBefore', content.beforeMessage],
          ] as const
        ).map(([place, element]) =>
          element == null ? null : (
            // The list places it in the space its row keeps for it.
            <View
              key={`${place}:${key}`}
              collapsable={false}
              testID={`${place}:${key}`}
              // Padded as Scroller's content container pads its rows.
              style={[
                styles.footer,
                { paddingHorizontal: getTokens().space.m.val },
              ]}
            >
              {element}
            </View>
          )
        )
      )}
      {[...(hostedBlocks ?? [])].map(([key, element]) => (
        // The list places it in its row's block; padded to the message's
        // content column, as BlockRenderer's wrapper sits in it.
        <View
          key={key}
          collapsable={false}
          testID={`NativeMessageListBlock:${key}`}
          style={[
            styles.footer,
            {
              paddingLeft:
                getTokens().space.m.val + getTokens().space['4xl'].val,
              paddingRight: getTokens().space.m.val + getTokens().space.l.val,
            },
          ]}
        >
          {element}
        </View>
      ))}
      {footer != null ? (
        // The list places it after its last row; Yoga sizes it here.
        <View collapsable={false} style={styles.footer}>
          {footer}
        </View>
      ) : null}
    </NativeView>
  );
});

const NO_KEYS: string[] = [];
const NO_ARRIVALS: NativeMessageListArrival[] = [];

const styles = StyleSheet.create({
  list: { flex: 1 },
  footer: { position: 'absolute', top: 0, left: 0, right: 0 },
});
