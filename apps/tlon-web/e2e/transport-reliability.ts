import { dwim } from '@urbit/nockjs';

import { Urbit } from '@tloncorp/api/http-api/Urbit';

const waitFor = async (predicate: () => boolean) => {
  const deadline = performance.now() + 15000;
  while (!predicate()) {
    if (performance.now() > deadline) throw new Error('Condition timed out');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
};

// Requires fixtures/channel-bench.hoon running on a disposable ship.
export async function checkReliability() {
  const sockets: WebSocket[] = [];
  const events: unknown[] = [];
  const statuses: string[] = [];
  const client = new Urbit('', '', '', undefined, undefined, {
    transport: 'websocket',
    webSocketFactory: (url) => {
      const socket = new WebSocket(url);
      sockets.push(socket);
      return socket;
    },
  });
  const producer = new Urbit('', '', '', undefined, undefined, {
    transport: 'sse',
  });
  client.on('status-update', ({ status }) => statuses.push(status));
  const errors: string[] = [];
  client.on('error', ({ msg }) => errors.push(msg));
  try {
    await Promise.all([client.getShipName(), producer.getShipName()]);
    await client.subscribe({
      app: 'channel-bench',
      path: '/events',
      event: (value) => events.push(value),
      err: (error) => errors.push(String(error)),
    });
    await client.eventSource();
    await waitFor(() => events.includes('ready'));
    const once = await client.subscribeOnce(
      'channel-bench',
      '/events',
      undefined,
      5000
    );
    if (once !== 'ready')
      throw new Error('subscribeOnce returned the wrong fact');
    let nounAcknowledged = false;
    await client.pokeNoun({
      app: 'hood',
      mark: 'helm-hi',
      noun: dwim('noun transport benchmark'),
      onSuccess: () => {
        nounAcknowledged = true;
      },
    });
    await waitFor(() => nounAcknowledged);
    sockets[0].close();
    await producer.poke({
      app: 'channel-bench',
      mark: 'json',
      json: 'during-disconnect',
    });
    await waitFor(() => events.includes('during-disconnect'));
    if (events.filter((value) => value === 'during-disconnect').length !== 1)
      throw new Error('Duplicate replay');
    if (!sockets[1].url.includes('last-event-id='))
      throw new Error('Missing replay cursor');
    // Delete server state independently so reconnect must rotate and resubscribe.
    const deleted = await fetch(new URL(sockets[1].url).pathname, {
      method: 'PUT',
      body: JSON.stringify([{ id: 1000, action: 'delete' }]),
    });
    if (!deleted.ok) throw new Error('Server channel deletion failed');
    await waitFor(
      () => events.filter((value) => value === 'ready').length === 2
    );
    await client.poke({
      app: 'channel-bench',
      mark: 'json',
      json: 'after-reap',
    });
    await waitFor(() => events.includes('after-reap'));
    // An idle socket must survive longer than the 35-second watchdog.
    const beforeIdle = sockets.length;
    await new Promise((resolve) => setTimeout(resolve, 37000));
    if (sockets.length !== beforeIdle)
      throw new Error('Idle heartbeat caused reconnect');
    await client.poke({
      app: 'channel-bench',
      mark: 'json',
      json: 'after-idle',
    });
    await waitFor(() => events.includes('after-idle'));
    return {
      events,
      statuses,
      errors,
      sockets: sockets.map((socket) => socket.url),
      heartbeatSurvived: true,
    };
  } finally {
    await Promise.all([client.delete(), producer.delete()]);
  }
}
