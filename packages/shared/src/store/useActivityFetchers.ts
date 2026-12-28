import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { useMemo } from 'react';

import * as db from '../db';
import { queryClient } from '../db/reactQuery';
import { createDevLogger } from '../debug';
import * as logic from '../logic';
import { persistUnreads } from './activityActions';
import { useKeyFromQueryDeps } from './useKeyFromQueryDeps';

const logger = createDevLogger('useInfiniteBucketedActivity', false);

export interface ActivityFetcher {
  canFetchMoreActivity: boolean;
  canFillFilteredPage: boolean;
  fetchMoreActivity: () => void;
  isFetching: boolean;
  activity: logic.SourceActivityEvents[];
}

export interface BucketFetchers {
  all: ActivityFetcher;
  mentions: ActivityFetcher;
  replies: ActivityFetcher;
}

export const INFINITE_ACTIVITY_QUERY_KEY = 'useInfiniteBucketedActivity';

export function resetActivityFetchers() {
  logger.log('resetting activity fetchers');
  const fetchers = ['all', 'mentions', 'replies'];
  for (const fetcher in fetchers) {
    queryClient.setQueryData([INFINITE_ACTIVITY_QUERY_KEY, fetcher], () => {
      return {
        pages: [],
        pageParams: [],
      };
    });
  }
  queryClient.invalidateQueries({
    queryKey: [INFINITE_ACTIVITY_QUERY_KEY],
  });
}

interface PageParam {
  cursor: number | null;
  existingSourceIds: string[];
}

export function useInfiniteBucketedActivity(
  bucket: db.ActivityBucket
): ActivityFetcher {
  const infiniteQuery = useInfiniteQuery({
    queryKey: [INFINITE_ACTIVITY_QUERY_KEY, bucket],
    queryFn: async ({
      pageParam,
    }: {
      pageParam: PageParam;
    }): Promise<logic.SourceActivityEvents[]> => {
      const { cursor = null, existingSourceIds } = pageParam ?? {
        cursor: null,
        existingSourceIds: [],
      };
      logger.log(`query fn running`, bucket, pageParam);

      // check DB for all activity events in the bucket AFTER the specified cursor timestamp
      const events = await db.getBucketedActivityPage({
        bucket,
        startCursor: cursor,
        existingSourceIds,
      });
      logger.log('got events from db', events.length, events);

      // if we have some events, return them
      if (events.length > 0) {
        return events;
      }

      // if we don't, hit the api with the given cursor
      const apiResponse = await api.getPagedActivityByBucket({
        bucket,
        cursor: cursor ?? Date.now(),
      });
      logger.log('fetched next page from API', apiResponse);

      // if we got some stuff, insert it into the DB & update the cusor
      if (apiResponse.events.length > 0) {
        await db.insertActivityEvents(apiResponse.events);
        await persistUnreads({ unreads: apiResponse.relevantUnreads });
        const events = await db.getBucketedActivityPage({
          bucket,
          startCursor: cursor,
          existingSourceIds,
        });
        logger.log('new DB page after fetching', events.length, events);
        return events;
      }

      // if we got nothing, we're at the end. That's all the activity!
      logger.log(`no more activity for bucket ${bucket}`);
      return [];
    },
    initialPageParam: { existingSourceIds: [], cursor: null } as PageParam,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage === null || lastPage.length === 0) {
        return null;
      }

      const cursor = lastPage[lastPage.length - 1].newest.timestamp;
      const existingSourceIds = allPages.flatMap((page) =>
        page.flatMap((item) => item.sourceId)
      );
      return {
        cursor,
        existingSourceIds,
      };
    },
    // never fetch newer, we only load older or pull to refresh and reset
    getPreviousPageParam: () => null,
  });

  const canFetchMoreActivity = useMemo(
    () => infiniteQuery.hasNextPage,
    [infiniteQuery.hasNextPage]
  );
  const fetchMoreActivity = useMemo(
    () => infiniteQuery.fetchNextPage,
    [infiniteQuery.fetchNextPage]
  );

  const isFetching = useMemo(
    () => infiniteQuery.isFetchingNextPage,
    [infiniteQuery.isFetchingNextPage]
  );

  // Activity pages outlive membership changes. Share one local read across
  // all tabs and keep the original pages intact for pagination and rejoining.
  const { data: accessIds } = useQuery({
    queryKey: [
      'activityAccessIds',
      useKeyFromQueryDeps(db.getActivityAccessIds),
    ],
    queryFn: () => db.getActivityAccessIds(),
    gcTime: 0,
  });
  const sources = useMemo(
    () => infiniteQuery.data?.pages.flat() ?? [],
    [infiniteQuery.data?.pages]
  );
  const activity = useMemo(() => {
    const joined = new Set(accessIds);
    // Moderation reports from different channels can share a group source.
    return sources
      .flatMap((source) => {
        const all = source.all.filter(
          (event) =>
            !event.groupId || joined.has(event.channelId ?? event.groupId)
        );
        const newest = all[0];
        return newest ? [{ ...source, all, newest, type: newest.type }] : [];
      })
      .sort((a, b) => b.newest.timestamp - a.newest.timestamp);
  }, [sources, accessIds]);

  return {
    canFetchMoreActivity,
    canFillFilteredPage:
      !!accessIds &&
      sources.length > activity.length &&
      canFetchMoreActivity &&
      !infiniteQuery.isFetching &&
      !infiniteQuery.isError,
    fetchMoreActivity,
    isFetching,
    activity,
  };
}
