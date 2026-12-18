import type { IndexedHit, Post } from '@tloncorp/api';

import type { SearchMessage } from '../db';
import { matchExcerpt } from './searchResults';
import {
  canCorrectWord,
  isCorrectionCandidate,
  oneEdit,
  splitSearchWords,
} from './searchText';

export const searchPreviewKey = (user: string) =>
  ['searchPreview', user] as const;

export function searchPreview(posts: Post[]) {
  const result: SearchMessage[] = [];
  const available = (p: Post) =>
    !p.hidden && !p.isDeleted && p.deletedAt == null && p.type !== 'delete';
  function add(p: Post, parent?: Post) {
    result.push({
      channelId: p.channelId,
      id: p.id,
      time: p.sentAt,
      author: p.authorId,
      snippet: p.textContent?.slice(0, 512) ?? null,
      title: p.title?.slice(0, 512) ?? null,
      parentId: parent?.id ?? null,
      parentAuthor: parent?.authorId ?? null,
    });
  }
  for (const post of posts) {
    if (!available(post)) continue;
    add(post);
    for (const reply of post.replies?.slice(-4) ?? []) {
      if (available(reply)) add(reply, post);
    }
  }
  return result;
}

// The newest outline has no reply bodies. Keep those from the small
// chat-list preview unless their parent has since been hidden or deleted.
export function mergeChannelPreview(
  initial: SearchMessage[],
  outline:
    | { channelId: string; rows: SearchMessage[]; postIds: string[] }
    | null
    | undefined
) {
  if (!outline) return initial;
  const seen = new Set(outline.postIds);
  const visible = new Set(outline.rows.map((row) => row.id));
  return [
    ...outline.rows,
    ...initial.filter(
      (row) =>
        row.channelId === outline.channelId &&
        !seen.has(row.id) &&
        (!row.parentId || !seen.has(row.parentId) || visible.has(row.parentId))
    ),
  ];
}

type MessageHit = Extract<IndexedHit, { kind: 'message' }>;

export function messageHit(row: SearchMessage): MessageHit {
  return {
    ...row,
    kind: 'message',
    context: '',
    score: 0,
    snippet: row.snippet ?? '',
    title: row.title ?? '',
    parentId: row.parentId ?? undefined,
    parentAuthor: row.parentAuthor ?? undefined,
  };
}

// Tokenize the bounded recent window once per sync, outside the input path.
// Keep the full SQLite scan for exact matches beyond this window.
export function recentMessages(rows: SearchMessage[]) {
  const documents = rows.map((row) => {
    const text = ((row.title ?? '') + ' ' + (row.snippet ?? '')).toLowerCase();
    const tokens = splitSearchWords(text).filter(isCorrectionCandidate);
    return { row, text, tokens };
  });
  return (query: string, phrase: boolean) => {
    const hits: MessageHit[] = [];
    if (!query) return hits;
    const terms = phrase ? [query] : query.split(' ');
    for (const { row, text, tokens } of documents) {
      const corrections: string[] = [];
      if (
        !terms.every((word) => {
          if (text.includes(word)) return true;
          if (phrase || !canCorrectWord(word)) return false;
          const match = tokens.find((t) => oneEdit(word, t));
          if (!match) return false;
          corrections.push(match);
          return true;
        })
      )
        continue;
      const hit = messageHit(row);
      if (corrections.length) {
        // Below every literal match, including ones in later ship pages.
        hit.score = 1;
        hit.snippet = matchExcerpt(hit.snippet, corrections);
      }
      hits.push(hit);
    }
    return hits;
  };
}
