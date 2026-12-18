import type * as db from '@tloncorp/shared/db';
import { isSameDay } from '@tloncorp/shared/logic';

export type PostRowPlacement = {
  isFirstPostOfDay: boolean;
  isFirstPostOfBlock: boolean;
  isFirstUnread: boolean;
  showAuthor: boolean;
};

/**
 * Where a post sits among its neighbours: whether it opens a day, a run of
 * one author's messages, or the unread messages, and whether it names its
 * author. Shared by every conversation list so they group posts alike.
 */
export function getPostRowPlacement({
  post,
  previous,
  firstUnreadId,
  anchorPostId,
  hasContentBefore = false,
}: {
  post: db.Post;
  previous: db.Post | null | undefined;
  firstUnreadId?: string | null;
  anchorPostId?: string | null;
  hasContentBefore?: boolean;
}): PostRowPlacement {
  const isFirstPostOfDay = !isSameDay(
    post.receivedAt ?? 0,
    previous?.receivedAt ?? 0
  );
  // The gap between one person's messages and the next person's belongs
  // to the later message. Hung below the earlier one, it only appeared
  // once the next message arrived, which resized a row already on
  // screen and nudged the conversation a frame after each append.
  const isFirstPostOfBlock =
    previous != null &&
    (previous.type === 'chat' || previous.type === 'reply') &&
    (previous.authorId !== post.authorId || isFirstPostOfDay);
  const isFirstUnread = post.id === firstUnreadId;
  // The post a conversation opens on always names its author. It can be
  // the oldest one loaded, with the post before it still to arrive, and
  // a heading that came and went with that post would resize the row
  // the reader was just taken to.
  const isOpeningPost = isFirstUnread || post.id === anchorPostId;
  const showAuthor =
    post.type === 'note' ||
    post.type === 'block' ||
    !previous ||
    previous.authorId !== post.authorId ||
    previous.type === 'notice' ||
    previous.isDeleted === true ||
    isFirstPostOfDay ||
    isOpeningPost ||
    hasContentBefore;
  return { isFirstPostOfDay, isFirstPostOfBlock, isFirstUnread, showAuthor };
}

/**
 * A message's date line, author heading and spacing depend on the message
 * before it. The oldest loaded one has nothing to compare with, so it shows
 * all of them, then drops what it does not need once the page before it
 * arrives: a row on screen changing height. So while a conversation has older
 * history to load, its oldest loaded message is kept back as the one the next
 * message is compared with, and is shown when its own page arrives. The post a
 * conversation opens on is never kept back.
 */
export function getHeldBackPost({
  posts,
  hasOlderPosts,
  anchorPostId,
  firstUnreadId,
}: {
  posts: db.Post[] | null | undefined;
  hasOlderPosts: boolean | undefined;
  anchorPostId?: string | null;
  firstUnreadId?: string | null;
}): db.Post | null {
  const oldest = posts?.[0];
  return hasOlderPosts &&
    oldest &&
    posts.length > 1 &&
    oldest.id !== anchorPostId &&
    oldest.id !== firstUnreadId
    ? oldest
    : null;
}
