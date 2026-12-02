import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { type IconType, useToast } from '@tloncorp/ui';
import { useCallback, useMemo } from 'react';

import { useIsAdmin } from '../ui/utils/channelUtils';
import { useCurrentUserId } from './useCurrentUser';
import { useProjectMainChat } from './useProjectWorkspace';

interface ProjectPinAction {
  id: 'pin' | 'unpin' | 'moveToFront' | 'setMainChat';
  title: string;
  icon: IconType;
  action: () => void;
}

/**
 * What an admin can do about a channel's place in its workspace: its pins,
 * and which chat the workspace opens on. Empty for anyone else.
 */
export function useProjectPinActions({
  channel,
  group,
}: {
  channel: db.Channel;
  group: db.Group | null | undefined;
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
            action: () => run(store.setMainChat(groupId, channelId)),
          },
        ]
      : [];
    if (pinIndex < 0) {
      return [
        {
          id: 'pin',
          title: 'Pin to main chat',
          icon: 'Pin',
          action: () => run(store.pinChannelToProject(groupId, channelId)),
        },
        ...setMain,
      ];
    }
    const unpin: ProjectPinAction = {
      id: 'unpin',
      title: 'Unpin from main chat',
      icon: 'Pin',
      action: () => run(store.unpinChannelFromProject(groupId, channelId)),
    };
    return pinIndex === 0
      ? [unpin, ...setMain]
      : [
          {
            id: 'moveToFront',
            title: 'Move to front',
            icon: 'ChevronLeft',
            action: () => run(store.moveProjectPinToFront(groupId, channelId)),
          },
          unpin,
          ...setMain,
        ];
  }, [canPin, channelId, groupId, isChat, pinIndex, run]);
}
