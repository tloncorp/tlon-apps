import { useChannel } from '@tloncorp/shared/store';
import { Pressable } from '@tloncorp/ui';
import type { ReactElement } from 'react';
import { Popover, XStack, YStack, isWeb } from 'tamagui';

import { EmojiToolbar } from './EmojiToolbar';
import MessageActions, { useMessagePermissions } from './MessageActions';
import type { ChatMessageActionsProps } from './types';

type MenuProps = Omit<
  ChatMessageActionsProps,
  'postActionIds' | 'postRef' | 'width' | 'height'
>;

export function HoverMessageActions({
  open,
  onOpenChange,
  trigger,
  ...props
}: MenuProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
}) {
  // Moving the pointer across the list should only mount the button.
  if (!open) {
    return (
      <Pressable
        asChild
        role="button"
        aria-haspopup="dialog"
        aria-expanded={false}
        onPress={(event) => {
          event.stopPropagation();
          onOpenChange(true);
        }}
      >
        {trigger}
      </Pressable>
    );
  }
  return (
    <Popover
      open
      onOpenChange={(next) => {
        if (!next) props.onDismiss();
      }}
      placement="top-end"
      allowFlip
      // Flipping alone cannot fit a tall menu above or below a centered post.
      stayInFrame={
        isWeb ? { mainAxis: true, crossAxis: true, padding: 10 } : true
      }
      offset={-12}
    >
      <Popover.Trigger asChild role="button" aria-expanded>
        {trigger}
      </Popover.Trigger>
      <Popover.Content
        elevate
        zIndex={1000000}
        position="relative"
        borderColor="$border"
        borderWidth={1}
        padding={1}
        testID="ChatMessageActions"
      >
        <MenuContent {...props} />
      </Popover.Content>
    </Popover>
  );
}

function MenuContent({
  post,
  onDismiss,
  onShowEmojiPicker,
  ...actions
}: MenuProps) {
  // Activity previews can provide a channel without its writer roles.
  const { data: channel } = useChannel({ id: post.channelId });
  const { canWrite, postActionIds } = useMessagePermissions(channel);
  return (
    <YStack gap="$xs">
      {canWrite && (
        <XStack justifyContent="center">
          <EmojiToolbar
            post={post}
            onDismiss={onDismiss}
            openExternalSheet={onShowEmojiPicker}
          />
        </XStack>
      )}
      <MessageActions
        {...actions}
        post={post}
        postActionIds={postActionIds}
        dismiss={onDismiss}
      />
    </YStack>
  );
}
