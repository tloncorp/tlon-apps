import { createDevLogger } from '@tloncorp/shared';
import { type Post, createStorageItem } from '@tloncorp/shared/db';
import { useEffect, useMemo, useState } from 'react';

const logger = createDevLogger('dmReplyOrder', false);
type Position = { peer: string; reply: number; before: number };
type Anchor = {
  peer: string;
  stream: string;
  since: number;
  author: string;
  sentAt: number;
};
type Stream = { peer: string; id: string; startedAt: number };

// Only an overlap needs a hint. Store the two row keys, never the text or a
// synthetic post. Storage resets with the account.
const positions = createStorageItem<Position[]>({
  key: 'dmReplyPositions',
  defaultValue: [],
});
const MAX_POSITIONS = 256;

export function orderDmReplies(
  posts: Post[],
  viewer: string,
  peer: string,
  hints: Position[],
  rowKeys?: Map<string, string>
) {
  let result = posts;
  for (const hint of hints) {
    if (hint.peer !== peer) continue;
    const reply = result.findIndex(
      (p) => p.type === 'chat' && p.authorId === peer && p.sentAt === hint.reply
    );
    if (reply === -1) continue;
    // The store is newest first. Only move the reply past the user's
    // intervening sends. Never reorder two replies or cross a notice.
    for (let i = reply + 1; i < result.length; i++) {
      const row = result[i];
      if (row.authorId !== viewer || row.type !== 'chat') break;
      if (row.sentAt !== hint.before) continue;
      if (result === posts) result = [...posts];
      const [saved] = result.splice(reply, 1);
      result.splice(i, 0, saved);
      rowKeys?.set(saved.id, replyKey(peer, hint.before));
      break;
    }
  }
  return result;
}

function replyKey(peer: string, before: number) {
  return `dm-reply:${peer}:${before}`;
}

function firstFollowUp(posts: Post[], viewer: string, anchor: Anchor) {
  const index = posts.findIndex(
    (p) => p.authorId === anchor.author && p.sentAt === anchor.sentAt
  );
  const post = posts[index - 1];
  return post?.authorId === viewer && post.type === 'chat' ? post : undefined;
}

export function useDmReplyOrder(
  posts: Post[] | null | undefined,
  viewer: string,
  peer: string | null,
  preview: Stream | null
) {
  const persisted = positions.useValue();
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [settled, setSettled] = useState<Position | null>(null);
  const latest = posts?.[0];
  const followUp =
    posts && anchor && anchor.peer === peer
      ? firstFollowUp(posts, viewer, anchor)
      : undefined;

  if (anchor && (anchor.peer !== peer || anchor.stream !== preview?.id)) {
    if (followUp && posts && peer) {
      // A single store update can contain several queued answers. Match
      // the first answer after the follow-up, not the most recent one.
      for (let i = posts.indexOf(followUp) - 1; i >= 0; i--) {
        const row = posts[i];
        if (row.type !== 'chat') break;
        if (row.authorId === viewer) continue;
        if (row.authorId === peer && row.sentAt >= anchor.since) {
          setSettled({ peer, reply: row.sentAt, before: followUp.sentAt });
        }
        break;
      }
    }
    setAnchor(null);
  } else if (!anchor && preview && latest && peer === preview.peer) {
    setAnchor({
      peer,
      stream: preview.id,
      since: preview.startedAt,
      author: latest.authorId,
      sentAt: latest.sentAt,
    });
  }

  useEffect(() => {
    if (!settled) return;
    void positions
      .setValue((current) =>
        [
          settled,
          ...current.filter(
            (item) => item.peer !== settled.peer || item.reply !== settled.reply
          ),
        ].slice(0, MAX_POSITIONS)
      )
      .catch((error) =>
        logger.trackError('Could not save DM reply order', { error })
      );
  }, [settled]);

  const beforeId = preview ? followUp?.id : undefined;
  const { ordered, rowKeys, placeholderId } = useMemo(() => {
    const rowKeys = new Map<string, string>();
    if (!peer || !posts?.length) return { ordered: posts, rowKeys };
    // Apply the handoff in the same render as delivery, before storage resolves.
    const hints =
      settled &&
      !persisted.some(
        (item) => item.peer === settled.peer && item.reply === settled.reply
      )
        ? [settled, ...persisted]
        : persisted;
    const saved = orderDmReplies(posts, viewer, peer, hints, rowKeys);
    if (!beforeId || !anchor || !followUp) return { ordered: saved, rowKeys };

    // Give the preview its own measured list cell. A growing prefix attached
    // to the follow-up leaves that row thousands of points too tall on save.
    // The slot has no content or actions and never enters the post store.
    const id = replyKey(peer, followUp.sentAt);
    const slot: Post = {
      id,
      authorId: peer,
      channelId: peer,
      type: 'chat',
      sentAt: anchor.since,
      receivedAt: anchor.since,
    };
    const ordered = [...saved];
    ordered.splice(saved.indexOf(followUp) + 1, 0, slot);
    rowKeys.set(id, id);
    return { ordered, rowKeys, placeholderId: id };
  }, [peer, posts, viewer, settled, persisted, anchor, beforeId, followUp]);

  return { ordered, beforeId, rowKeys, placeholderId };
}
