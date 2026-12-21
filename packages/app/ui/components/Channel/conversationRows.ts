import type * as db from '@tloncorp/shared/db';
import { isSameDay } from '@tloncorp/shared/logic';

import type {
  ActivityListRow,
  ConversationRow,
  PostWithNeighbors,
} from './PostList/shared';

/** An activity row and where it sits: before a post, or after the newest. */
export interface PlacedActivity {
  beforePost: Map<string, Omit<ActivityListRow, 'opensDay' | 'opensUnread'>[]>;
  trailing: Omit<ActivityListRow, 'opensDay' | 'opensUnread'>[];
}

const dayOfPost = (post: db.Post) => post.receivedAt ?? 0;

/**
 * A conversation's list rows, in the order `posts` is given: each post, with
 * the activity rows placed before it, and the trailing activity rows last.
 * Activity is only placed in a list that runs oldest first. `heldBack` is a
 * post kept off the list that the first one is compared with.
 *
 * A day divider opens a day on whichever row starts it. The unread divider
 * goes above the first unread post, or above activity rows just before it on
 * its day, so they stay under it.
 */
export function buildConversationRows({
  posts,
  heldBack,
  activity,
  firstUnreadId,
}: {
  posts: db.Post[];
  heldBack: db.Post | null;
  activity?: PlacedActivity;
  firstUnreadId?: string | null;
}): ConversationRow[] {
  const rows: ConversationRow[] = [];
  let previousPost = heldBack;
  let previousDay: number | null = heldBack ? dayOfPost(heldBack) : null;
  const opensDay = (at: number) =>
    previousDay === null || !isSameDay(at, previousDay);
  const addActivity = (
    entries: Omit<ActivityListRow, 'opensDay' | 'opensUnread'>[] | undefined
  ) => {
    for (const entry of entries ?? []) {
      rows.push({
        ...entry,
        opensDay: opensDay(entry.row.lastAt),
        opensUnread: false,
      });
      previousDay = entry.row.lastAt;
    }
  };

  posts.forEach((post, index) => {
    addActivity(activity?.beforePost.get(post.id));
    const day = dayOfPost(post);
    const row: PostWithNeighbors = {
      kind: 'post',
      post,
      previous: previousPost,
      next: posts[index + 1] ?? null,
      followsActivity: rows.at(-1)?.kind === 'activity',
      opensDay: opensDay(day),
      opensUnread: post.id === firstUnreadId,
    };
    rows.push(row);
    if (row.opensUnread) {
      moveUnreadAboveSameDayActivity(rows, day);
    }
    previousPost = post;
    previousDay = day;
  });
  addActivity(activity?.trailing);
  return rows;
}

function moveUnreadAboveSameDayActivity(rows: ConversationRow[], day: number) {
  const postIndex = rows.length - 1;
  let first = postIndex;
  while (
    first > 0 &&
    rows[first - 1].kind === 'activity' &&
    isSameDay((rows[first - 1] as ActivityListRow).row.lastAt, day)
  ) {
    first -= 1;
  }
  if (first < postIndex) {
    rows[postIndex] = { ...rows[postIndex], opensUnread: false };
    rows[first] = { ...rows[first], opensUnread: true };
  }
}
