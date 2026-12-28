import { useChannel } from '@tloncorp/shared/store';
import { Pressable } from '@tloncorp/ui';
import { useLayoutEffect, useRef, type ReactElement } from 'react';
import { Popover, XStack, YStack, isWeb } from 'tamagui';

import { labelPopover } from '../../useDialogFocus';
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
  hovered,
  label,
  ...props
}: MenuProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
  hovered: boolean;
  label: string;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    // The lazy popover swaps out the trigger while open. Restore focus to
    // its replacement on dismissal unless the user has already moved on.
    if (wasOpen.current && !open && document.activeElement === document.body) {
      anchor.current
        ?.querySelector<HTMLElement>('[role="button"]')
        ?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  return (
    <div
      ref={anchor}
      className={hovered || open ? undefined : 'post-actions-resting'}
    >
      {!open ? (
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
      ) : (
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
            ref={labelPopover(label)}
            testID="ChatMessageActions"
          >
            <MenuContent {...props} />
          </Popover.Content>
        </Popover>
      )}
    </div>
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
