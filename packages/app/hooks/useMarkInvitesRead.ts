import { markInvitesRead, reportBackgroundFailure } from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import * as store from '@tloncorp/shared/store';
import { useEffect } from 'react';

import { startForegroundTimeout } from '../lib/foregroundTimeout';
import type { SectionedChatData } from './useFilteredChats';

const logger = createDevLogger('useMarkInvitesRead', false);

/**
 * Marks workspace invitations read once the list has shown one for a second,
 * with the app in the foreground. One the list's filter leaves out, or behind
 * a hidden list, stays unread.
 */
export function useMarkInvitesRead({
  displayData,
  isVisible,
}: {
  displayData: SectionedChatData;
  isVisible: boolean;
}) {
  // Names the invitations on show, so another one arriving starts again.
  const shownInvites = isVisible
    ? displayData
        .flatMap((section) => section.data)
        .filter((chat) => chat.type === 'group' && chat.group.haveInvite)
        .map((chat) => chat.id)
        .sort()
        .join()
    : '';
  useEffect(() => {
    if (!shownInvites) {
      return;
    }
    const timeout = startForegroundTimeout(1000, () => {
      store.syncQueue.add(
        'markInvitesRead',
        { priority: store.SyncPriority.Medium },
        async () => {
          // left unawaited so the queue thread isn't held for the backoff
          markInvitesRead().catch(
            reportBackgroundFailure(logger, 'mark invites read')
          );
        }
      );
    });
    return timeout.cancel;
  }, [shownInvites]);
}
