import type { ConversationBotRun } from '@tloncorp/api';
import * as store from '@tloncorp/shared/store';
import { useEffect, useMemo, useRef } from 'react';

import { useCurrentUserId } from '../../../contexts/appDataContext';
import { useConversationComputingState } from '../useConversationComputingState';
import { FINAL_STATUSES, type ContextLensStatus } from './types';

export function isRunning(row: ConversationBotRun) {
  return row.status === 'running' || row.status === 'queued';
}

// Harness ends computation before confirming delivery. "Delivering" is a
// valid detail for a finished computation and still polls for its receipt.
export function laggingRunSource(
  row: ConversationBotRun,
  status: ContextLensStatus
) {
  const computing = status !== 'delivering' && !FINAL_STATUSES.has(status);
  if (isRunning(row) === computing) return null;
  return computing ? 'detail' : 'list';
}

// Presence wakes the owner read. It never supplies a run ID or permission.
// Both views consume the same snapshot until its replacement is ready.
export function useConversationRunIndex(
  channelId?: string,
  threadId?: string,
  focused = true
) {
  const owner = useCurrentUserId();
  const local = store.useVirtualBotIds(owner, focused);
  const enabled = Boolean(
    focused &&
    channelId &&
    local?.length &&
    (channelId.startsWith('chat/') || local.includes(channelId))
  );
  const query = store.useConversationBotRuns(
    owner,
    channelId,
    threadId,
    enabled
  );
  const data = enabled && !query.isError ? query.data : undefined;
  const rows = useMemo(() => {
    const visible = data?.filter((row) => local?.includes(row.botShip)) ?? [];
    // Keep active moons in the same stable order as the Thinking row.
    return visible.sort((left, right) => {
      const live = Number(isRunning(right)) - Number(isRunning(left));
      if (live) return live;
      if (!isRunning(left)) return right.createdAt - left.createdAt;
      return (
        left.botShip.localeCompare(right.botShip) ||
        Number(left.status === 'queued') - Number(right.status === 'queued') ||
        right.createdAt - left.createdAt
      );
    });
  }, [data, local]);

  // Keep private previews and Lens IDs inside the inspector. Only a
  // successful, scoped read can replace a moon's public computing status.
  const activity = useMemo(() => {
    if (!data || !channelId || !local) return;
    const active = new Map<string, Set<string | null>>();
    for (const row of rows) {
      if (!isRunning(row)) continue;
      const surfaces = active.get(row.botShip) ?? new Set<string | null>();
      surfaces.add(row.threadId);
      active.set(row.botShip, surfaces);
    }
    return { channelId, threadId, local, active };
  }, [data, channelId, threadId, local, rows]);

  const working = useConversationComputingState(
    enabled && channelId ? channelId : '',
    threadId
  );
  const key =
    working?.ships
      .filter((item) => local?.includes(item.ship))
      .map((item) => [item.ship, ...(item.surfaces ?? [])].join(':'))
      .join('/') ?? '';
  const scope = enabled ? JSON.stringify([owner, channelId, threadId]) : null;
  const previous = useRef({ scope, key });
  const refetch = query.refetch;
  const pending = query.isLoading;
  useEffect(() => {
    // A refetch during the first read would join the old request. Save
    // changes during load but don't repeat the read that opens Lens.
    const same = previous.current.scope === scope;
    if (same && pending) return;
    const changed = same && previous.current.key !== key;
    previous.current = { scope, key };
    if (scope && changed) void refetch();
  }, [refetch, scope, key, pending]);

  return {
    rows,
    activity,
    refetch,
    loading: enabled && query.isLoading,
    error: enabled && query.isError,
  };
}

export type ConversationRunIndex = ReturnType<typeof useConversationRunIndex>;
