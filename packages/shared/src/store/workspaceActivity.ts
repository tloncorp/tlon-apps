import * as api from '@tloncorp/api';

import * as db from '../db';
import * as logic from '../logic';
import { SyncPriority, syncQueue } from './syncQueue';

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
 * Whether the rows still show what the posts say: each row's preview, from
 * its newest post, and which posts are mentions of the viewer.
 */
function rowsStillMatch(
  grouping: logic.WorkspaceActivityGrouping,
  previews: db.WorkspaceActivityPreview[],
  mentionIds: string[]
) {
  const byId = new Map(previews.map((preview) => [preview.id, preview]));
  const shown = grouping.rows.every((row) => {
    const newest = row.newest;
    const preview = byId.get(newest.id);
    return (
      !!preview &&
      preview.textContent === (newest.textContent ?? null) &&
      preview.title === (newest.title ?? null)
    );
  });
  const heldMentions = grouping.rows
    .filter((row) => row.isMention)
    .map((row) => row.firstPostId)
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
    previewIds: held?.grouping.rows.map((row) => row.newest.id) ?? [],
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

// The rest reads a group's activity from %stretches, on desks that run it.
// Items go to the database, and screens read them back from there.

/** How many of a group's newest items its Activity screen loads at first. */
export const STRETCHES_PAGE_SIZE = 100;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A group's newest items and its open stretches. */
export async function syncWorkspaceActivity(groupId: string) {
  const now = Date.now();
  const [feed, open] = await syncQueue.add(
    'syncWorkspaceActivity',
    { priority: SyncPriority.Medium },
    () =>
      Promise.all([
        api.getStretchesFeed(groupId, {
          count: STRETCHES_PAGE_SIZE,
          before: now + DAY_MS,
        }),
        api.getOpenStretches(groupId),
      ])
  );
  await db.upsertWorkspaceActivityItems(feed);
  await db.replaceOpenWorkspaceActivity({ groupId, now, items: open });
}

/** The page of items filed before `before`. Resolves to how many came back. */
export async function syncOlderWorkspaceActivity(
  groupId: string,
  before: number
) {
  const page = await syncQueue.add(
    'syncOlderWorkspaceActivity',
    { priority: SyncPriority.Medium },
    () => api.getStretchesFeed(groupId, { count: STRETCHES_PAGE_SIZE, before })
  );
  await db.upsertWorkspaceActivityItems(page);
  return page.length;
}

/** The items filed while the main chat's loaded history was written. */
export async function syncWorkspaceActivityRange(
  groupId: string,
  from: number,
  to: number
) {
  const items = await syncQueue.add(
    'syncWorkspaceActivityRange',
    { priority: SyncPriority.Low },
    () => api.getStretchesRange(groupId, { from, to })
  );
  await db.upsertWorkspaceActivityItems(items);
}
