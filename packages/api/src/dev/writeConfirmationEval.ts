import { toPostEssay } from '../client/apiUtils';
import { channels, entryPath } from '../client/requests';
import { Urbit } from '../http-api/Urbit';
import type { ChannelTransportMode } from '../http-api/types';
import {
  channelAction,
  type ChannelsResponse,
  type ChannelsSubscribeResponse,
  type PagedPosts,
} from '../urbit';

export type WriteSample = {
  sentAt: number;
  startedAt: number;
  ackAt?: number;
  error?: string;
  facts: number[];
  storedCopies?: number;
  result?: ChannelsResponse;
  resultMatchesStored?: boolean;
};

// An isolated channel: never changes the app client's subscriptions or retries writes.
export async function createWriteConfirmationEval(
  source: Urbit,
  transport: Exclude<ChannelTransportMode, 'auto'> | 'http',
  channelId: string,
  confirmationDeadlineMs = 20000
) {
  if (!channelId.endsWith('/transport-benchmark')) {
    throw new Error('Use the disposable transport-benchmark Messages channel');
  }
  // oxlint-disable-next-line tlon/no-raw-desk-request -- Transport eval needs an isolated client, with all desk paths from the registry.
  const client = new Urbit(source.url, '', '', source.fetchFn, undefined, {
    transport: transport === 'http' ? 'sse' : transport,
  });
  client.cookie = source.cookie;
  client.nodeId = source.nodeId;
  const samples: WriteSample[] = [];
  const events: { at: number; kind: string; detail: unknown }[] = [];
  const mark = (kind: string, detail: unknown = null) =>
    events.push({ at: Date.now(), kind, detail });
  client.on('status-update', (event) => mark('status', event));
  client.on('error', ({ msg }) => mark('error', msg));
  client.on('channel-reaped', () => mark('reaped'));
  client.on('seamless-reset', () => mark('reset'));
  let subscription: number | undefined;
  let lastSent = Date.now();
  async function subscribe() {
    subscription = await client.subscribe({
      app: channels.updates.agent,
      path: entryPath(channels.updates, {}),
      event: (event: ChannelsSubscribeResponse) => {
        if (event.nest !== channelId || !('post' in event.response)) return;
        const post = event.response.post['r-post'];
        if (!('set' in post) || !post.set) return;
        const sample = samples.find(
          (item) => item.sentAt === post.set!.essay.sent
        );
        if (sample) sample.facts.push(Date.now());
      },
      err: (error) => mark('subscription-error', String(error)),
    });
  }
  try {
    await client.getShipName();
    if (transport !== 'http') {
      await client.eventSource();
      await subscribe();
      await client.poke(channelAction(channelId, { watch: null }));
    }
  } catch (error) {
    await client.delete();
    throw error;
  }
  return {
    mark,
    async setSubscription(enabled: boolean) {
      if (transport === 'http') return;
      if (enabled && subscription === undefined) await subscribe();
      if (!enabled && subscription !== undefined) {
        await client.unsubscribe(subscription);
        subscription = undefined;
      }
      mark('subscription-enabled', enabled);
    },
    async send() {
      const sentAt = (lastSent = Math.max(Date.now(), lastSent + 1));
      const sample: WriteSample = { sentAt, startedAt: Date.now(), facts: [] };
      samples.push(sample);
      try {
        const action = channelAction(channelId, {
          post: {
            add: toPostEssay({
              authorId: client.nodeId!,
              sentAt,
              channelType: 'chat',
              content: [
                {
                  inline: [`Write confirmation eval ${transport} ${sentAt}`],
                },
              ],
            }),
          },
        });
        if (transport === 'http') {
          // This unreleased endpoint and mark are installed explicitly for the eval.
          sample.result = await client.request<ChannelsResponse>(
            `/~/request/${channels.action.agent}/channel-request-1`,
            { method: 'POST', body: JSON.stringify(action.json) },
            35000
          );
          const result = sample.result!;
          if (result.nest !== channelId || !('post' in result.response)) {
            throw new Error('HTTP response did not contain the created post');
          }
          const post = result.response.post['r-post'];
          if (!('set' in post) || !post.set || post.set.essay.sent !== sentAt) {
            throw new Error('HTTP response did not match the submitted post');
          }
        } else {
          await client.poke(action);
        }
        sample.ackAt = Date.now();
      } catch (error) {
        sample.error =
          error instanceof Response ? `HTTP ${error.status}` : String(error);
        mark('poke-error', sample.error);
      }
      return sample;
    },
    async reconcile() {
      // The dedicated channel and bounded run keep all evaluated writes in this page.
      const result = await client.scry<PagedPosts>({
        app: channels.postsNewest.agent,
        path: entryPath(channels.postsNewest, {
          nest: channelId,
          count: 100,
          mode: 'post',
        }),
      });
      const posts = Object.values(result.posts).filter(
        (post) => post.type === 'post'
      );
      for (const sample of samples) {
        sample.storedCopies = posts.filter(
          (post) => post.essay.sent === sample.sentAt
        ).length;
        if (sample.result && 'post' in sample.result.response) {
          const returned = sample.result.response.post;
          const stored = posts.find((post) => post.seal.id === returned.id);
          sample.resultMatchesStored =
            stored?.type === 'post' &&
            'set' in returned['r-post'] &&
            JSON.stringify(stored) === JSON.stringify(returned['r-post'].set);
        }
      }
      mark('reconciled');
    },
    snapshot() {
      const now = Date.now();
      return {
        transport,
        actual: transport === 'http' ? 'http' : client.transport,
        channelId,
        confirmationDeadlineMs,
        sampledAt: now,
        samples,
        events,
        summary: summarizeWrites(samples, now, confirmationDeadlineMs),
      };
    },
    async close() {
      if (transport !== 'http') await client.delete();
    },
  };
}

export function summarizeWrites(
  samples: WriteSample[],
  now: number,
  deadlineMs: number
) {
  const overdue = samples.filter((s) => now - s.startedAt >= deadlineMs);
  return {
    attempted: samples.length,
    acked: samples.filter((s) => s.ackAt !== undefined).length,
    pokeErrors: samples.filter((s) => s.error !== undefined).length,
    awaitingConfirmationDeadline: samples.length - overdue.length,
    // This models the extra fact requirement, not trackedPoke's implementation.
    ackedWithoutTimelyFact: overdue.filter(
      (s) =>
        s.ackAt !== undefined &&
        !s.facts.some((at) => at - s.startedAt <= deadlineMs)
    ).length,
    storedDespitePokeError: samples.filter(
      (s) => s.error !== undefined && (s.storedCopies ?? 0) > 0
    ).length,
    ackedButNotStored: samples.filter(
      (s) => s.ackAt !== undefined && s.storedCopies === 0
    ).length,
    duplicateFacts: samples.reduce(
      (sum, s) => sum + Math.max(0, s.facts.length - 1),
      0
    ),
    duplicateStoredPosts: samples.reduce(
      (sum, s) => sum + Math.max(0, (s.storedCopies ?? 0) - 1),
      0
    ),
    reconciled: samples.every((s) => s.storedCopies !== undefined),
  };
}
