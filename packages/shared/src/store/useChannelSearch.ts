import { useInfiniteQuery } from '@tanstack/react-query';
import { searchChannel } from '@tloncorp/api';
import { da } from '@urbit/aura';
import { useEffect, useMemo } from 'react';

import type { Contact } from '../db';
import { createDevLogger } from '../debug';
import { searchToken } from './channelSearchText';
import { useAttachAuthorToPosts } from './useAttachAuthorToPosts';

const MIN_RESULT_LOAD_THRESHOLD = 20;

const logger = createDevLogger('channel search', true);

export function useChannelSearch(
  channelId: string,
  query: string,
  contacts?: readonly Pick<Contact, 'nickname'>[] | null
) {
  const token = useMemo(
    () =>
      channelId.startsWith('chat/') ? searchToken(query, contacts) : query,
    [channelId, query, contacts]
  );
  const {
    results,
    searchedThroughDate,
    parentAuthorIds,
    isFetching: apiLoading,
    isError: apiError,
    refetch,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteChannelSearch(channelId, token);

  const {
    posts,
    loading: contactsLoading,
    errored: contactsError,
    retry: retryContacts,
  } = useAttachAuthorToPosts(results, token === query ? undefined : query);
  const loading = apiLoading || contactsLoading;
  const errored = apiError || contactsError;

  // Makes sure we load enough results to fill the screen before relying on infinite scroll
  useEffect(() => {
    if (
      posts.length < MIN_RESULT_LOAD_THRESHOLD &&
      hasNextPage &&
      !loading &&
      !errored
    ) {
      fetchNextPage({ cancelRefetch: false });
    }
  }, [posts.length, hasNextPage, loading, errored, fetchNextPage]);

  return {
    posts,
    parentAuthorIds,
    searchedThroughDate,
    loading,
    errored,
    hasMore: hasNextPage,
    loadMore: () => fetchNextPage({ cancelRefetch: false }),
    retry: () => {
      if (loading) return;
      if (contactsError) retryContacts({ cancelRefetch: false });
      // A failed cursor request must not discard the loaded pages.
      if (apiError && hasNextPage) {
        fetchNextPage({ cancelRefetch: false });
      } else if (apiError) {
        refetch({ cancelRefetch: false });
      }
    },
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
