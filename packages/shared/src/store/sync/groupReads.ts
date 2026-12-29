import type { GroupUpdate } from '@tloncorp/api';

import {
  type QueryCtx,
  batchEffects,
  withTransactionCtx,
} from '../../db/query';
import { getClientGeneration } from '../session';
import { type SyncCtx, syncQueue } from '../syncQueue';

type GroupSync = {
  signal: SyncCtx['abortSignal'];
  writing: boolean;
};

type GroupReads = {
  generation: number;
  version: number;
  rosterVersion: number;
  lightSyncedAt: number;
  light?: GroupSync;
  whole?: GroupSync;
};

const groups = new Map<string, GroupReads>();

export function groupReads(id: string) {
  const generation = getClientGeneration();
  let reads = groups.get(id);
  if (reads?.generation !== generation) {
    reads = { generation, version: 0, rosterVersion: 0, lightSyncedAt: 0 };
    groups.set(id, reads);
  }
  return reads;
}

function updatedGroupId(update: GroupUpdate) {
  switch (update.type) {
    case 'addChannel':
    case 'updateChannel':
      return update.channel.groupId;
    case 'addGroup':
      return update.group.id;
    case 'groupJoinRequest':
      return update.request.groupId;
    case 'setUnjoinedGroups':
    case 'unknown':
    case 'joinChannel':
    case 'leaveChannel':
    case 'flagGroupPost':
      return;
    default:
      return update.groupId;
  }
}

export function noteGroupUpdate(update: GroupUpdate) {
  const id = updatedGroupId(update);
  if (!id) return;
  const reads = groups.get(id);
  if (!reads) return;
  switch (update.type) {
    case 'deleteGroup':
      groups.delete(id);
      return;
    case 'addGroup':
    case 'addGroupMembers':
    case 'removeGroupMembers':
    case 'banGroupMembers':
    case 'addGroupMembersToRole':
    case 'removeGroupMembersFromRole':
    case 'deleteRole':
      // A join and a leave can leave identical snapshots on either side of
      // a page that still contains the departed member.
      reads.rosterVersion++;
  }
  reads.version++;
}

export type GroupReadCtx = {
  abandoned: () => boolean;
  clientChanged: () => boolean;
  store: (write: (ctx: QueryCtx) => Promise<void>) => Promise<boolean>;
};

const clientChange = new Error('Account changed during a group write');

export async function readGroup<T>(
  id: string,
  ctx: SyncCtx | undefined,
  kind: 'light' | 'whole' | 'page',
  run: (ctx: GroupReadCtx) => Promise<T>
): Promise<T> {
  const reads = groupReads(id);
  const request = { signal: ctx?.abortSignal, writing: false };
  if (kind !== 'page') reads[kind] = request;
  const clientChanged = () => reads.generation !== getClientGeneration();
  const abandoned = () =>
    clientChanged() ||
    ctx?.abortSignal?.aborted ||
    groups.get(id) !== reads ||
    (kind !== 'page' && reads[kind] !== request);
  const version = () => (kind === 'page' ? reads.rosterVersion : reads.version);
  const label = kind === 'page' ? 'syncGroupMembersPage' : 'syncGroup';

  async function attempt(mayRetry: boolean): Promise<T> {
    request.writing = false;
    const before = version();
    const stale = () => version() !== before || abandoned();
    const superseded = () =>
      !request.writing && !abandoned() && version() !== before;
    const store: GroupReadCtx['store'] = async (write) => {
      if (stale()) return false;
      return batchEffects(label, (ctx) =>
        withTransactionCtx(ctx, async (tx) => {
          // A live write can queue while a response waits for SQLite. Once
          // admitted, the entire snapshot lands before the next live write.
          if (stale()) return false;
          request.writing = true;
          // A whole response also covers any earlier light request. Keep
          // that request alive until the whole sync can no longer be cancelled.
          if (kind === 'whole') delete reads.light;
          await write(tx);
          if (clientChanged()) throw clientChange;
          return true;
        })
      ).catch((error) => {
        // Roll back a write interrupted by logout without retrying on the new account.
        if (error === clientChange) return false;
        throw error;
      });
    };
    try {
      const result = await run({ abandoned, clientChanged, store });
      if (!superseded()) return result;
      if (!mayRetry) {
        // Don't advance a page cursor or report a complete roster to a
        // caller waiting for every seat when the response wasn't stored.
        if (kind === 'page')
          throw new Error('Roster changed while loading a page');
        if (ctx?.retry) throw new Error('Group changed while syncing');
        return result;
      }
    } catch (error) {
      if (!mayRetry || !superseded()) throw error;
    }
    return attempt(false);
  }

  try {
    // Start the version check when the queue actually runs the job. Callers
    // with a retry policy already have a bounded budget for stale reads.
    return await syncQueue.add(label, ctx, () => attempt(!ctx?.retry));
  } finally {
    if (kind !== 'page' && reads[kind] === request) delete reads[kind];
  }
}
