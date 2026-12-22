import { useEffect, useLayoutEffect, useState } from 'react';

import type { ScrollAnchor } from '../scrollerTypes';

const ANCHOR_RESOLUTION_TIMEOUT_MS = 2_000;

export function getPostListAnchorKey(anchor?: ScrollAnchor | null) {
  return anchor ? `${anchor.type}:${anchor.postId}` : undefined;
}

export function getPostListScopeKey(
  channelId: string,
  anchor?: ScrollAnchor | null
) {
  return `${channelId}:${getPostListAnchorKey(anchor) ?? 'latest'}`;
}

/**
 * Whether to give up on an anchor that has not arrived a while after loading
 * settled. `scopeKey` names the conversation and anchor; a new one waits
 * afresh.
 */
export function useAnchorTimeout({
  scopeKey,
  anchorKey,
  anchorIndex,
  isLoading = false,
}: {
  scopeKey: string;
  anchorKey?: string;
  anchorIndex: number;
  isLoading?: boolean;
}) {
  const [timedOutScopeKey, setTimedOutScopeKey] = useState<string | null>(null);
  const didTimeout = timedOutScopeKey === scopeKey;
  const isWaiting =
    !!anchorKey && anchorIndex === -1 && !isLoading && !didTimeout;

  useEffect(() => {
    if (!isWaiting) {
      return;
    }

    // Query failures switch ChannelScreen back to newest mode. A cache-backed
    // query can appear settled while its around-cursor fetch and cache updates
    // are still arriving, so wait briefly before falling back here.
    const timeout = setTimeout(() => {
      setTimedOutScopeKey(scopeKey);
    }, ANCHOR_RESOLUTION_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [isWaiting, scopeKey]);

  useLayoutEffect(() => {
    setTimedOutScopeKey(null);
  }, [scopeKey]);

  return didTimeout;
}
