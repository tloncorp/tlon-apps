import {
  convertContent,
  plaintextPreviewOf,
} from '@tloncorp/api/client/postContent';
import type * as db from '@tloncorp/shared/db';
import { useState } from 'react';

import { getAppendedPostIds } from '../PostList/postArrivals';
import type { NativeMessageListArrival } from './NativeMessageList.types';

const NO_ARRIVALS: NativeMessageListArrival[] = [];

const messageFadeIn = { delay: 0, duration: 400 };
const multilineMessageFadeIn = { delay: 100, duration: 550 };

function getMessageFadeIn(content: unknown) {
  try {
    // The stored text preview flattens line breaks. Read the message body so
    // paragraphs, blank lines and inline breaks all get the multiline timing.
    const text = plaintextPreviewOf(convertContent(content, undefined));
    return text.includes('\n') ? multilineMessageFadeIn : messageFadeIn;
  } catch {
    return messageFadeIn;
  }
}

/**
 * The posts that just arrived at the end, to fade in: only while `enabled`
 * held before and after the update, so an initial page or a replaced window
 * appears at once.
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
              .map((post) => ({
                key: post.id,
                ...getMessageFadeIn(post.content),
              })),
    });
  }
  return previous.arrivals;
}
