import { toPostEssay } from '@tloncorp/api/client/apiUtils';
import {
  channelAction,
  type ChannelsSubscribeResponse,
} from '@tloncorp/api/urbit';
import { Urbit } from '@tloncorp/api/http-api/Urbit';
import type { ChannelTransportMode } from '@tloncorp/api/http-api/types';

if (!import.meta.env.DEV)
  throw new Error('Transport benchmark is development only');

const element = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const log = (text: string) => {
  element('log').textContent += text + '\n';
};
const status = (text: string) => {
  element('status').textContent = text;
};
const results: unknown[] = [];
// Exposed for the browser integration runner and exporting reproducible evidence.
Object.assign(window, { transportResults: results });

element('login').onclick = async () => {
  const response = await fetch('/~/login', {
    method: 'POST',
    body: new URLSearchParams({
      password: element<HTMLInputElement>('code').value,
    }),
  });
  status(response.ok ? 'Signed in. Ready to compare.' : 'Sign-in failed.');
};

async function measure(
  mode: ChannelTransportMode,
  count = 50,
  concurrency = 1,
  channelId?: string
) {
  const counts = { puts: 0, streams: 0, sockets: 0 };
  const client = new Urbit(
    '',
    '',
    '',
    (input, init) => {
      if (String(input).includes('/~/channel/')) {
        if (init?.method === 'PUT') counts.puts++;
        else if (!init?.method) counts.streams++;
      }
      return fetch(input, init);
    },
    undefined,
    {
      transport: mode,
      webSocketFactory: (url) => {
        counts.sockets++;
        return new WebSocket(url);
      },
    }
  );
  client.on('status-update', (event) => log(mode + ': ' + event.status));
  client.on('error', (event) => log(mode + ': ' + event.msg));
  await client.getShipName();
  const start = performance.now();
  try {
    await client.eventSource();
    const openMs = performance.now() - start;
    const samples: number[] = [];
    const deliverySamples: number[] = [];
    const pending = new Map<number, { started: number; resolve: () => void }>();
    let lastSent = Date.now();
    if (channelId) {
      await client.subscribe({
        app: 'channels',
        path: '/v4',
        event: (event: ChannelsSubscribeResponse) => {
          if (event.nest !== channelId || !('post' in event.response)) return;
          const response = event.response.post['r-post'];
          if (!('set' in response) || !response.set) return;
          const sentAt = response.set.essay.sent;
          const waiting = pending.get(sentAt);
          if (!waiting) return;
          deliverySamples.push(performance.now() - waiting.started);
          pending.delete(sentAt);
          waiting.resolve();
        },
      });
      await client.poke(channelAction(channelId, { watch: null }));
    }
    let failures = 0;
    const begin = performance.now();
    for (let i = 0; i < count; i += concurrency) {
      await Promise.all(
        Array.from({ length: Math.min(concurrency, count - i) }, async () => {
          const sent = performance.now();
          const sentAt = (lastSent = Math.max(Date.now(), lastSent + 1));
          let timer: ReturnType<typeof setTimeout> | undefined;
          const delivered = channelId
            ? new Promise<void>((resolve, reject) => {
                pending.set(sentAt, { started: sent, resolve });
                timer = setTimeout(() => {
                  pending.delete(sentAt);
                  reject(new Error('Message fact timed out'));
                }, 15000);
              })
            : Promise.resolve();
          try {
            const poke = channelId
              ? channelAction(channelId, {
                  post: {
                    add: toPostEssay({
                      content: [
                        { inline: [`Transport ${mode} message ${sentAt}`] },
                      ],
                      authorId: client.nodeId!,
                      sentAt,
                      channelType: 'chat',
                    }),
                  },
                })
              : { app: 'hood', mark: 'helm-hi', json: 'transport benchmark' };
            await Promise.all([
              client
                .poke<unknown>(poke)
                .then(() => samples.push(performance.now() - sent)),
              delivered,
            ]);
          } catch (error) {
            failures++;
            log(String(error));
          } finally {
            clearTimeout(timer);
            pending.delete(sentAt);
          }
        })
      );
    }
    const elapsedMs = performance.now() - begin;
    samples.sort((a, b) => a - b);
    deliverySamples.sort((a, b) => a - b);
    const result = {
      workload: channelId ? 'message' : 'helm-hi',
      channelId,
      requested: mode,
      actual: client.transport,
      count,
      concurrency,
      openMs,
      p50Ms: samples[Math.floor(samples.length * 0.5)],
      p95Ms:
        samples[
          Math.min(samples.length - 1, Math.floor(samples.length * 0.95))
        ],
      deliveryP50Ms: deliverySamples[Math.floor(deliverySamples.length * 0.5)],
      deliveryP95Ms:
        deliverySamples[
          Math.min(
            deliverySamples.length - 1,
            Math.floor(deliverySamples.length * 0.95)
          )
        ],
      delivered: deliverySamples.length,
      deliverySamples,
      pokesPerSecond: samples.length / (elapsedMs / 1000),
      failures,
      counts,
      samples,
    };
    results.push(result);
    const row = document.createElement('tr');
    for (const value of [
      (channelId ? 'Message: ' : '') +
        mode +
        ' → ' +
        client.transport +
        ' (×' +
        concurrency +
        ')',
      openMs.toFixed(1) + ' ms',
      result.p50Ms?.toFixed(1) + ' ms',
      result.p95Ms?.toFixed(1) + ' ms',
      result.deliveryP50Ms?.toFixed(1) ?? '—',
      result.deliveryP95Ms?.toFixed(1) ?? '—',
      result.pokesPerSecond.toFixed(1),
      failures,
      counts.puts + ' / ' + counts.streams + ' / ' + counts.sockets,
    ]) {
      const cell = document.createElement('td');
      cell.textContent = String(value);
      row.append(cell);
    }
    element('results').append(row);
    return result;
  } finally {
    await client.delete();
  }
}
Object.assign(window, { measureTransport: measure });

