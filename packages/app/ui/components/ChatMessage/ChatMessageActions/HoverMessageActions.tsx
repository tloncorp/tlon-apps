import { useMutableCallback } from '@tloncorp/shared/logic';
import { useChannel } from '@tloncorp/shared/store';
import { Pressable } from '@tloncorp/ui';
import {
  type MouseEvent,
  type ReactElement,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Popover, XStack, YStack, isWeb } from 'tamagui';

import {
  type DesktopMenuPosition,
  desktopMenuPosition,
  useDesktopMenu,
} from '../../../../platform/desktopMenu';
import { labelPopover } from '../../useDialogFocus';
import { useNativeMessageMenu } from '../nativeMessageMenu';
import { EmojiToolbar } from './EmojiToolbar';
import MessageActions, { useMessagePermissions } from './MessageActions';
import type { ChatMessageActionsProps } from './types';

type MenuProps = Omit<
  ChatMessageActionsProps,
  'postActionIds' | 'postRef' | 'width' | 'height'
>;

export function useMessageMenu(enabled: boolean) {
  const [menu, setMenu] = useState<boolean | DesktopMenuPosition>(false);
  const handleContextMenu = useCallback((event: MouseEvent<HTMLElement>) => {
    const position = desktopMenuPosition(event.nativeEvent);
    if (!position || event.defaultPrevented) return;
    // Keep the webview's editing, selection, link and media menus.
    const target = event.target;
    const selection = window.getSelection();
    if (
      !(target instanceof Element) ||
      !event.currentTarget.contains(target) ||
      target.closest(
        'a, input, textarea, [contenteditable], img, video, audio'
      ) ||
      (selection &&
        !selection.isCollapsed &&
        selection.getRangeAt(0).intersectsNode(target))
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setMenu(position);
  }, []);
  return {
    menu,
    setMenu,
    onContextMenu: isWeb && enabled ? handleContextMenu : undefined,
  };
}

export function HoverMessageActions({
  open,
  onOpenChange,
  trigger,
  hovered,
  label,
  ...props
}: MenuProps & {
  open: boolean | DesktopMenuPosition;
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
    // A native menu leaves the trigger, and the focus, where they were.
    wasOpen.current = open === true;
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
      ) : typeof open === 'object' ? (
        <DesktopMessageMenu
          {...props}
          position={open}
          onFallback={() => onOpenChange(true)}
        />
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

function DesktopMessageMenu({
  position,
  onFallback,
  ...props
}: MenuProps & {
  position: DesktopMenuPosition;
  onFallback: () => void;
}) {
  const { data: channel, isLoading } = useChannel({ id: props.post.channelId });
  const { canWrite, postActionIds } = useMessagePermissions(channel);
  const { actions, reactions, moreReactionsToken, onSelect } =
    useNativeMessageMenu({
      ...props,
      postActionIds,
      canReact: canWrite,
    });
  const select = useMutableCallback(onSelect);
  const groups = [false, true].map((destructive) => ({
    actions: actions
      .filter((action) => !!action.destructive === destructive)
      .map(({ id, title, token }) => ({
        title,
        action: () => select({ kind: 'action', value: id, token }),
      })),
  }));
  const quickReactions = reactions.map(({ value, selected, token }) => ({
    title: value,
    selected,
    action: () => select({ kind: 'reaction', value, token }),
  }));
  const more =
    moreReactionsToken && props.onShowEmojiPicker
      ? [
          {
            title: 'More reactions…',
            action: () =>
              select({
                kind: 'moreReactions',
                value: '',
                token: moreReactionsToken,
              }),
          },
        ]
      : [];
  const reactionMenu = canWrite
    ? [
        {
          title: 'React',
          submenu: [{ actions: quickReactions }, { actions: more }],
        },
      ]
    : [];
  useDesktopMenu(
    isLoading ? undefined : position,
    [{ actions: reactionMenu }, ...groups],
    (shown) => (shown ? props.onDismiss() : onFallback())
  );
  return null;
}
