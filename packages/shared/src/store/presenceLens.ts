import * as api from '@tloncorp/api';
import type { ClientPresenceReceipt, PresenceStatus } from '@tloncorp/api';

import { getPresenceClientInfo } from '../debug';

export type PresenceEpisode = {
  bot: string;
  episode: string;
  sequence: number;
  membershipSequence?: number;
  generation: number;
};

// A rerender or delayed clear may occur after account replacement. Keep the
// generation that first observed this normalized status in the subscription.
const statusGenerations = new WeakMap<PresenceStatus, number>();

export function getPresenceEpisode(
  state?: PresenceStatus,
  parsed?: api.ComputingStatus | null
): PresenceEpisode | null {
  if (!state?.contextId || state.key.topic !== 'computing') return null;
  const status =
    parsed === undefined
      ? api.parseComputingStatus(state.display.blob)
      : parsed;
  if (!status?.episodeId || !status.sequence) return null;
  let captured = statusGenerations.get(state);
  if (captured === undefined) {
    captured = api.getClientGeneration();
    statusGenerations.set(state, captured);
  }
  return {
    bot: state.key.ship,
    episode: status.episodeId,
    sequence: status.sequence,
    membershipSequence: status.membershipSequence,
    generation: captured,
  };
}

type Observation = {
  step: ClientPresenceReceipt['step'];
  surface: ClientPresenceReceipt['detail']['surface'];
  reason: string;
  text?: string;
  view?: string;
  thread?: string;
};
const MAX_PENDING = 256;
let generation: number | undefined;
let seq = 0;
const pending: ClientPresenceReceipt[] = [];
let draining = false;
// A capability/trust read covers one burst. Steward rechecks trust on every poke.
const permissions = new Map<string, { allowed: boolean; until: number }>();

export function observePresence(
  episode: PresenceEpisode,
  observation: Observation
) {
  const current = api.getClientGeneration();
  if (episode.generation !== current) return;
  if (current !== generation) {
    generation = current;
    pending.length = 0;
    permissions.clear();
  }
  const order = ++seq;
  if (pending.length >= MAX_PENDING) return;
  const { step, ...detail } = observation;
  pending.push({
    bot: episode.bot,
    episode: episode.episode,
    at: Date.now(),
    step,
    detail: {
      ...getPresenceClientInfo(),
      seq: order,
      sequence: episode.sequence,
      membershipSequence: episode.membershipSequence,
      ...detail,
    },
  });
  if (!draining) void flushReceipts();
}

async function flushReceipts() {
  draining = true;
  try {
    while (pending.length) {
      const event = pending.shift()!;
      const captured = generation;
      try {
        let permit = permissions.get(event.bot);
        if (!permit || permit.until <= Date.now()) {
          const allowed = await api.mayRecordPresence(event.bot);
          if (captured !== api.getClientGeneration()) continue;
          if (permissions.size >= 64) permissions.clear();
          permit = { allowed, until: Date.now() + 60_000 };
          permissions.set(event.bot, permit);
        }
        if (permit.allowed && captured === api.getClientGeneration()) {
          try {
            await api.recordPresenceReceipt(event);
          } catch (error) {
            // The owner deduplicates the original client, seq and timestamp.
            // Retry a transport failure once, never after a logout or a refusal.
            if (error instanceof api.BadResponseError && error.status < 500)
              continue;
            await new Promise((resolve) => setTimeout(resolve, 250));
            if (captured === api.getClientGeneration())
              await api.recordPresenceReceipt(event);
          }
        }
      } catch {
        // Best effort. Never replay stale UI or send private label text to analytics.
      }
    }
  } finally {
    draining = false;
  }
}

export function observePresenceChange(
  previous: PresenceStatus | undefined,
  next: PresenceStatus | undefined,
  reason: string
) {
  const before = getPresenceEpisode(previous);
  const after = getPresenceEpisode(next);
  const same =
    before &&
    after &&
    before.generation === after.generation &&
    before.episode === after.episode &&
    before.bot === after.bot;
  if (before && !same) {
    observePresence(before, { step: 'cleared', surface: 'store', reason });
  }
  if (after && (!same || before.sequence !== after.sequence)) {
    observePresence(after, { step: 'received', surface: 'store', reason });
  }
}