element('run').onclick = async () => {
  const button = element<HTMLButtonElement>('run');
  button.disabled = true;
  status('Running three alternating rounds, sequential and ten at a time…');
  try {
    for (let round = 0; round < 3; round++) {
      for (const concurrency of [1, 10]) {
        for (const mode of (round % 2
          ? ['websocket', 'sse']
          : ['sse', 'websocket']) as ChannelTransportMode[]) {
          await measure(
            mode,
            50,
            concurrency,
            element<HTMLInputElement>('channel').value || undefined
          );
        }
      }
    }
    status(
      'Comparison complete. Timings include ship processing and local network overhead.'
    );
  } catch (error) {
    status(String(error));
    log(String(error));
  } finally {
    button.disabled = false;
  }
};
element('auto').onclick = async () => {
  try {
    const result = await measure('auto', 10);
    status('Auto selected ' + result.actual);
  } catch (error) {
    status(String(error));
  }
};

async function prepareMessages() {
  const client = new Urbit('');
  await client.getShipName();
  const channelId = `chat/${client.nodeId}/transport-benchmark`;
  const response = await client.thread({
    desk: 'groups',
    threadName: 'group-create-1',
    inputMark: 'group-create-thread',
    outputMark: 'group-ui-2',
    timeout: 120000,
    body: {
      groupId: `${client.nodeId}/transport-benchmark`,
      meta: {
        title: 'Transport benchmark',
        description: 'Disposable transport comparison',
        image: '',
        cover: '',
      },
      guestList: [],
      channels: [
        {
          channelId,
          meta: { title: 'Messages', description: '', image: '', cover: '' },
        },
      ],
    },
  });
  if (!response.ok) throw new Error(await response.text());
  element<HTMLInputElement>('channel').value = channelId;
  status('Messages channel ready: ' + channelId);
  return channelId;
}
Object.assign(window, { prepareMessages });
element('prepare').onclick = () => {
  void prepareMessages().catch((error) => status(String(error)));
};
