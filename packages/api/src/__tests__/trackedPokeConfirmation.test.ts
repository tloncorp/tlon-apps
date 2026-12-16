import { afterEach, expect, it, vi } from 'vitest';
import {
  internalConfigureClient,
  internalRemoveClient,
  trackedPoke,
  TimeoutError,
} from '../client/urbit';
import { channels } from '../client/requests';
import type { Urbit } from '../http-api/Urbit';

const disconnect = () => {
  internalRemoveClient();
  vi.useRealTimers();
};
afterEach(disconnect);

it('rejects an acknowledged write when the subscription confirmation never arrives', async () => {
  vi.useFakeTimers();
  const poke = vi.fn().mockResolvedValue(1);
  const client = {
    poke,
    on: vi.fn(),
    delete: vi.fn(),
    channelOpened: true,
  } as unknown as Urbit;
  internalConfigureClient({
    shipName: '~zod',
    shipUrl: 'http://example.test',
    client,
  });
  const writing = trackedPoke(
    {
      app: channels.action.agent,
      mark: channels.action.mark,
      json: { eval: true },
    },
    { app: channels.updates.agent, path: channels.updates.path },
    () => true,
    { timeout: 20000 }
  );
  const rejected = expect(writing).rejects.toBeInstanceOf(TimeoutError);
  await vi.advanceTimersByTimeAsync(20000);
  await rejected;
  expect(poke).toHaveBeenCalledTimes(1);
  expect(await poke.mock.results[0].value).toBe(1);
});
