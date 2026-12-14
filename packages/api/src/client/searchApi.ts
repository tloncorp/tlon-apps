import { da, parse, render } from '@urbit/aura';

import { encodeString } from '../urbit/utils';
import { search, scryRequest } from './requests';

type MessageId = { ship: string; time: string };
type Target =
  | { channel: { nest: string; post: string; reply: string | null } }
  | { chat: { whom: string; id: MessageId; reply: MessageId | null } }
  | { note: { book: string; id: number } };
type Hit = {
  score: number;
  doc: {
    target: Target;
    title: string;
    snippet: string;
    author: string | null;
    time: string;
    context: string;
  };
};
type Page = { hits: Hit[]; total: number; skip: number };
export type IndexedSource = 'channels' | 'chat' | 'notes';
export type IndexStatus = {
  docs: number;
  keys: number;
  pending: number;
  lastIndexed: string;
  rebuilding?: boolean;
};

// A Unix timestamp loses the low bits of an Urbit post id.
const postId = (time: string) => render('ud', parse('da', time));

export function fromSearchHit({ doc, score }: Hit) {
  const { target, title, snippet, author, context } = doc;
  const common = {
    title,
    snippet,
    author,
    context,
    score,
    time: Number(da.toUnix(parse('da', doc.time))),
  };
  if ('note' in target) {
    return {
      ...common,
      kind: 'note' as const,
      channelId: 'notes/' + target.note.book,
      id: target.note.id,
    };
  }
  if ('channel' in target) {
    const { nest, post, reply } = target.channel;
    return {
      ...common,
      kind: 'message' as const,
      channelId: nest,
      id: postId(reply ?? post),
      parentId: reply ? postId(post) : undefined,
      parentAuthor: undefined,
    };
  }
  const { whom, id, reply } = target.chat;
  return {
    ...common,
    kind: 'message' as const,
    channelId: whom,
    id: postId((reply ?? id).time),
    parentId: reply ? postId(id.time) : undefined,
    parentAuthor: id.ship,
  };
}
export type IndexedHit = ReturnType<typeof fromSearchHit>;

export function getSearchIndexStatus() {
  return scryRequest(search.status)<IndexStatus>({});
}
export async function searchIndex(
  query: string,
  skip = 0,
  filters: {
    source?: IndexedSource;
    scope?: string;
    author?: string;
    since?: number;
  } = {},
  count = 50
) {
  const params = {
    query: encodeString(query),
    source: filters.source ?? 'all',
    scope: filters.scope ? encodeString(filters.scope) : 'all',
    who: filters.author ?? 'all',
    since: filters.since ? render('da', da.fromUnix(filters.since)) : 'all',
    skip: render('ud', BigInt(skip)),
    count: render('ud', BigInt(count)),
  };
  // On hosted ships, small gzipped responses can close the connection.
  // Keep it reusable while typing. Larger pages still use compression.
  const page = await scryRequest(search.matches)<Page>(params, {
    uncompressed: skip === 0 && count <= 5,
  });
  const next = page.skip + page.hits.length;
  return {
    hits: page.hits.map(fromSearchHit),
    next: page.hits.length && next < page.total ? next : undefined,
  };
}
