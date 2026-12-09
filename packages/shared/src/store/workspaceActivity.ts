import * as db from '../db';
import * as logic from '../logic';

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

/**
 * A workspace's activity rows over posts sent since `since`, newest first.
 *
 * This runs after every post written anywhere in the app, and reading a busy
 * workspace's week of posts takes long enough to be felt. So it first reads
 * a summary of those posts. When nothing in the workspace changed it returns
 * the rows it already has, and when the only change is newer posts it reads
 * just those and adds them. Anything else, such as an edit, a deletion or
 * older posts arriving, reads the whole week again.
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
  const summary = await db.getWorkspaceActivitySummary({
    groupId,
    since,
    upTo: previous?.latestSentAt ?? 0,
  });
  const channelIds = summary.channelIds.join(',');
  const reusable =
    previous?.since === since && previous.channelIds === channelIds
      ? previous
      : null;

  if (reusable && sameSummary(summary.all, reusable.summary)) {
    return reusable.grouping.newestFirst;
  }

  // Posts written after the summary was read wait for the next load, so the
  // rows always match the summary stored with them.
  const until = summary.latestSentAt ?? 0;
  let grouping: logic.WorkspaceActivityGrouping;
  if (reusable && sameSummary(summary.upTo, reusable.summary)) {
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
