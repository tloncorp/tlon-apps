import * as db from '../db';
import * as logic from '../logic';

/** How far back a workspace's Activity screen and chat lines look. */
export const WORKSPACE_ACTIVITY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Rounded to the hour so a query key holds still between renders. */
export function workspaceActivitySince() {
  return (
    Math.floor((Date.now() - WORKSPACE_ACTIVITY_WINDOW_MS) / HOUR_MS) * HOUR_MS
  );
}

interface Loaded {
  since: number;
  channelIds: string;
  /** The newest sent time among the grouped posts. */
  latestSentAt: number;
  summary: db.WorkspaceActivityPostsSummary;
  grouping: logic.WorkspaceActivityGrouping;
}

// The last load for each workspace and viewer. Rows only change at their
// newest end, so after most writes the rows already built still hold.
const loaded = new Map<string, Loaded>();

function sameSummary(
  a: db.WorkspaceActivityPostsSummary,
  b: db.WorkspaceActivityPostsSummary
) {
  return (
    a.count === b.count &&
    a.sentSum === b.sentSum &&
    a.textLength === b.textLength
  );
}

/** The posts whose text a row shows: its newest and the messages it shows. */
function shownPosts(row: logic.WorkspaceActivityRow) {
  return [
    ...new Set([
      ...logic.workspaceActivityShownMessages(row),
      row.posts[row.posts.length - 1],
    ]),
  ];
}

/**
 * Whether the rows still show what the posts say: the text of each post a
 * row shows, and which posts are mentions of the viewer.
 */
function rowsStillMatch(
  grouping: logic.WorkspaceActivityGrouping,
  previews: db.WorkspaceActivityPreview[],
  mentionIds: string[]
) {
  const byId = new Map(previews.map((preview) => [preview.id, preview]));
  const shown = grouping.rows.every((row) =>
    shownPosts(row).every((post) => {
      const preview = byId.get(post.id);
      return (
        !!preview &&
        preview.textContent === (post.textContent ?? null) &&
        preview.title === (post.title ?? null)
      );
    })
  );
  const heldMentions = grouping.rows
    .filter((row) => row.isMention)
    .map((row) => row.posts[0].id)
    .sort();
  return shown && heldMentions.join('\n') === mentionIds.join('\n');
}

/**
 * A workspace's activity rows over posts sent since `since`, newest first.
 *
 * This runs after every post written anywhere in the app, and reading a busy
 * workspace's week of posts takes long enough to be felt. So it first reads
 * a summary of those posts. When nothing in the workspace changed it returns
 * the rows it already has, and when the only change is newer posts it reads
 * just those and adds them. Anything else, such as an edit, a deletion or
 * older posts arriving, reads the whole week again. Edits are caught by
 * comparing what the rows show (previews and mentions) with the posts, since
 * an edit can leave every count and length as it was.
 */
export async function loadWorkspaceActivity({
  groupId,
  since,
  currentUserId,
}: {
  groupId: string;
  since: number;
  currentUserId: string | null;
}): Promise<logic.WorkspaceActivityRow[]> {
  const key = `${groupId}|${currentUserId ?? ''}`;
  const previous = loaded.get(key);
  const held = previous?.since === since ? previous : null;
  const summary = await db.getWorkspaceActivitySummary({
    groupId,
    since,
    upTo: held?.latestSentAt ?? 0,
    currentUserId,
    previewIds:
      held?.grouping.rows.flatMap((row) =>
        shownPosts(row).map((post) => post.id)
      ) ?? [],
  });
  const channelIds = summary.channelIds.join(',');
  // Rows that still hold for every post up to the last read.
  const reusable =
    held &&
    held.channelIds === channelIds &&
    sameSummary(summary.upTo, held.summary) &&
    rowsStillMatch(held.grouping, summary.previews, summary.mentionIdsUpTo)
      ? held
      : null;

  if (reusable && sameSummary(summary.all, reusable.summary)) {
    return reusable.grouping.newestFirst;
  }

  // Posts written after the summary was read wait for the next load, so the
  // rows always match the summary stored with them.
  const until = summary.latestSentAt ?? 0;
  let grouping: logic.WorkspaceActivityGrouping;
  if (reusable) {
    const newer = await db.getWorkspaceActivityPosts({
      groupId,
      since,
      after: reusable.latestSentAt,
      until,
      currentUserId,
    });
    grouping = logic.extendWorkspaceActivity(reusable.grouping, newer, {
      currentUserId,
    });
  } else {
    const posts = summary.all.count
      ? await db.getWorkspaceActivityPosts({
          groupId,
          since,
          until,
          currentUserId,
        })
      : [];
    grouping = logic.extendWorkspaceActivity(null, posts, { currentUserId });
  }

  loaded.set(key, {
    since,
    channelIds,
    latestSentAt: until,
    summary: summary.all,
    grouping,
  });
  return grouping.newestFirst;
}
