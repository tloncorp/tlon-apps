import type * as db from '@tloncorp/shared/db';

import type { PostWithNeighbors } from './PostList/shared';

export type PostRowPlacement = {
  isFirstPostOfBlock: boolean;
  showAuthor: boolean;
};

/**
 * Whether a post opens a run of one author's messages, and whether it names
 * its author. Shared by every conversation list so they group posts alike.
 */
export function getPostRowPlacement(
  { post, previous, followsActivity, opensDay }: PostWithNeighbors,
  {
    firstUnreadId,
    anchorPostId,
  }: { firstUnreadId?: string | null; anchorPostId?: string | null }
): PostRowPlacement {
  // The gap between one person's messages and the next person's belongs
  // to the later message. Hung below the earlier one, it only appeared
  // once the next message arrived, which resized a row already on
  // screen and nudged the conversation a frame after each append.
  // Activity rows bring their own space above the message after them.
  const isFirstPostOfBlock =
    !followsActivity &&
    previous != null &&
    (previous.type === 'chat' || previous.type === 'reply') &&
    (previous.authorId !== post.authorId || opensDay);
  // The post a conversation opens on always names its author. It can be
  // the oldest one loaded, with the post before it still to arrive, and
  // a heading that came and went with that post would resize the row
  // the reader was just taken to.
  const isOpeningPost = post.id === firstUnreadId || post.id === anchorPostId;
  const showAuthor =
    post.type === 'note' ||
    post.type === 'block' ||
    !previous ||
    previous.authorId !== post.authorId ||
    previous.type === 'notice' ||
    previous.isDeleted === true ||
    opensDay ||
    isOpeningPost ||
    followsActivity;
  return { isFirstPostOfBlock, showAuthor };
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
