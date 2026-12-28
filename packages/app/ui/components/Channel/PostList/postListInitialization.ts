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

export function getPostListInitialization({
  anchorKey,
  anchorIndex,
  didTimeoutWaitingForAnchor = false,
  isLoading = false,
}: {
  anchorKey?: string;
  anchorIndex: number;
  didTimeoutWaitingForAnchor?: boolean;
  isLoading?: boolean;
}) {
  // LegendList reads its initial scroll target only during mount, so the key
  // advances when an awaited anchor resolves (or falls back). This is a v1
  // bridge until readiness can be driven by measured-row quiescence.
  if (!anchorKey) {
    return {
      isAnchorReady: true,
      mountKey: 'latest',
      shouldStartAnchorTimeout: false,
    };
  }

  const resolution = didTimeoutWaitingForAnchor
    ? 'fallback'
    : anchorIndex !== -1
      ? 'ready'
      : 'waiting';
  return {
    isAnchorReady: resolution !== 'waiting',
    mountKey: `anchor:${anchorKey}:${resolution}`,
    shouldStartAnchorTimeout: resolution === 'waiting' && !isLoading,
  };
}

/**
 * getPostListInitialization, giving up on an anchor that has not arrived a
 * while after loading settled. `scopeKey` names the conversation and anchor; a
 * new one waits afresh.
 */
export function usePostListInitialization({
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
  const didTimeoutWaitingForAnchor = timedOutScopeKey === scopeKey;
  const initialization = getPostListInitialization({
    anchorKey,
    anchorIndex,
    didTimeoutWaitingForAnchor,
    isLoading,
  });
  const { shouldStartAnchorTimeout } = initialization;

  useEffect(() => {
    if (!shouldStartAnchorTimeout) {
      return;
    }

    // Query failures switch ChannelScreen back to newest mode. A cache-backed
    // query can appear settled while its around-cursor fetch and cache updates
    // are still arriving, so wait briefly before falling back here.
    const timeout = setTimeout(() => {
      setTimedOutScopeKey(scopeKey);
    }, ANCHOR_RESOLUTION_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [scopeKey, shouldStartAnchorTimeout]);

  useLayoutEffect(() => {
    setTimedOutScopeKey(null);
  }, [scopeKey]);

  return { ...initialization, didTimeoutWaitingForAnchor };
}
