import type { InfiniteData } from '@tanstack/react-query';

import * as db from '../../db';
import type { CursorPageParam } from './normalizeCursor';

export const queryKeyPrefix = ['channelPosts'];
export const NEWEST_SYNC_COUNT = 50;

export type PageParam = CursorPageParam & {
  syncCount?: number;
};

type PaginationPost = {
  sequenceNum?: number | null;
};

export function getOlderPageParam(
  posts: PaginationPost[],
  options: { channelId: string; count?: number },
  page?: db.GetSequencedPostsOptions
): PageParam | undefined {
  const oldestPost = posts.at(-1);
  const cursorSequenceNum = oldestPost?.sequenceNum;

  // Local/optimistic posts do not have a server sequence and cannot anchor a
  // history request. Sequence 1 is the beginning of the channel.
  if (cursorSequenceNum == null || cursorSequenceNum <= 1) {
    return undefined;
  }

  // A cached preview can be the only contiguous part of the newest page.
  // Fill the rest in one trip to the ship, but keep the local render size.
  const count = options.count ?? 50;
  const remaining =
    page?.mode === 'newest' ? NEWEST_SYNC_COUNT - posts.length : 0;
  return {
    channelId: options.channelId,
    count,
    ...(remaining > count ? { syncCount: remaining } : {}),
    mode: 'older',
    cursorSequenceNum,
  };
}

export function getLatestChannelPostsInitialPage<
  TPage extends { fetchedAt: number },
  TPageParam extends {
    mode?: unknown;
    cursorPostId?: unknown;
    count?: unknown;
  },
>(
  queryKey: readonly (string | boolean | null | undefined)[],
  initialPageParam: TPageParam
): InfiniteData<TPage, TPageParam> | undefined {
  let latestPageFetchedAt = -1;
  let latestData: InfiniteData<TPage, TPageParam> | undefined;
  let latestInitialPageIndex = -1;

  // The prefix consists only of scalars. Check the mount suffix and prefix
  // together without recursively matching every unrelated cached query.
  for (const query of db.queryClient.getQueryCache().getAll()) {
    if (
      query.queryKey.length !== queryKey.length + 1 ||
      !queryKey.every((part, i) => query.queryKey[i] === part)
    ) {
      continue;
    }

    if (query.state.data === undefined) {
      continue;
    }

    const data = query.state.data as InfiniteData<TPage, TPageParam>;
    const initialPageIndex = data.pageParams.findIndex(
      (pageParam) =>
        pageParam.mode === initialPageParam.mode &&
        pageParam.cursorPostId === initialPageParam.cursorPostId &&
        pageParam.count === initialPageParam.count
    );
    if (
      initialPageIndex !== -1 &&
      data.pages[initialPageIndex].fetchedAt > latestPageFetchedAt
    ) {
      latestPageFetchedAt = data.pages[initialPageIndex].fetchedAt;
      latestData = data;
      latestInitialPageIndex = initialPageIndex;
    }
  }

  if (!latestData) {
    return undefined;
  }

  return {
    ...latestData,
    pages: latestData.pages.slice(
      latestInitialPageIndex,
      latestInitialPageIndex + 1
    ),
    pageParams: latestData.pageParams.slice(
      latestInitialPageIndex,
      latestInitialPageIndex + 1
    ),
  };
}

export const clearChannelPostsQueries = () => {
  db.queryClient.invalidateQueries({ queryKey: queryKeyPrefix });
};
