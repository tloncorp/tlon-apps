import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as db from '@tloncorp/shared/db';
import type * as logic from '@tloncorp/shared/logic';
import { useCallback, useMemo } from 'react';

import type { RootStackParamList } from '../navigation/types';
import { useRootNavigation } from '../navigation/utils';

/**
 * Opens a Bucket's folder, or the Bucket itself for its top level, or a file
 * in the file viewer.
 */
export function useOpenBucketEntry() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { navigateToChannel } = useRootNavigation();
  return useMemo(
    () => ({
      openFolder: (channel: db.Channel, folderId: number | null) => {
        if (folderId === null) {
          navigateToChannel(channel);
          return;
        }
        navigation.navigate('BucketFolder', {
          channelId: channel.id,
          folderId,
          groupId: channel.groupId ?? undefined,
        });
      },
      openFile: (channel: db.Channel, entryId: number) => {
        navigation.navigate('BucketFile', {
          channelId: channel.id,
          entryId,
          groupId: channel.groupId ?? undefined,
        });
      },
    }),
    [navigateToChannel, navigation]
  );
}

/**
 * Opens an activity row where it starts: a thread at its first new reply, a
 * channel at the row's first post, a Notes channel's note, or the folder a
 * row's files were added to.
 */
export function useOpenWorkspaceActivityRow() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { navigateToChannel, navigateToPost } = useRootNavigation();
  const { openFolder } = useOpenBucketEntry();
  return useCallback(
    async (row: logic.WorkspaceActivityRow, channel: db.Channel) => {
      const firstPostId = row.posts[0].id;
      if (row.kind === 'files') {
        const folderId = row.posts[0].parentId;
        openFolder(channel, folderId === null ? null : Number(folderId));
        return;
      }
      if (row.kind === 'notes' && channel.type === 'notes') {
        navigation.navigate('NotesDetail', {
          channelId: channel.id,
          noteId: Number(firstPostId),
        });
        return;
      }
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
    [navigateToChannel, navigateToPost, navigation, openFolder]
  );
}
