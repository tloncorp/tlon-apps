import * as api from '@tloncorp/api';

import * as db from '../db';
import { createDevLogger } from '../debug';
import * as logic from '../logic';
import { updateWorkspaceConfig } from './groupActions';
import {
  loadWorkspaceActivity,
  workspaceActivitySince,
} from './workspaceActivity';

const logger = createDevLogger('projectWorkspaceActions', false);

/** Open the workspace on this chat. Admins only; the ship enforces it. */
export async function setMainChat(groupId: string, channelId: string) {
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withMainChat(config, channelId),
    { shouldThrow: true }
  );
}

export async function pinChannelToProject(groupId: string, channelId: string) {
  const group = await db.getGroup({
    id: groupId,
    // Pins for channels this admin hasn't joined still count and are kept.
    includeUnjoinedChannels: true,
  });
  const channelIds = new Set(group?.channels?.map((channel) => channel.id));
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withProjectPin(config, channelId, channelIds),
    { shouldThrow: true }
  );
}

export async function unpinChannelFromProject(
  groupId: string,
  channelId: string
) {
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withoutProjectPin(config, channelId),
    { shouldThrow: true }
  );
}

/** Pins these channels, in this order, after the ones already pinned. */
export async function pinChannelsToProject(
  groupId: string,
  channelIds: readonly string[]
) {
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withProjectPins(config, channelIds),
    { shouldThrow: true }
  );
}

export async function moveProjectPinToFront(
  groupId: string,
  channelId: string
) {
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withProjectPinFirst(config, channelId),
    { shouldThrow: true }
  );
}

/**
 * Reads what a workspace's main chat summarizes: each channel, or thread, an
 * unread line there covers, up to the newest post the line holds, so posts
 * that came after it stay unread. Called when the main chat is read, where
 * the lines stand in for those posts.
 *
 * Nothing is written locally first: only the ship knows what stays unread
 * after a read up to a time, and its activity update refreshes the counts.
 */
export async function markWorkspaceActivityLinesRead({
  groupId,
  mainChatId,
}: {
  groupId: string;
  mainChatId: string;
}) {
  const [rows, unreads] = await Promise.all([
    loadWorkspaceActivity({
      groupId,
      since: workspaceActivitySince(),
      currentUserId: api.getCurrentUserId(),
    }),
    db.getWorkspaceUnreads({ groupId }),
  ]);
  const lines = logic.getUnreadWorkspaceActivityLines(rows, {
    now: Date.now(),
    mainChatId,
    unreads,
  });
  const reads = logic.workspaceActivityLineReads(lines);
  if (!reads.length) {
    return;
  }
  const results = await Promise.allSettled(
    reads.map(async ({ channelId, parentId, upTo }) => {
      const channel = await db.getChannel({ id: channelId });
      if (!channel) {
        return;
      }
      if (!parentId) {
        await api.readChannel({
          channelId,
          channelType: channel.type,
          groupId,
          upTo,
        });
        return;
      }
      const parentPost = await db.getPost({ postId: parentId });
      if (!parentPost) {
        return;
      }
      await api.readThread({ parentPost, channel, upTo });
    })
  );
  const failed = results.filter((result) => result.status === 'rejected');
  if (failed.length) {
    logger.trackError('Failed to read workspace activity lines', {
      groupId,
      failed: failed.length,
      of: reads.length,
      error: String((failed[0] as PromiseRejectedResult).reason),
    });
  }
}
