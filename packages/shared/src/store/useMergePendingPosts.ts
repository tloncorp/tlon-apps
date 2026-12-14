import * as db from '../db';

/**
 * Pending posts aren't assigned sequence numbers, so we need to weave them into the existing posts
 * we want to display based on what we do have (sentAt)
 *
 * @param newPosts An array of posts that have come in since we started querying
 * @param pendingPosts An array of all pending posts for the channel, sorted newest first.
 * @param existingPosts A contiguous sequence of confirmed posts, sorted newest first.
 * @param deletedPosts A map of post IDs to a boolean indicating if the post has been deleted.
 * @param hasNewest A boolean indicating if existingPosts represents the newest available messages.
 * @param filterDeleted A boolean indicating if deleted posts should be filtered out.
 * @returns A single array of posts, sorted newest first, with relevant pending posts woven in.
 */
export const mergePendingPosts = ({
  newPosts,
  pendingPosts,
  existingPosts,
  deletedPosts,
  hasNewest,
  filterDeleted = false,
}: {
  newPosts: db.Post[];
  pendingPosts: db.Post[];
  existingPosts: db.Post[];
  deletedPosts: Record<string, boolean>;
  hasNewest: boolean;
  filterDeleted?: boolean;
}): db.Post[] => {
  // Deleted rows can lose their author. Every overlay must match by
  // channel and send time even when the two copies have different ids.
  const mergeKey = (post: db.Post) => `${post.channelId}:${post.sentAt}`;
  let hasStubs = false;
  const deletedPostKeys = new Set<string>();
  const deletedPostIds = new Set<string>();
  for (const posts of [newPosts, pendingPosts, existingPosts]) {
    for (const post of posts) {
      if (post.isSequenceStub) hasStubs = true;
      if (post.isDeleted || deletedPosts[post.id]) {
        deletedPostIds.add(post.id);
        deletedPostKeys.add(mergeKey(post));
      }
    }
  }
  const hasDeletedOverlay = (post: db.Post) =>
    deletedPostIds.has(post.id) || deletedPostKeys.has(mergeKey(post));

  // Drop **truly local-only** rows the user has locally cleared. The send
  // either failed outright or was never acknowledged by the server, so the
  // row can vanish immediately. Rows that are already server-acknowledged
  // (`deliveryStatus: 'sent'`) but still waiting on their sequenced
  // `addPost` event (`sequenceNum === 0`) — i.e., the `markPostSent`
  // catch-up window — must NOT be dropped; they fall through and get an
  // isDeleted tombstone overlay synthesized below. `needs_verification`
  // rows also may have reached the server, so keep them visible too.
  //
  // `sequenceNum === 0` alone is not enough to conclude "safe to drop":
  // the field only flips to a real value when the sequenced addPost
  // arrives, which is strictly after the server-acknowledgement.
  const isLocallyClearedOptimistic = (post: db.Post) =>
    post.sequenceNum === 0 &&
    hasDeletedOverlay(post) &&
    post.deliveryStatus === 'failed';
  // Stamp `isDeleted: true` on any surviving row the user has locally
  // cleared. This keeps confirmed echoes visible in the list (so the
  // tombstone slot is preserved) but flips them to the deleted-rendering path
  // immediately. A deleted DB-backed pending row may be filtered out by a
  // same-sentAt existing post below, so carry deletion by merge key as well as
  // exact id.
  const finalizePosts = (posts: db.Post[]) => {
    if (!hasStubs && !deletedPostIds.size) return posts;
    const result: db.Post[] = [];
    for (const post of posts) {
      if (post.isSequenceStub) continue;
      const deleted = deletedPostIds.size > 0 && hasDeletedOverlay(post);
      if (filterDeleted && deleted) continue;
      result.push(
        deleted && !post.isDeleted ? { ...post, isDeleted: true } : post
      );
    }
    return result;
  };
  if (!newPosts.length && !pendingPosts.length) {
    return finalizePosts(existingPosts);
  }

  const sentAtMap = new Map<number, db.Post>();
  for (const posts of [newPosts, pendingPosts]) {
    for (const post of posts) {
      if (!sentAtMap.has(post.sentAt) && !isLocallyClearedOptimistic(post)) {
        sentAtMap.set(post.sentAt, post);
      }
    }
  }
  const newAndPendingPosts = Array.from(sentAtMap.values()).sort((a, b) => {
    const aUnconfirmed = a.sequenceNum === 0;
    const bUnconfirmed = b.sequenceNum === 0;
    if (aUnconfirmed !== bUnconfirmed) return aUnconfirmed ? -1 : 1;
    return aUnconfirmed ? b.sentAt - a.sentAt : b.receivedAt - a.receivedAt;
  });
  if (!existingPosts.length) {
    return finalizePosts(newAndPendingPosts);
  }

  // --- Step 2: Establish the Filtering Window for pendingPosts ---
  const lowerPaginationBound = existingPosts[existingPosts.length - 1].sentAt;
  const upperPaginationBound = hasNewest ? Infinity : existingPosts[0].sentAt;

  // A server-backed post carries the same id on both sides, so identity beats
  // the `sentAt` proxy: `toPostData`'s tombstone branch reports the
  // host-assigned id time rather than `essay.sent`, so the same post arrives
  // here with two different `sentAt` values and would otherwise be woven in
  // twice under one key.
  const unmatchedIds = new Set(newAndPendingPosts.map((post) => post.id));
  for (const post of existingPosts) {
    unmatchedIds.delete(post.id);
    sentAtMap.delete(post.sentAt);
  }
  const filteredNewPosts = newAndPendingPosts.filter((p) => {
    return (
      unmatchedIds.has(p.id) &&
      p.sentAt > lowerPaginationBound &&
      p.sentAt < upperPaginationBound &&
      sentAtMap.has(p.sentAt)
    );
  });
  return finalizePosts(
    filteredNewPosts.length
      ? [...filteredNewPosts, ...existingPosts]
      : existingPosts
  );
};
