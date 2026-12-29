import type { IndexedHit } from '@tloncorp/api';
import type * as db from '../db';
import { wordPairRank } from './searchText';

export type Directory = Awaited<ReturnType<typeof db.getSearchDirectory>>;
type Room = Directory['rooms'][number];
type FileRow = Awaited<ReturnType<typeof db.getSearchFiles>>[number];
export type SearchKind = 'all' | 'messages' | 'files' | 'notes' | 'dms';
export type SearchFilters = {
  channelId?: string;
  groupId?: string;
  kind: SearchKind;
  from: string;
  since: number;
};
export type SearchResult = {
  key: string;
  channelId: string;
  groupId?: string;
  location: string;
  title: string;
  snippet: string;
  author: string;
  authorId?: string;
  time: number;
  score: number;
} & (
  | { kind: 'message'; id: string; parentId?: string; parentAuthor?: string }
  | { kind: 'file' | 'folder' | 'note'; id: number }
);

export function searchTerms(input: string) {
  const text = input.slice(0, 200).trim().replace(/\s+/g, ' ').toLowerCase();
  const phrase = text.length > 2 && text.startsWith('"') && text.endsWith('"');
  const query = phrase ? text.slice(1, -1).trim() : text;
  return { query, phrase, words: query ? query.split(' ') : [] };
}

// Only resolve an explicit, unambiguous @name. A plain word should
// still match text and multiple contacts can share a nickname.
export function resolveSearchMentions(
  query: string,
  people: Directory['people']
) {
  const mentions = new Set<string>();
  if (!query.includes('@')) return { lookup: query, mentions };

  const names = new Map<string, string | null>();
  for (const person of people) {
    if (person.blocked || !person.name) continue;
    const name = person.name.trim().replace(/\s+/g, ' ');
    if (!name) continue;
    const key = '@' + name.toLowerCase();
    names.set(key, names.has(key) ? null : person.id);
  }
  const words = query.split(' ');
  for (let i = 0; i < words.length; i++) {
    if (!words[i].startsWith('@')) continue;
    // Prefer the longest whole name. An ambiguous full name must not
    // silently select a different person with a shorter name.
    for (let end = words.length; end > i; end--) {
      const candidate = words.slice(i, end).join(' ');
      const id = names.get(candidate);
      if (id === undefined) continue;
      if (id) {
        mentions.add(id);
        words.splice(i, end - i, id);
      } else {
        i = end - 1;
      }
      break;
    }
  }
  return { lookup: words.join(' '), mentions };
}

export function matchesScope(room: Room, filters: SearchFilters) {
  if (filters.groupId && room.groupId !== filters.groupId) return false;
  if (filters.channelId && room.id !== filters.channelId) return false;
  switch (filters.kind) {
    case 'all':
      return true;
    case 'notes':
      return room.type === 'notes';
    case 'files':
      return room.type === 'buckets';
    case 'dms':
      return room.type === 'dm' || room.type === 'groupDm';
    case 'messages':
      return (
        room.type !== 'notes' &&
        room.type !== 'buckets' &&
        room.type !== 'dm' &&
        room.type !== 'groupDm'
      );
  }
}

export function matchExcerpt(text: string, terms: string[]) {
  const normalized = text.replace(/\s+/g, ' ').trim();
  const lower = normalized.toLowerCase();
  const index =
    terms.map((term) => lower.indexOf(term)).find((pos) => pos !== -1) ?? 0;
  const start = Math.max(0, index - 46);
  const end = start + Math.max(160, (terms[0]?.length ?? 0) + 70);
  return (
    (start ? '…' : '') +
    normalized.slice(start, end) +
    (normalized.length > end ? '…' : '')
  );
}

function fileHits(files: FileRow[]) {
  const byId = new Map(files.map((f) => [f.channelId + ':' + f.id, f]));
  return files.map((file) => {
    const path: string[] = [];
    let parentId = file.parentId;
    const visited = new Set<number>();
    while (parentId !== null && !visited.has(parentId)) {
      visited.add(parentId);
      const parent = byId.get(file.channelId + ':' + parentId);
      if (!parent) break;
      path.unshift(parent.title);
      parentId = parent.parentId;
    }
    return {
      ...file,
      snippet: path.join(' › '),
      context: file.mime ?? '',
      score: 0,
    };
  });
}

