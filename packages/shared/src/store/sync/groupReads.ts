import type { GroupUpdate } from '@tloncorp/api';

import { getClientGeneration } from '../session';
import type { SyncCtx } from '../syncQueue';

type GroupRead = {
  groupId: string;
  kind: 'group' | 'whole' | 'page';
  generation: number;
  changed: boolean;
  deleted: boolean;
  signal: SyncCtx['abortSignal'];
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
  { force, wholeRoster }: GroupSyncOptions = {}
) {
  let covered = false;
  for (const read of pending) {
    if (read.groupId !== groupId || read.kind === 'page' || abandoned(read)) {
      continue;
    }
    // A whole sync serves any caller, but a light one can't serve a caller
    // that needs every seat. Both can be in flight when a change lands.
    if (force) read.changed = true;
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

export function noteGroupUpdate(update: GroupUpdate) {
  if (!pending.size) return;
  const groupId = updatedGroupId(update);
  const rosterChanged =
    update.type === 'addGroupMembers' ||
    update.type === 'removeGroupMembers' ||
    update.type === 'banGroupMembers' ||
    update.type === 'addGroupMembersToRole' ||
    update.type === 'removeGroupMembersFromRole' ||
    update.type === 'deleteRole';
  for (const read of pending) {
    if (read.groupId !== groupId || abandoned(read)) continue;
    if (update.type === 'deleteGroup') {
      read.deleted = true;
    } else if (read.kind !== 'page' || rosterChanged) {
      read.changed = true;
    }
  }
}

// A burst of events during one request needs one fresh read. Comparing rows
// alone misses changes that cancel each other out, such as a member joining
// and leaving while a page that includes them is in flight.
export async function readLatestGroup<T>(
  groupId: string,
  ctx: SyncCtx | undefined,
  kind: GroupRead['kind'],
  run: (stale: () => boolean, refresh: boolean) => Promise<T>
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
  pending.add(read);
  try {
    let refresh = false;
    for (;;) {
      read.changed = false;
      const result = await run(stale, refresh);
      if (!read.changed || abandoned(read)) return result;
      refresh = true;
    }
  } finally {
    pending.delete(read);
  }
}
