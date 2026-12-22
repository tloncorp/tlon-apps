import * as db from '@tloncorp/shared/db';
import { findPostBlobEntry } from '@tloncorp/shared/logic';
import type { A2UIActionCompletion } from '../../contexts/componentsKits';

const NO_COMPLETION: A2UIActionCompletion = {};

/**
 * Compute the same suffix completion for every chronological post in one
 * reverse pass. The scroller previously sliced and rescanned the remainder of
 * the conversation for every visible row, making long chats quadratic.
 */
export function getA2UIActionCompletions(
  posts: db.Post[],
  currentUserId: string,
  newestFirst = false
): A2UIActionCompletion[] {
  const completions = new Array<A2UIActionCompletion>(posts.length);
  let sentMessageText: string | undefined;

  const start = newestFirst ? 0 : posts.length - 1;
  const end = newestFirst ? posts.length : -1;
  const step = newestFirst ? 1 : -1;
  for (let index = start; index !== end; index += step) {
    const candidate = posts[index];
    // Cards travel in the blob. Giving a completion to a post without one
    // would redraw every message since the owner's last on each send.
    completions[index] = candidate.blob ? { sentMessageText } : NO_COMPLETION;

    if (
      candidate.authorId !== currentUserId ||
      candidate.isDeleted ||
      candidate.deliveryStatus === 'failed' ||
      findPostBlobEntry(candidate.blob, 'tlon-a2ui-selection') !== undefined
    )
      continue;
    const text = candidate.textContent?.trim();
    if (text) {
      // Scanning from newest to oldest chronological post makes this the
      // earliest owner reply in the suffix, matching Array.find in the
      // per-post implementation.
      sentMessageText = candidate.textContent ?? undefined;
    }
  }

  return completions;
}

/**
 * A recurring-task plan is a snapshot of the conversation when it was posted.
 * Any later ordinary owner message may change that intent, so only a newly
 * posted replacement plan may remain confirmable.
 */
export function isPendingProvisionSuperseded(
  completion: A2UIActionCompletion | undefined
) {
  return Boolean(completion?.sentMessageText?.trim());
}
