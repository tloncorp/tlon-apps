import { StackActions } from '@react-navigation/native';
import type * as db from '@tloncorp/shared/db';

/** Opens a Bucket's folder, or a file in the file viewer, as a new screen. */
export function pushBucketEntry(
  channel: Pick<db.Channel, 'id' | 'groupId'>,
  entry: { kind: 'file' | 'folder'; id: number }
) {
  const groupId = channel.groupId ?? undefined;
  return entry.kind === 'folder'
    ? StackActions.push('BucketFolder', {
        channelId: channel.id,
        folderId: entry.id,
        groupId,
      })
    : StackActions.push('BucketFile', {
        channelId: channel.id,
        entryId: entry.id,
        groupId,
      });
}
