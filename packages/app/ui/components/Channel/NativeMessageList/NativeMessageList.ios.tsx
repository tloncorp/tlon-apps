import { requireNativeViewManager } from 'expo-modules-core';
import {
  type Ref,
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { type NativeSyntheticEvent, StyleSheet } from 'react-native';
import { useTheme } from 'tamagui';

import type {
  NativeMessageListHandle,
  NativeMessageListLayoutReport,
  NativeMessageListProps,
  NativeMessageListVisibleRows,
} from './NativeMessageList.types';

type NativeTheme = {
  background: string;
  text: string;
  secondaryText: string;
  border: string;
  positive: string;
  positiveText: string;
  link: string;
  secondaryBackground: string;
};

type NativeProps = {
  // The view manager exposes scrollToEnd and scrollToKey on its ref.
  ref?: Ref<NativeMessageListHandle>;
  style: object;
  rowsJson: string;
  theme: NativeTheme;
  topInset: number;
  bottomInset: number;
  initialAnchor: NativeMessageListProps['initialAnchor'];
  onStartReached?: () => void;
  onEndReached?: () => void;
  onVisibleRowsChange?: (
    event: NativeSyntheticEvent<NativeMessageListVisibleRows>
  ) => void;
  onPressRow?: (event: NativeSyntheticEvent<{ key: string }>) => void;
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
    initialAnchor = null,
    topInset = 0,
    bottomInset = 0,
    onStartReached,
    onEndReached,
    onVisibleRowsChange,
    onPressRow,
    onLayoutReport,
  },
  ref
) {
  const nativeRef = useRef<NativeMessageListHandle>(null);
  useImperativeHandle(
    ref,
    () => ({
      scrollToEnd: (animated) =>
        nativeRef.current?.scrollToEnd(animated) ?? Promise.resolve(),
      scrollToKey: (key, position, animated) =>
        nativeRef.current?.scrollToKey(key, position, animated) ??
        Promise.resolve(false),
      runScrollBenchmark: (speed, durationMs) => {
        if (!nativeRef.current) {
          return Promise.reject(new Error('Native message list not mounted'));
        }
        return nativeRef.current.runScrollBenchmark(speed, durationMs);
      },
    }),
    []
  );

  const rowsJson = useMemo(() => JSON.stringify(rows), [rows]);

  const tamaguiTheme = useTheme();
  const theme = useMemo<NativeTheme>(
    () => ({
      background: tamaguiTheme.background.val,
      text: tamaguiTheme.primaryText.val,
      secondaryText: tamaguiTheme.secondaryText.val,
      border: tamaguiTheme.border.val,
      positive: tamaguiTheme.positiveActionText.val,
      positiveText: tamaguiTheme.background.val,
      link: tamaguiTheme.positiveActionText.val,
      secondaryBackground: tamaguiTheme.secondaryBackground.val,
    }),
    [tamaguiTheme]
  );

  return (
    <NativeView
      ref={nativeRef}
      style={styles.list}
      rowsJson={rowsJson}
      theme={theme}
      topInset={topInset}
      bottomInset={bottomInset}
      initialAnchor={initialAnchor}
      onStartReached={onStartReached}
      onEndReached={onEndReached}
      onVisibleRowsChange={
        onVisibleRowsChange &&
        ((event) => onVisibleRowsChange(event.nativeEvent))
      }
      onPressRow={onPressRow && ((event) => onPressRow(event.nativeEvent.key))}
      onLayoutReport={
        onLayoutReport && ((event) => onLayoutReport(event.nativeEvent))
      }
    />
  );
});

const styles = StyleSheet.create({
  list: { flex: 1 },
});
