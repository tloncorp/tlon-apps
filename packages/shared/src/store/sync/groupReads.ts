import type { GroupUpdate } from '@tloncorp/api';

import {
  type QueryCtx,
  batchEffects,
  withTransactionCtx,
} from '../../db/query';
import { createDeferred } from '../../utils/deferred';
import { getClientGeneration } from '../session';
import type { SyncCtx } from '../syncQueue';

type GroupRead = {
  groupId: string;
  kind: 'group' | 'whole' | 'page';
  generation: number;
  changed: boolean;
  deleted: boolean;
  signal: SyncCtx['abortSignal'];
  writing?: Promise<void>;
};

const pending = new Set<GroupRead>();

function abandoned(read: GroupRead) {
  return (
    read.deleted ||
    read.signal?.aborted ||
    read.generation !== getClientGeneration()
  );
}

export type GroupSyncOptions = { force?: boolean; wholeRoster?: boolean };

export function coalesceGroupSync(
  groupId: string,
  ctx: SyncCtx | undefined,
  { force, wholeRoster }: GroupSyncOptions = {}
) {
  let covered = false;
  for (const read of pending) {
    if (read.groupId !== groupId || read.kind === 'page' || abandoned(read)) {
      continue;
    }
    // A whole sync serves any caller, but a light one can't serve a caller
    // that needs every seat. Both can be in flight when a change lands.
    if (force) {
      read.changed = true;
      // Closing a screen must not cancel a refresh requested by a live event.
      if (read.signal && read.signal !== ctx?.abortSignal) continue;
    }
    if (!wholeRoster || read.kind === 'whole') covered = true;
  }
  return covered;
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
    // These events don't overwrite fields reconciled by insertGroups.
    case 'joinChannel':
    case 'flagGroupPost':
    case 'deleteGroupToken':
      return;
    default:
      return 'groupId' in update ? update.groupId : undefined;
  }
}

export async function noteGroupUpdate(update: GroupUpdate) {
  if (!pending.size) return;
  const groupId = updatedGroupId(update);
  const rosterChanged =
    update.type === 'addGroup' ||
    update.type === 'addGroupMembers' ||
    update.type === 'removeGroupMembers' ||
    update.type === 'banGroupMembers' ||
    update.type === 'addGroupMembersToRole' ||
    update.type === 'removeGroupMembersFromRole' ||
    update.type === 'deleteRole';
  const writes: Promise<void>[] = [];
  for (const read of pending) {
    if (read.groupId !== groupId || read.generation !== getClientGeneration()) {
      continue;
    }
    if (
      read.kind === 'page' &&
      !rosterChanged &&
      update.type !== 'deleteGroup'
    ) {
      continue;
    }
    if (update.type === 'deleteGroup') {
      read.deleted = true;
    } else {
      read.changed = true;
    }
    if (read.writing) writes.push(read.writing);
  }
  // A live delete can be a plain SQL statement. Wait for an active write
  // to commit or roll back so the delete wins, without waiting for a fetch.
  if (writes.length) await Promise.all(writes);
}

export type GroupReadCtx = {
  stale: () => boolean;
  refresh: boolean;
  store: (write: (ctx: QueryCtx) => Promise<void>) => Promise<void>;
};

// A burst of events during one request needs one fresh read. Comparing rows
// alone misses changes that cancel each other out, such as a member joining
// and leaving while a page that includes them is in flight.
export async function readLatestGroup<T>(
  groupId: string,
  ctx: SyncCtx | undefined,
  kind: GroupRead['kind'],
  run: (ctx: GroupReadCtx) => Promise<T>
): Promise<T> {
  const read: GroupRead = {
    groupId,
    generation: getClientGeneration(),
    signal: ctx?.abortSignal,
    kind,
    changed: false,
    deleted: false,
  };
  const stale = () => read.changed || abandoned(read);
  const label = kind === 'page' ? 'syncGroupMembersPage' : 'syncGroup';
  const store: GroupReadCtx['store'] = async (write) => {
    const finished = createDeferred<void>();
    try {
      await batchEffects(label, (ctx) =>
        withTransactionCtx(ctx, async (tx) => {
          // Updates can land while this response waits for the writer.
          if (stale()) return;
          read.writing = finished.promise;
          await write(tx);
        })
      );
    } finally {
      read.writing = undefined;
      finished.resolve();
    }
  };
  pending.add(read);
  try {
    let refresh = false;
    for (;;) {
      read.changed = false;
      try {
        const result = await run({ stale, refresh, store });
        if (!read.changed || abandoned(read)) return result;
      } catch (error) {
        // A failed, superseded request still owes its caller the fresh read.
        if (!read.changed || abandoned(read)) throw error;
      }
      refresh = true;
    }
  } finally {
    // The queue can reject on abort while its action is still writing.
    if (read.writing) await read.writing;
    pending.delete(read);
  }
}
