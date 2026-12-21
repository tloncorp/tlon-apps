import * as api from '@tloncorp/api';

import * as db from '../db';
import { queryClient } from '../db/reactQuery';
import { createDevLogger } from '../debug';
import * as logic from '../logic';

const logger = createDevLogger('workspaceActivity', false);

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

type NoteChange = { channelId: string; noteId: string; at: number };

// Lookups at once, so a first open after a busy week doesn't send dozens.
const NOTE_LOOKUPS_AT_ONCE = 4;

/**
 * The events behind note changes the phone kept no event for, as
 * getWorkspaceActivityItems reports them, each read from the activity stream
 * at the change's time. An answer is kept for the session; a change with no
 * matching event is left out.
 */
export async function findMissingNoteChanges(
  missing: NoteChange[]
): Promise<db.WorkspaceActivityNote[]> {
  const found: db.WorkspaceActivityNote[] = [];
  for (let i = 0; i < missing.length; i += NOTE_LOOKUPS_AT_ONCE) {
    const batch = await Promise.all(
      missing.slice(i, i + NOTE_LOOKUPS_AT_ONCE).map((change) =>
        queryClient
          .fetchQuery({
            queryKey: [
              'noteChange',
              change.channelId,
              change.noteId,
              change.at,
            ],
            queryFn: () => findNoteChange(change),
            staleTime: Infinity,
            retry: 2,
          })
          .catch((error) => {
            logger.trackError('failed to look up a note change', error);
            return null;
          })
      )
    );
    for (const note of batch) {
      if (note) {
        found.push(note);
      }
    }
  }
  return found;
}

/**
 * A workspace's note changes, one per note at its latest change: the stored
 * ones getWorkspaceActivityItems returns, and those looked up for the notes it
 * reports in `missingNotes`. A looked-up change by someone the viewer blocked
 * is left out, as stored ones are.
 */
export async function getWorkspaceNoteChanges({
  notes,
  missingNotes,
}: {
  notes: db.WorkspaceActivityNote[];
  missingNotes: NoteChange[];
}): Promise<db.WorkspaceActivityNote[]> {
  if (!missingNotes.length) {
    return notes;
  }
  const [found, blocked] = await Promise.all([
    findMissingNoteChanges(missingNotes),
    db.getBlockedUsers(),
  ]);
  const blockedIds = new Set(blocked.map((contact) => contact.id));
  const latest = new Map<string, db.WorkspaceActivityNote>();
  for (const note of [
    ...notes,
    ...found.filter((note) => !blockedIds.has(note.authorId)),
  ]) {
    const key = `${note.channelId}/${note.noteId}`;
    const held = latest.get(key);
    if (!held || note.at > held.at) {
      latest.set(key, note);
    }
  }
  return [...latest.values()];
}

async function findNoteChange({ channelId, noteId, at }: NoteChange) {
  // A summary's time is its newest event's, cut to the millisecond, so the
  // event is the newest before the next one unless another landed in the
  // same millisecond; a few more cover that.
  const events = await api.getActivityEventsBefore({
    before: at + 1,
    count: 5,
  });
  for (const event of events) {
    const note = logic.noteChangeFromEvent(event);
    if (
      note &&
      note.channelId === channelId &&
      note.noteId === noteId &&
      Math.abs(note.at - at) <= 1
    ) {
      return note;
    }
  }
  return null;
}
