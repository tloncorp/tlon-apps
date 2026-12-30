import * as api from '@tloncorp/api';

import * as db from '../../db';
import { getSession } from '../session';
import { SyncCtx, SyncPriority } from '../syncQueue';
import { type GroupReadCtx, groupReads, readGroup } from './groupReads';
import { logger } from './logger';
import { fitToLiveChanges, isRosterPaged, snapshotRoster } from './rosterPages';
import { updateLastActivityTime } from './updateLastActivityTime';

export async function syncGroup(
  id: string,
  ctx?: SyncCtx,
  // wholeRoster: callers that judge membership from the stored roster (role
  // management, bot settings) still get every seat of a big group
  {
    force,
    wholeRoster,
  }: {
    // A live event has already invalidated older reads. Its refresh can
    // share a read started since that event, even if it's writing now.
    force?: boolean | 'afterUpdate';
    wholeRoster?: boolean;
  } = {}
) {
  const reads = groupReads(id);
  try {
    const group = await db.getGroupSyncState({ groupId: id });
    if (ctx?.abortSignal?.aborted || reads !== groupReads(id)) return;
    // A refresh replacing a cancellable whole read must still serve the
    // original caller, even when the group normally syncs light.
    const whole = reads.whole?.signal?.aborted ? undefined : reads.whole;
    const light =
      !!group &&
      isRosterPaged(group) &&
      !wholeRoster &&
      (!whole || whole.writing);
    const active = whole ?? (light ? reads.light : undefined);
    if (active && !active.signal?.aborted) {
      if (!force) return;
      // Closing a screen must not cancel an independent refresh.
      const canCancel = active.signal && active.signal !== ctx?.abortSignal;
      if (!canCancel && (!active.writing || force === 'afterUpdate')) {
        if (force === true) reads.version++;
        return;
      }
    }

    const session = getSession();
    const syncedAt = light ? reads.lightSyncedAt : group?.syncedAt;
    if (!force && session && (session.startTime ?? 0) < (syncedAt ?? 0)) return;

    const sync = async ({ abandoned, clientChanged, store }: GroupReadCtx) => {
      if (abandoned()) return;
      if (light) {
        // the light group still brings metadata, channels, roles and our seat;
        // its members load a page at a time (syncGroupMembersPage), and with
        // no whole roster to compare against, nothing is pruned here. A whole
        // sync or a live event can land while it is in flight, and this older
        // response must not undo either.
        const snapshot = await snapshotRoster(id);
        if (abandoned()) return;
        const response = await api.getGroupLight(id);
        const stored = await store(async (queryCtx) => {
          const members = await fitToLiveChanges(
            id,
            snapshot,
            response.members ?? [],
            queryCtx
          );
          const countNow =
            (await db.getGroupSyncState({ groupId: id }, queryCtx))
              ?.memberCount ?? null;
          if (clientChanged()) return;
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
          if (clientChanged()) return;
          await db.insertGroupMembersPage({ groupId: id, members }, queryCtx);
        });
        if (!stored || clientChanged()) return;
        reads.lightSyncedAt = Date.now();
        updateLastActivityTime();
        return;
      }
      // Only a whole roster fetch reconciles missing seats. Capture the
      // candidates before the request and leave optimistic invitations alone.
      const candidateIds = group
        ? await db.getGroupMemberIds({ groupId: id, seatedOnly: true })
        : [];
      if (abandoned()) return;
      const response = await api.getGroup(id);
      await store(async (ctx) => {
        // Seats a live removal event cleared while the fetch was in flight: the
        // older snapshot must not bring them back.
        const stored = new Set(
          await db.getGroupMemberIds({ groupId: id }, ctx)
        );
        const removed = new Set(
          candidateIds.filter((contactId) => !stored.has(contactId))
        );
        if (clientChanged()) return;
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
        if (clientChanged()) return;
        await db.deleteAbsentGroupMembers(
          { groupId: id, keepIds: rosterIds, candidateIds },
          ctx
        );
        if (clientChanged()) return;
        // buildBotGroupMembershipResolver treats syncedAt as a complete
        // roster, so only set it once every seat is present.
        const storedIds = new Set(
          await db.getGroupMemberIds({ groupId: id }, ctx)
        );
        if (clientChanged()) return;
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
    };
    await readGroup(id, ctx, light ? 'light' : 'whole', sync);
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
