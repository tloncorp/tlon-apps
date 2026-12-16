import { requireNativeViewManager } from 'expo-modules-core';
import { PropsWithChildren, useContext } from 'react';
import { StyleSheet, ViewProps } from 'react-native';

import { ActiveDmReply } from './useDmReplyPreview';

const NativeConversationViewport = requireNativeViewManager<
  ViewProps & {
    anchorToEnd: boolean;
    newestRowKey: string | null;
    streamingAboveEnd: boolean;
  }
>('TlonScrollEdgeEffect', 'ConversationViewport');

export function ConversationViewport({
  children,
  anchorToEnd,
  newestRowKey,
}: PropsWithChildren<{ anchorToEnd: boolean; newestRowKey: string | null }>) {
  const streamingAboveEnd = useContext(ActiveDmReply) !== null;
  return (
    <NativeConversationViewport
      style={styles.viewport}
      anchorToEnd={anchorToEnd}
      newestRowKey={newestRowKey}
      streamingAboveEnd={streamingAboveEnd}
    >
      {children}
    </NativeConversationViewport>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1, minHeight: 0, minWidth: 0 },
});
