import { useInfiniteQuery } from '@tanstack/react-query';
import { searchChannel } from '@tloncorp/api';
import { da } from '@urbit/aura';
import { useEffect, useMemo } from 'react';

import { createDevLogger } from '../debug';
import { useAttachAuthorToPosts } from './useAttachAuthorToPosts';

const MIN_RESULT_LOAD_THRESHOLD = 20;

const logger = createDevLogger('channel search', true);

export function useChannelSearch(channelId: string, query: string) {
  const {
    results,
    searchedThroughDate,
    parentAuthorIds,
    isLoading: apiLoading,
    isError: apiError,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteChannelSearch(channelId, query);

  const posts = useAttachAuthorToPosts(results);

  // Makes sure we load enough results to fill the screen before relying on infinite scroll
  useEffect(() => {
    if (
      results.length < MIN_RESULT_LOAD_THRESHOLD &&
      hasNextPage &&
      !apiLoading
    ) {
      fetchNextPage();
    }
  }, [results, hasNextPage, apiLoading, fetchNextPage]);

  return {
    posts,
    parentAuthorIds,
    searchedThroughDate,
    loading: apiLoading,
    errored: apiError,
    hasMore: hasNextPage,
    loadMore: fetchNextPage,
  };
}

export function useInfiniteChannelSearch(channelId: string, query: string) {
  const { data, ...rest } = useInfiniteQuery({
    queryKey: ['channel', channelId, 'search', query],
    enabled: query !== '',
    queryFn: async ({ pageParam }) => {
      logger.log(`searching`, query, pageParam);
      const response = await searchChannel({
        channelId,
        query,
        cursor: pageParam,
      });
      logger.log(`got result page`, response.posts.length);

      return response;
    },
    initialPageParam: '',
    getNextPageParam: (lastPage) => {
      if (lastPage.cursor === null) return undefined;
      return lastPage.cursor;
    },
  });

  const results = useMemo(
    () =>
      data?.pages
        .flatMap((page) => page.posts)
        .sort((a, b) => b.sentAt - a.sentAt) ?? [],
    [data]
  );

  const searchedThroughDate = useMemo(() => {
    const params = data?.pages ?? [];
    const lastValidCursor = params.findLast(
      (page) => page.cursor !== null
    )?.cursor;
    return lastValidCursor
      ? new Date(da.toUnix(BigInt(lastValidCursor)))
      : null;
  }, [data]);

  const parentAuthorIds = useMemo(
    () =>
      Object.assign(
        {},
        ...(data?.pages ?? []).map((page) => page.parentAuthorIds)
      ) as Record<string, string>,
    [data]
  );

  return {
    ...rest,
    parentAuthorIds,
    results,
    searchedThroughDate,
  };
}
