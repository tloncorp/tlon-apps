import * as api from '@tloncorp/api';

import * as db from '../../db';
import { batchEffects } from '../../db/query';
import { getClientGeneration, getSession } from '../session';
import { SyncCtx, SyncPriority, syncQueue } from '../syncQueue';
import {
  type GroupSyncOptions,
  coalesceGroupSync,
  readLatestGroup,
} from './groupReads';
import { logger } from './logger';
import { fitToLiveChanges, isRosterPaged, snapshotRoster } from './rosterPages';
import { updateLastActivityTime } from './updateLastActivityTime';

// When each big group last synced light, by account and id. A light sync never
// marks the roster complete, so syncedAt can't gate repeats of it.
const lightSyncedAt = new Map<string, number>();

export async function syncGroup(
  id: string,
  ctx?: SyncCtx,
  // wholeRoster: callers that judge membership from the stored roster (role
  // management, bot settings) still get every seat of a big group
  config?: GroupSyncOptions
) {
  if (coalesceGroupSync(id, config)) return;
  const syncKey = `${getClientGeneration()}:${id}`;
  const sync = async (stale: () => boolean, refresh: boolean) => {
    const group = await db.getGroupSyncState({ groupId: id });
    if (stale()) return;
    const session = refresh || config?.force ? null : getSession();
    if (group && isRosterPaged(group) && !config?.wholeRoster) {
      if (
        session &&
        (session.startTime ?? 0) < (lightSyncedAt.get(syncKey) ?? 0)
      ) {
        return;
      }
      // the light group still brings metadata, channels, roles and our seat;
      // its members load a page at a time (syncGroupMembersPage), and with
      // no whole roster to compare against, nothing is pruned here. A whole
      // sync or a live event can land while it is in flight, and this older
      // response must not undo either.
      const snapshot = await snapshotRoster(id);
      if (stale()) return;
      const response = await syncQueue.add('syncGroup', ctx, () =>
        api.getGroupLight(id)
      );
      if (stale()) return;
      await batchEffects('syncGroup', async (queryCtx) => {
        const members = await fitToLiveChanges(
          id,
          snapshot,
          response.members ?? [],
          queryCtx
        );
        const countNow =
          (await db.getGroupSyncState({ groupId: id }, queryCtx))
            ?.memberCount ?? null;
        if (stale()) return;
        await db.insertGroups(
          {
            groups: [
              {
                ...response,
                members: [],
                // left out, the stored count stands
                memberCount:
                  countNow === snapshot.count
                    ? response.memberCount
                    : undefined,
              },
            ],
          },
          queryCtx
        );
        // Each light seat carries all of its roles, just like a roster page.
        if (stale()) return;
        await db.insertGroupMembersPage({ groupId: id, members }, queryCtx);
      });
      if (stale()) return;
      lightSyncedAt.set(syncKey, Date.now());
      updateLastActivityTime();
      return;
    }
    if (group && session && (session.startTime ?? 0) < (group.syncedAt ?? 0)) {
      return;
    }
    // Only a whole roster fetch reconciles missing seats. Capture the
    // candidates before the request and leave optimistic invitations alone.
    const candidateIds = group
      ? await db.getGroupMemberIds({ groupId: id, seatedOnly: true })
      : [];
    if (stale()) return;
    // The store runs inside the queued job, so a caller's retry also covers a
    // roster that didn't fully land, not only the fetch.
    await syncQueue.add('syncGroup', ctx, async () => {
      const response = await api.getGroup(id);
      if (stale()) return;
      await batchEffects('syncGroup', async (ctx) => {
        // Seats a live removal event cleared while the fetch was in flight: the
        // older snapshot must not bring them back.
        const stored = new Set(
          await db.getGroupMemberIds({ groupId: id }, ctx)
        );
        const removed = new Set(
          candidateIds.filter((contactId) => !stored.has(contactId))
        );
        if (stale()) return;
        await db.insertGroups({ groups: [response] }, ctx);
        // Unlike init and changes, this fetch carries the group's full roster,
        // so it can also clear out seats removed while we weren't listening.
        const members = response.members ?? [];
        const keepIds = members.some((member) => member.status === 'joined')
          ? members.map((member) => member.contactId)
          : candidateIds;
        const rosterIds = keepIds.filter(
          (contactId) => !removed.has(contactId)
        );
        if (stale()) return;
        await db.deleteAbsentGroupMembers(
          { groupId: id, keepIds: rosterIds, candidateIds },
          ctx
        );
        if (stale()) return;
        // buildBotGroupMembershipResolver treats syncedAt as a complete
        // roster, so only set it once every seat is present.
        const storedIds = new Set(
          await db.getGroupMemberIds({ groupId: id }, ctx)
        );
        if (stale()) return;
        const missing = rosterIds.filter(
          (contactId) => !storedIds.has(contactId)
        ).length;
        if (missing > 0) {
          throw new Error(
            `group sync stored an incomplete roster: ${missing} missing`
          );
        }
        await db.updateGroup({ id, syncedAt: Date.now() }, ctx);
        updateLastActivityTime();
      });
    });
  };
  try {
    await readLatestGroup(
      id,
      ctx,
      config?.wholeRoster ? 'whole' : 'group',
      sync
    );
  } catch (e) {
    // Callers cancel queued syncs on unmount; that is expected, not a failure.
    if (!ctx?.abortSignal?.aborted) {
      logger.trackError('group sync failed', e);
      console.error(e);
    }
    throw e;
  }
}

// Mentions search the stored roster, which a paged group fills a page at a
// time. Until the desk can search members, mention mode loads it whole, which
// syncGroup does once a session.
export async function syncRosterForMentions(groupId: string) {
  const group = await db.getGroupSyncState({ groupId });
  if (group && isRosterPaged(group)) {
    await syncGroup(
      groupId,
      { priority: SyncPriority.Low },
      { wholeRoster: true }
    );
  }
}
