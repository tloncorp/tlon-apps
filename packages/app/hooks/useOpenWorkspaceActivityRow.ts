import { StackActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as db from '@tloncorp/shared/db';
import type * as logic from '@tloncorp/shared/logic';
import { useCallback, useMemo } from 'react';

import { pushBucketEntry } from '../features/buckets/bucketEntryRoute';
import type { RootStackParamList } from '../navigation/types';
import {
  screenNameFromChannelId,
  useRootNavigation,
  useUsesRootStack,
} from '../navigation/utils';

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
        navigation.dispatch(
          pushBucketEntry(channel, { kind: 'folder', id: folderId })
        );
      },
      openFile: (channel: db.Channel, entryId: number) => {
        navigation.dispatch(
          pushBucketEntry(channel, { kind: 'file', id: entryId })
        );
      },
    }),
    [navigateToChannel, navigation]
  );
}

/**
 * Opens an activity row where it starts: a thread at its first new reply, a
 * channel at the row's first post, a Notes channel's note, or the folder a
 * row's files were added to. On the stack each opens as a new screen, so back
 * returns to the chat or list the row was tapped in.
 */
export function useOpenWorkspaceActivityRow() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const usesRootStack = useUsesRootStack();
  const { navigateToChannel, navigateToPost } = useRootNavigation();
  const { openFolder } = useOpenBucketEntry();
  return useCallback(
    async (row: logic.WorkspaceActivityRow, channel: db.Channel) => {
      const firstPostId = row.posts[0].id;
      const groupId = channel.groupId ?? undefined;
      if (row.kind === 'files') {
        const folderId = row.posts[0].parentId;
        openFolder(channel, folderId === null ? null : Number(folderId));
        return;
      }
      if (row.kind === 'notes' && channel.type === 'notes') {
        navigation.dispatch(
          StackActions.push('NotesDetail', {
            channelId: channel.id,
            groupId,
            noteId: Number(firstPostId),
          })
        );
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
        if (!usesRootStack) {
          navigateToPost(parent, { selectedPostId: firstPostId });
          return;
        }
        navigation.dispatch(
          StackActions.push('Post', {
            postId: parent.id,
            authorId: parent.authorId,
            channelId: parent.channelId,
            groupId: parent.groupId ?? undefined,
            selectedPostId: firstPostId,
          })
        );
        return;
      }
      // Replies from several threads open the channel at the first thread.
      const selectedPostId = row.posts[0].parentId ?? firstPostId;
      if (!usesRootStack) {
        navigateToChannel(channel, selectedPostId);
        return;
      }
      navigation.dispatch(
        StackActions.push(screenNameFromChannelId(channel.id), {
          channelId: channel.id,
          selectedPostId,
          groupId,
        })
      );
    },
    [navigateToChannel, navigateToPost, navigation, openFolder, usesRootStack]
  );
}
