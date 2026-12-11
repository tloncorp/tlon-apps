import { requireNativeViewManager } from 'expo-modules-core';
import { useMemo } from 'react';
import { NativeSyntheticEvent, StyleSheet, ViewProps } from 'react-native';

import { useContactIndex } from '../../contexts/appDataContext';
import { useChannelContext } from '../../contexts/channel';
import { useIsScreenReaderEnabled } from '../../hooks/useIsScreenReaderEnabled';
import {
  MessageMenuActionDescriptor,
  useMessagePermissions,
} from './ChatMessageActions/MessageActions';
import { MessageContextMenuProps } from './MessageContextMenu.types';
import {
  type NativeMessageMenuReaction,
  type NativeMessageMenuSelection,
  useNativeMessageMenu,
} from './nativeMessageMenu';

interface NativeMessageContextMenuProps extends ViewProps {
  actions: MessageMenuActionDescriptor[];
  reactions: NativeMessageMenuReaction[];
  moreReactionsToken?: string;
  presentationKey: string;
  alignment: 'leading' | 'trailing';
  previewBackgroundColor: string;
  menuBackgroundColor: string;
  menuForegroundColor: string;
  menuDestructiveColor: string;
  onSelect: (event: NativeSyntheticEvent<NativeMessageMenuSelection>) => void;
}

const NativeMessageContextMenu =
  requireNativeViewManager<NativeMessageContextMenuProps>(
    'TlonMessageContextMenu'
  );

export function MessageContextMenu(props: MessageContextMenuProps) {
  const isScreenReaderEnabled = useIsScreenReaderEnabled();
  if (!props.enabled || isScreenReaderEnabled) {
    return props.children(false);
  }

  return <EnabledMessageContextMenu {...props} />;
}

function EnabledMessageContextMenu({
  children,
  previewKey,
  post,
  onReply,
  onEdit,
  onViewReactions,
  onViewBotRun,
  onShowEmojiPicker,
}: MessageContextMenuProps) {
  const channel = useChannelContext();
  const { canWrite: canReact, postActionIds } = useMessagePermissions(channel);
  const contactIndex = useContactIndex();
  const {
    actions,
    contentKey,
    reactions,
    moreReactionsToken,
    alignment,
    previewBackgroundColor,
    menuBackgroundColor,
    menuForegroundColor,
    menuDestructiveColor,
    onSelect,
  } = useNativeMessageMenu({
    post,
    postActionIds,
    canReact,
    onReply,
    onEdit,
    onViewReactions,
    onViewBotRun,
    onShowEmojiPicker,
  });
  const contactPresentationKey = useMemo(
    () =>
      [post.authorId, ...(post.replyContactIds ?? [])].map((contactId) => {
        const contact = contactIndex?.[contactId];
        return [contactId, contact?.nickname, contact?.avatarImage];
      }),
    [contactIndex, post.authorId, post.replyContactIds]
  );
  const presentationKey = JSON.stringify([
    previewKey,
    contentKey,
    actions,
    post.reactions,
    reactions,
    moreReactionsToken,
    alignment,
    previewBackgroundColor,
    menuBackgroundColor,
    menuForegroundColor,
    menuDestructiveColor,
    contactPresentationKey,
  ]);

  return (
    <NativeMessageContextMenu
      actions={actions}
      reactions={reactions}
      moreReactionsToken={moreReactionsToken}
      presentationKey={presentationKey}
      alignment={alignment}
      previewBackgroundColor={previewBackgroundColor}
      menuBackgroundColor={menuBackgroundColor}
      menuForegroundColor={menuForegroundColor}
      menuDestructiveColor={menuDestructiveColor}
      onSelect={(event) => onSelect(event.nativeEvent)}
      style={styles.host}
    >
      {children(true)}
    </NativeMessageContextMenu>
  );
}

const styles = StyleSheet.create({
  host: {
    alignSelf: 'stretch',
  },
});
