import type * as db from '@tloncorp/shared/db';
import { useState } from 'react';

import { getAppendedPostIds } from '../PostList/postArrivals';
import { getMessageFadeIn } from '../PostList/usePostArrivalAnimation';
import type { NativeMessageListArrival } from './NativeMessageList.types';

const NO_ARRIVALS: NativeMessageListArrival[] = [];

/**
 * The posts that just arrived at the end, faded in as PostList's
 * usePostArrivalAnimation fades them: only while `enabled` held before and
 * after the update, so an initial page or a replaced window appears at once.
 */
export function useNativeArrivals(
  posts: db.Post[],
  enabled: boolean
): NativeMessageListArrival[] {
  const [previous, setPrevious] = useState({
    posts,
    enabled,
    arrivals: NO_ARRIVALS,
  });
  // Classified while rendering, so the new rows reach the list with theirs.
  if (previous.posts !== posts || previous.enabled !== enabled) {
    const ids =
      enabled && previous.enabled
        ? getAppendedPostIds(
            previous.posts.map((post) => ({ post })),
            posts.map((post) => ({ post }))
          )
        : new Set<string>();
    setPrevious({
      posts,
      enabled,
      arrivals:
        ids.size === 0
          ? NO_ARRIVALS
          : posts
              .filter((post) => ids.has(post.id))
              .map((post) => {
                const fade = getMessageFadeIn(post.content);
                return {
                  key: post.id,
                  delay: fade.delay ?? 0,
                  duration: fade.duration ?? 300,
                };
              }),
    });
  }
  return previous.arrivals;
}
