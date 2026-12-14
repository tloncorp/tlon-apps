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
        // A reply can be stored before its parent. The post screen loads a
        // missing parent itself, and group channels need no author for that.
        const parent = (await db.getPost({ postId: row.parentId })) ?? {
          id: row.parentId,
          authorId: '',
          channelId: channel.id,
          groupId: channel.groupId,
        };
        navigateToPost(parent, { selectedPostId: firstPostId });
        return;
      }
      // Replies from several threads open the channel at the first thread.
      navigateToChannel(channel, row.posts[0].parentId ?? firstPostId);
    },
    [navigateToChannel, navigateToPost]
  );
}
