import { da, parse } from '@urbit/aura';

import type {
  ContextLens,
  ContextLensEvent,
  ContextLensThinkingEntry,
} from './types';

type Shown = Extract<ContextLensThinkingEntry, { step: 'shown' }>;
type Session = { client: string; entries: Shown[] };

export const thinkingTruncationNotice =
  'Some thinking updates may have been omitted to stay within the storage limit.';

/** A browser's capture order remains meaningful even if its clock changes or
 * its receipts reach Steward out of order. Distinct visits can show equal text. */
export function thinkingSessions(
  stream?: ContextLensThinkingEntry[]
): Session[] {
  const byClient = new Map<string, ContextLensThinkingEntry[]>();
  for (const entry of Array.isArray(stream) ? stream : []) {
    if (
      !entry ||
      (entry.step !== 'hidden' &&
        (entry.step !== 'shown' || typeof entry.text !== 'string')) ||
      typeof entry.client !== 'string' ||
      typeof entry.at !== 'string' ||
      typeof entry.episode !== 'string' ||
      !Number.isSafeInteger(entry.seq)
    )
      continue;
    const entries = byClient.get(entry.client);
    if (entries) entries.push(entry);
    else byClient.set(entry.client, [entry]);
  }
  const sessions: Session[] = [];
  for (const [client, events] of byClient) {
    const visible = new Map<string, string>();
    const entries: Shown[] = [];
    for (const entry of events.sort((a, b) => a.seq - b.seq)) {
      const row = `${entry.episode}/${entry.view ?? entry.surface}/${entry.thread ?? ''}`;
      if (entry.step === 'hidden') {
        visible.delete(row);
      } else {
        // A newly participating run needs proof of the unchanged label. Runs
        // that already saw it keep one line until the view hides or changes.
        if (
          entry.reason !== 'membership-change' ||
          visible.get(row) !== entry.text
        ) {
          entries.push(entry);
        }
        visible.set(row, entry.text);
      }
    }
    if (entries.length) sessions.push({ client, entries });
  }
  return sessions;
}

export function thinkingTime(at: string): string {
  try {
    const date = new Date(da.toUnix(parse('da', at)));
    return `${date.toISOString().slice(11, 23)} UTC`;
  } catch {
    // Older or unfamiliar timestamp formats remain inspectable.
    return at;
  }
}

// The gateway owns run progress; only the owner's persisted snapshot can say
// which labels a browser displayed. Late receipts needn't change run.updatedAt.
export function withOwnerThinking(
  event: ContextLensEvent | undefined,
  stored: ContextLens | null
) {
  if (!event) return undefined;
  const owner = stored?.lensId === event.lens.lensId ? stored : null;
  const thinkingStream = owner?.thinkingStream;
  const thinkingStreamTruncated = owner?.thinkingStreamTruncated;
  if (
    event.lens.thinkingStream === thinkingStream &&
    event.lens.thinkingStreamTruncated === thinkingStreamTruncated
  )
    return event;
  return {
    ...event,
    lens: { ...event.lens, thinkingStream, thinkingStreamTruncated },
  };
}
