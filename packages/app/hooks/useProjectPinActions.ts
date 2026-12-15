import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { type IconType, useToast } from '@tloncorp/ui';
import { useCallback, useMemo } from 'react';

import { useIsAdmin } from '../ui/utils/channelUtils';
import { useCurrentUserId } from './useCurrentUser';
import { useProjectMainChat } from './useProjectWorkspace';

interface ProjectPinAction {
  id: 'pin' | 'unpin' | 'removeFromBar' | 'moveToFront' | 'setMainChat';
  title: string;
  icon: IconType;
  systemImage: string;
  action: () => void;
}

/**
 * What an admin can do about a channel's place in its workspace: its pins,
 * and which chat the workspace opens on. Empty for anyone else.
 */
export function useProjectPinActions({
  channel,
  group,
  barChannelIds,
}: {
  channel: db.Channel;
  group: db.Group | null | undefined;
  /** The main chat's bar, when the channel is held there. */
  barChannelIds?: readonly string[];
}): ProjectPinAction[] {
  const showToast = useToast();
  const currentUserId = useCurrentUserId();
  const mainChatId = useProjectMainChat(group)?.id;
  const isAdmin = useIsAdmin(group?.id ?? '', currentUserId);
  const groupId = group?.id;
  const channelId = channel.id;
  const canPin =
    isAdmin &&
    !!mainChatId &&
    channel.groupId === groupId &&
    channelId !== mainChatId;
  const pinIndex = useMemo(
    () =>
      logic
        .getProjectPinnedChannels(group)
        .findIndex((pinned) => pinned.id === channelId),
    [channelId, group]
  );

  const run = useCallback(
    (write: Promise<void>) => {
      write.catch((error) => {
        showToast({
          message:
            error instanceof logic.ProjectPinLimitError
              ? error.message
              : 'Could not change the workspace.',
        });
      });
    },
    [showToast]
  );

  const isChat = channel.type === 'chat';

  return useMemo(() => {
    if (!canPin || !groupId) {
      return [];
    }
    const setMain: ProjectPinAction[] = isChat
      ? [
          {
            id: 'setMainChat',
            title: 'Set as main chat',
            icon: 'Home',
            systemImage: 'house',
            action: () => run(store.setMainChat(groupId, channelId)),
          },
        ]
      : [];
    if (pinIndex < 0) {
      // A channel the app put on the bar is taken off by pinning the rest of
      // what the bar shows. The last one stays: with no pins at all, the app
      // would pick it again.
      const others = barChannelIds?.filter((id) => id !== channelId) ?? [];
      const removeFromBar: ProjectPinAction[] =
        barChannelIds?.includes(channelId) && others.length > 0
          ? [
              {
                id: 'removeFromBar',
                title: 'Remove from main chat',
                icon: 'Close',
                systemImage: 'xmark',
                action: () => run(store.pinChannelsToProject(groupId, others)),
              },
            ]
          : [];
      return [
        ...removeFromBar,
        {
          id: 'pin',
          title: 'Pin to main chat',
          icon: 'Pin',
          systemImage: 'pin',
          action: () => run(store.pinChannelToProject(groupId, channelId)),
        },
        ...setMain,
      ];
    }
    const unpin: ProjectPinAction = {
      id: 'unpin',
      title: 'Unpin from main chat',
      icon: 'Pin',
      systemImage: 'pin.slash',
      action: () => run(store.unpinChannelFromProject(groupId, channelId)),
    };
    return pinIndex === 0
      ? [unpin, ...setMain]
      : [
          {
            id: 'moveToFront',
            title: 'Move to front',
            icon: 'ChevronLeft',
            systemImage: 'arrow.left.to.line',
            action: () => run(store.moveProjectPinToFront(groupId, channelId)),
          },
          unpin,
          ...setMain,
        ];
  }, [barChannelIds, canPin, channelId, groupId, isChat, pinIndex, run]);
}
