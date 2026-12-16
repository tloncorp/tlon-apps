import { parsePostBlob } from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import { type Post, createStorageItem } from '@tloncorp/shared/db';
import { useEffect, useMemo, useState } from 'react';

const logger = createDevLogger('dmReplyOrder', false);
type Position = { peer: string; reply: string; before: number };
type Anchor = {
  peer: string;
  stream: string;
  author: string;
  sentAt: number;
};
type Stream = { peer: string; id: string; startedAt: number };

// An overlap can outlive the DM screen and the computing lease. Save the
// turn ID and first follow-up time, never the prefix or a synthetic post.
const positions = createStorageItem<Position[]>({
  key: 'dmReplyPositions',
  defaultValue: [],
});
const MAX_POSITIONS = 256;
const REPLY_KEY = 'tlon.harness.reply';

function replyId(post: Post) {
  if (!post.blob?.includes(REPLY_KEY)) return;
  for (const entry of parsePostBlob(post.blob)) {
    if (entry.type !== 'metadata') continue;
    const id = entry.data[REPLY_KEY];
    if (typeof id === 'string' && id.trim() && id.length <= 128) return id;
  }
}

export function getSavedDmReplies(
  posts: Post[] | null | undefined,
  peer: string | null
) {
  const saved = new Map<string, Post>();
  if (peer && posts) {
    for (const post of posts) {
      if (post.authorId !== peer || post.type !== 'chat') continue;
      const id = replyId(post);
      if (id) saved.set(id, post);
    }
  }
  return saved;
}

function replyKey(peer: string, id: string) {
  return `dm-reply:${peer}:${id}`;
}

export function orderDmReplies(
  posts: Post[],
  viewer: string,
  peer: string,
  hints: Position[],
  savedReplies: ReadonlyMap<string, Post>,
  rowKeys?: Map<string, string>
) {
  let result = posts;
  if (!savedReplies.size) return result;
  // Apply the oldest pin first. In a single batch the first saved answer
  // would otherwise block the second one from reaching its own follow-up.
  for (let h = hints.length - 1; h >= 0; h--) {
    const hint = hints[h];
    if (hint.peer !== peer) continue;
    const saved = savedReplies.get(hint.reply);
    if (!saved) continue;
    const reply = result.indexOf(saved);
    if (reply === -1) continue;
    // Newest first. A command result may land in the middle of a stream.
    // Never cross another identified answer, a notice or a page boundary.
    for (let i = reply + 1; i < result.length; i++) {
      const row = result[i];
      if (row.type !== 'chat') break;
      if (row.authorId === peer && !replyId(row)) continue;
      if (row.authorId !== viewer) break;
      if (row.sentAt !== hint.before) continue;
      if (result === posts) result = [...posts];
      result.splice(reply, 1);
      result.splice(i, 0, saved);
      rowKeys?.set(saved.id, replyKey(peer, hint.reply));
      break;
    }
  }
  return result;
}

function firstFollowUp(posts: Post[], viewer: string, anchor: Anchor) {
  const index = posts.findIndex(
    (p) => p.authorId === anchor.author && p.sentAt === anchor.sentAt
  );
  for (let i = index - 1; i >= 0; i--) {
    const post = posts[i];
    if (post.type !== 'chat') break;
    if (post.authorId === viewer) return post;
  }
}

function remember(current: Position[], position: Position) {
  return [
    position,
    ...current.filter(
      (item) => item.peer !== position.peer || item.reply !== position.reply
    ),
  ].slice(0, MAX_POSITIONS);
}

export function useDmReplyOrder(
  posts: Post[] | null | undefined,
  viewer: string,
  peer: string | null,
  preview: Stream | null,
  savedReplies: ReadonlyMap<string, Post>
) {
  const persisted = positions.useValue();
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [recent, setRecent] = useState<Position | null>(null);
  // Apply the hint synchronously while the storage query refreshes.
  const hints = useMemo(
    () => (recent ? remember(persisted, recent) : persisted),
    [persisted, recent]
  );
  const latest = posts?.[0];
  const turn = preview?.peer === peer ? preview : null;
  const pinned =
    turn && hints.find((hint) => hint.peer === peer && hint.reply === turn.id);
  if (anchor && (anchor.peer !== peer || anchor.stream !== turn?.id)) {
    // The first follow-up and the answer may arrive in one store update.
    if (
      posts &&
      anchor.peer === peer &&
      savedReplies.has(anchor.stream) &&
      !hints.some((hint) => hint.peer === peer && hint.reply === anchor.stream)
    ) {
      const first = firstFollowUp(posts, viewer, anchor);
      if (first)
        setRecent({ peer, reply: anchor.stream, before: first.sentAt });
    }
    setAnchor(null);
  } else if (!anchor && !pinned && turn && latest) {
    setAnchor({
      peer: turn.peer,
      stream: turn.id,
      author: latest.authorId,
      sentAt: latest.sentAt,
    });
  }
  let followUp: Post | undefined;
  if (turn && posts) {
    if (pinned) {
      followUp = posts.find(
        (post) =>
          post.type === 'chat' &&
          post.authorId === viewer &&
          post.sentAt === pinned.before
      );
    }
    // The pinned question may have been deleted. Use the first surviving
    // send only if the original anchor is still on this page.
    if (!followUp && anchor?.peer === peer && anchor?.stream === turn.id) {
      followUp = firstFollowUp(posts, viewer, anchor);
      if (followUp) {
        setRecent({ peer: turn.peer, reply: turn.id, before: followUp.sentAt });
      }
    }
  }

  useEffect(() => {
    if (!recent) return;
    void positions
      .setValue((current) => remember(current, recent))
      .catch((error) =>
        logger.trackError('Could not save DM reply order', { error })
      );
  }, [recent]);

  const turnId = turn?.id;
  const startedAt = turn?.startedAt;
  const { ordered, rowKeys, placeholderId } = useMemo(() => {
    const rowKeys = new Map<string, string>();
    if (!peer || !posts?.length) return { ordered: posts, rowKeys };
    const saved = orderDmReplies(
      posts,
      viewer,
      peer,
      hints,
      savedReplies,
      rowKeys
    );
    if (!turnId || !followUp || startedAt == null || savedReplies.has(turnId))
      return { ordered: saved, rowKeys };

    // The slot and the delivered message use one measured cell. The slot has
    // no actions or content of its own and never enters the post store.
    const id = replyKey(peer, turnId);
    const slot: Post = {
      id,
      authorId: peer,
      channelId: peer,
      type: 'chat',
      sentAt: startedAt,
      receivedAt: startedAt,
    };
    const ordered = [...saved];
    ordered.splice(saved.indexOf(followUp) + 1, 0, slot);
    rowKeys.set(id, id);
    return { ordered, rowKeys, placeholderId: id };
  }, [peer, posts, viewer, hints, savedReplies, turnId, startedAt, followUp]);

  return {
    ordered,
    beforeId: placeholderId ? followUp?.id : undefined,
    rowKeys,
    placeholderId,
  };
}