export function combineSearchHits(
  directory: Directory,
  filters: SearchFilters,
  input: string,
  files: FileRow[],
  indexed: IndexedHit[],
  local: IndexedHit[],
  {
    mentions,
    hiddenPostIds,
    disableNicknames,
  }: {
    mentions?: ReadonlySet<string>;
    hiddenPostIds?: ReadonlySet<string>;
    disableNicknames?: boolean;
  } = {}
): SearchResult[] {
  const { query, words, phrase } = searchTerms(input);
  if (!query) return [];
  const pair =
    !phrase &&
    words.length === 2 &&
    words.every((word) => /^[a-z]+$/.test(word));
  const rooms = new Map(
    directory.rooms
      .filter((room) => matchesScope(room, filters))
      .map((room) => [room.id, room])
  );
  const people = new Map(directory.people.map((person) => [person.id, person]));
  const name = (id: string) => people.get(id)?.name || id;
  const results = new Map<string, SearchResult>();
  const from = filters.from.trim().toLowerCase().replace(/^@/, '');
  for (const hit of [...fileHits(files), ...local, ...indexed]) {
    const room = rooms.get(hit.channelId);
    if (!room || hit.time < filters.since) continue;
    // A DM writ is addressed by its author's ship and time. A cached
    // reply can arrive alone, before the index supplies the parent's ship.
    if (
      hit.kind === 'message' &&
      hit.parentId &&
      !hit.parentAuthor &&
      (room.type === 'dm' || room.type === 'groupDm')
    )
      continue;
    if (
      hit.kind === 'message' &&
      (hiddenPostIds?.has(hit.id) ||
        (hit.parentId && hiddenPostIds?.has(hit.parentId)))
    )
      continue;
    if (
      people.get(room.id)?.blocked ||
      (hit.author && people.get(hit.author)?.blocked)
    )
      continue;
    const author = hit.author ? name(hit.author) : '';
    const authorText = (author + ' ' + (hit.author ?? '')).toLowerCase();
    if (from && !authorText.includes(from)) continue;
    const title = hit.title;
    // Let a folder name qualify a file search, without returning every
    // descendant of a matching folder.
    if (
      (hit.kind === 'file' || hit.kind === 'folder') &&
      !words.some((word) => title.toLowerCase().includes(word))
    )
      continue;
    const snippet =
      hit.kind === 'message' && mentions?.size
        ? hit.snippet.replace(/~[a-z]+(?:-+[a-z]+)*/g, (ship) =>
            mentions.has(ship) ? '@' + name(ship).trim() : ship
          )
        : hit.snippet;
    const body = (title + ' ' + snippet).toLowerCase().replace(/\s+/g, ' ');
    const haystack =
      body +
      ' ' +
      hit.snippet.toLowerCase() +
      ' ' +
      (hit.kind === 'file' || hit.kind === 'folder'
        ? hit.context.toLowerCase() + ' ' + authorText
        : '');
    const exact = body.includes(query);
    if (phrase && !exact && !hit.snippet.toLowerCase().includes(query))
      continue;
    const full = words.every((w) => haystack.includes(w));
    if (!full && hit.score === 0) continue;
    // Two terms contribute less than three points from the index.
    // Prioritize proximity over repetition within the same spelling tier.
    const proximity =
      pair && hit.kind === 'message' && !exact
        ? Math.max(wordPairRank(title, words), wordPairRank(snippet, words))
        : 0;
    const score =
      (title.toLowerCase() === query
        ? 100
        : title.toLowerCase().includes(query)
          ? 85
          : exact
            ? 70
            : full
              ? 50
              : 0) +
      3 * proximity +
      Math.min(9, Math.floor(hit.score / 10000)) +
      Math.min(1, (hit.score % 10000) / 1000);
    const key = [hit.channelId, hit.kind, hit.id].join(':');
    const previous = results.get(key);
    if (previous && previous.score >= score) continue;
    const location = [
      room.groupTitle,
      room.type === 'dm' && disableNicknames
        ? room.id
        : room.title || (room.type === 'dm' ? name(room.id) : room.id),
    ]
      .filter(Boolean)
      .join(' › ');
    results.set(key, {
      ...hit,
      key,
      author: disableNicknames ? (hit.author ?? '') : author,
      authorId: hit.author ?? undefined,
      score,
      groupId: room.groupId ?? undefined,
      location,
      snippet:
        disableNicknames && mentions?.size
          ? matchExcerpt(hit.snippet, [...mentions, ...words])
          : matchExcerpt(snippet, [query, ...words]),
    });
  }
  return [...results.values()].sort(
    (a, b) => b.score - a.score || b.time - a.time || a.key.localeCompare(b.key)
  );
}
