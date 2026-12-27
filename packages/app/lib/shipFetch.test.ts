import { describe, expect, it, vi } from 'vitest';

import { createShipFetch } from './shipFetch';

const origin = 'https://example.test:8443';

function fixture() {
  const send = vi.fn(
    async (_: RequestInfo | URL, _init?: RequestInit) => new Response()
  );
  const cookie = vi.fn((url: string) =>
    url.startsWith(origin + '/') && !url.endsWith('/~/login')
      ? 'urbauth-~zod=new'
      : ''
  );
  const fetch = createShipFetch(send, cookie);
  function sent() {
    const init = send.mock.lastCall?.[1];
    return { ...init, headers: new Headers(init?.headers) };
  }
  return { fetch, cookie, send, sent };
}

describe('iOS ship fetch', () => {
  it('uses the current session for a stream and refuses to follow a credentialed redirect', async () => {
    const { fetch, sent } = fixture();
    const headers = {
      Cookie: 'urbauth-~zod=expired',
      Accept: 'text/event-stream',
    };
    const signal = new AbortController().signal;
    await fetch(origin + '/~/channel/1', { headers, signal });
    expect(sent().headers.get('cookie')).toBe('urbauth-~zod=new');
    expect(sent().headers.get('accept')).toBe('text/event-stream');
    expect(sent().credentials).toBe('omit');
    expect(sent().redirect).toBe('error');
    expect(sent().signal).toBe(signal);
    expect(headers.Cookie).toBe('urbauth-~zod=expired');
  });

  it('drops an old explicit cookie on another port and respects omit', async () => {
    const { fetch, sent } = fixture();
    await fetch(
      new Request('https://example.test:9443/path', {
        headers: { cookie: 'urbauth-~zod=expired', 'x-test': 'kept' },
      })
    );
    expect(sent().headers.get('cookie')).toBeNull();
    expect(sent().headers.get('x-test')).toBe('kept');
    expect(sent().credentials).toBe('omit');
    await fetch(origin + '/path', { credentials: 'omit' });
    expect(sent().headers.get('cookie')).toBeNull();
  });

  it('keeps the explicit Hosting session separate', async () => {
    const { fetch, sent, cookie } = fixture();
    await fetch('https://api.example.test/me', {
      credentials: 'include',
      headers: { Cookie: 'SolarisSession=abc' },
    });
    expect(sent().headers.get('cookie')).toBe('SolarisSession=abc');
    expect(sent().redirect).toBe('error');
    expect(cookie).not.toHaveBeenCalled();
  });

  it('sends no existing credential on login or a file read', async () => {
    const { fetch, sent, send } = fixture();
    await fetch(origin + '/~/login', {
      credentials: 'include',
      method: 'POST',
      body: 'password=code',
    });
    expect(sent().headers.get('cookie')).toBeNull();
    expect(sent().redirect).toBe('error');
    expect(sent().body).toBe('password=code');
    await fetch('file:///local.png');
    expect(send).toHaveBeenLastCalledWith('file:///local.png', undefined);
  });
});
