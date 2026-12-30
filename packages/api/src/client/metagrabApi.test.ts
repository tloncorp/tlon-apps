import { beforeEach, expect, test, vi } from 'vitest';

import { getLinkMetadata } from './metagrabApi';
import { request } from './urbit';

vi.mock('./urbit', async () => {
  const actual = await vi.importActual<typeof import('./urbit')>('./urbit');
  return { ...actual, request: vi.fn() };
});

beforeEach(() => {
  vi.mocked(request).mockReset();
});

test("the ship's HTTP 403 is a refusal", async () => {
  // Urbit.request rejects with the Response for a non-2xx answer
  vi.mocked(request).mockRejectedValue(
    new Response('target is a private address', { status: 403 })
  );
  expect(await getLinkMetadata('http://192.168.1.10/admin')).toEqual({
    type: 'error',
    reason: 'refused',
  });
});

test("a URL the ship can't parse still gets the fallback", async () => {
  vi.mocked(request).mockRejectedValue(
    new Response('target not parseable', { status: 400 })
  );
  expect(
    await getLinkMetadata('https://en.wikipedia.org/wiki/Urbit#History')
  ).toEqual({ type: 'error', reason: 'unknown error' });
});

test("an upstream site's 400 is an ordinary failure, not a refusal", async () => {
  vi.mocked(request).mockResolvedValue({
    status: 400,
    result: null,
    fetched_at: '2026-12-22',
  });
  expect(await getLinkMetadata('https://example.com/')).toEqual({
    type: 'error',
    reason: 'bad response',
  });
});

test('other transport failures stay unknown errors', async () => {
  vi.mocked(request).mockRejectedValue(new Response('', { status: 500 }));
  expect(await getLinkMetadata('https://example.com/')).toEqual({
    type: 'error',
    reason: 'unknown error',
  });
});
