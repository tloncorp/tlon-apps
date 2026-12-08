import * as db from '@tloncorp/shared/db';
import type * as logic from '@tloncorp/shared/logic';
import { useCallback } from 'react';

import { useRootNavigation } from '../navigation/utils';

/**
 * Opens an activity row where it starts: a thread at its first new reply, or
 * a channel at the row's first post.
 */
export function useOpenWorkspaceActivityRow() {
  const { navigateToChannel, navigateToPost } = useRootNavigation();
  return useCallback(
    async (row: logic.WorkspaceActivityRow, channel: db.Channel) => {
      const firstPostId = row.posts[0].id;
      if (row.parentId) {
        const parent = await db.getPost({ postId: row.parentId });
        if (parent) {
          navigateToPost(parent, { selectedPostId: firstPostId });
          return;
        }
        navigateToChannel(channel, row.parentId);
        return;
      }
      navigateToChannel(channel, firstPostId);
    },
    [navigateToChannel, navigateToPost]
  );
}
