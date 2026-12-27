import { markInvitesRead, reportBackgroundFailure } from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import * as store from '@tloncorp/shared/store';
import { useEffect } from 'react';

import type { SectionedChatData } from './useFilteredChats';

const logger = createDevLogger('useMarkInvitesRead', false);

/**
 * Marks workspace invitations read once the list has shown one for a second.
 * One the list's filter leaves out, or behind a hidden list, stays unread.
 */
export function useMarkInvitesRead({
  displayData,
  isVisible,
}: {
  displayData: SectionedChatData;
  isVisible: boolean;
}) {
  const showsInvites =
    isVisible &&
    displayData.some((section) =>
      section.data.some((chat) => chat.type === 'group' && chat.isPending)
    );
  useEffect(() => {
    if (!showsInvites) {
      return;
    }
    const timeout = setTimeout(() => {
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
    }, 1000);
    return () => clearTimeout(timeout);
  }, [showsInvites]);
}
