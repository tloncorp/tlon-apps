import { da, parse, render } from '@urbit/aura';

import type * as ub from '../urbit';
import { getCanonicalPostId, parseGroupId } from './apiUtils';
import { getTextContent } from './postContent';
import { scryRequest, stretches, subscribeRequest } from './requests';

// %stretches keeps each group's activity on the ship: closed stretches of
// talk and posts that mention us (docs/backend/desk/app/stretches.md).

/** A stretch or a mention from a group's feed on the ship. */
export interface StretchItem {
  /** A stretch's channel, thread and first post; a mention's post. */
  id: string;
  /** When it was filed, or for an open stretch when it will close. */
  at: number;
  isMention: boolean;
  groupId: string;
  channelId: string;
  parentId: string | null;
  firstPostId: string;
  lastPostId: string;
  count: number;
  /** Most recent first. */
  authorIds: string[];
  firstAt: number;
  lastAt: number;
  previewText: string | null;
}

export type StretchesEvent =
  | { type: 'item'; item: StretchItem }
  | { type: 'ready' }
  | { type: 'unknown' };

const daToUnix = (text: string) => Number(da.toUnix(parse('da', text)));
const unixToDa = (ms: number) => render('da', da.fromUnix(ms));

function postIdOf(key: ub.StretchesMessageKey) {
  return getCanonicalPostId(key.time);
}

function authorOf(key: ub.StretchesMessageKey) {
  return key.id.split('/')[0];
}

function toItem(at: string, item: ub.StretchesItem): StretchItem {
  if ('stretch' in item) {
    const s = item.stretch;
    const parentId = s.stream.parent ? postIdOf(s.stream.parent) : null;
    const firstPostId = postIdOf(s.first);
    return {
      id: `${s.stream.channel}:${parentId ?? ''}:${firstPostId}`,
      at: daToUnix(at),
      isMention: false,
      groupId: s.group,
      channelId: s.stream.channel,
      parentId,
      firstPostId,
      lastPostId: postIdOf(s.last),
      count: s.count,
      authorIds: s.authors,
      firstAt: daToUnix(s.start),
      lastAt: daToUnix(s.end),
      previewText: getTextContent(s.preview) || null,
    };
  }
  const m = item.mention;
  const postId = postIdOf(m.key);
  const sentAt = daToUnix(at);
  return {
    id: `mention:${m.stream.channel}:${postId}`,
    at: sentAt,
    isMention: true,
    groupId: m.group,
    channelId: m.stream.channel,
    parentId: m.stream.parent ? postIdOf(m.stream.parent) : null,
    firstPostId: postId,
    lastPostId: postId,
    count: 1,
    authorIds: [authorOf(m.key)],
    firstAt: sentAt,
    lastAt: sentAt,
    previewText: getTextContent(m.content) || null,
  };
}

function toItems(filed: ub.StretchesFiled) {
  return filed.map(({ at, item }) => toItem(at, item));
}

function hostAndName(groupId: string) {
  const { host, name } = parseGroupId(groupId);
  return { host, name };
}

/** The newest `count` items filed before `before`, newest first. */
export async function getStretchesFeed(
  groupId: string,
  { count, before }: { count: number; before: number }
) {
  const filed = await scryRequest(stretches.feed)<ub.StretchesFiled>({
    ...hostAndName(groupId),
    count,
    before: unixToDa(before),
  });
  return toItems(filed);
}

/** The items filed between `from` and `to`, oldest first. */
export async function getStretchesRange(
  groupId: string,
  { from, to }: { from: number; to: number }
) {
  const filed = await scryRequest(stretches.range)<ub.StretchesFiled>({
    ...hostAndName(groupId),
    from: unixToDa(from),
    to: unixToDa(to),
  });
  return toItems(filed);
}

/** The group's stretches still taking posts. */
export async function getOpenStretches(groupId: string) {
  const filed = await scryRequest(stretches.open)<ub.StretchesFiled>(
    hostAndName(groupId)
  );
  return toItems(filed);
}

export function subscribeToStretches(handler: (event: StretchesEvent) => void) {
  return subscribeRequest(stretches.updates)<ub.StretchesUpdate>(
    {},
    (update) => {
      if ('open' in update) {
        handler({
          type: 'item',
          item: toItem(update.open.at, { stretch: update.open.stretch }),
        });
      } else if ('close' in update) {
        handler({
          type: 'item',
          item: toItem(update.close.at, update.close.item),
        });
      } else if ('ready' in update) {
        handler({ type: 'ready' });
      } else {
        handler({ type: 'unknown' });
      }
    }
  );
}
