// Expo's iOS fetch reads the process-wide cookie jar even when a custom
// URLSession has no cookie storage. This wrapper covers both the HTTP client
// and its streaming fetch. The native module belongs to a single React host.
export function createShipFetch(
  send: typeof fetch,
  cookieForURL: (url: string) => string
): typeof fetch {
  return (input, init) => {
    const request =
      typeof input === 'object' && 'url' in input ? input : undefined;
    const address = request?.url ?? String(input);
    if (!/^https?:\/\//i.test(address)) return send(input, init);

    const headers = new Headers(init?.headers ?? request?.headers);
    // A retried stream can carry a stale explicit ship cookie. Hosting
    // supplies its own cookie from the active profile's SecureStore.
    if (/urbauth-~/i.test(headers.get('cookie') ?? '')) {
      headers.delete('cookie');
    }
    const credentials = init?.credentials ?? request?.credentials;
    if (credentials !== 'omit' && !headers.has('cookie')) {
      const cookie = cookieForURL(address);
      if (cookie) headers.set('cookie', cookie);
    }

    // Never forward a cookie or the login form through an unchecked redirect.
    const sensitive =
      headers.has('cookie') || /\/~\/login(?:[?#]|$)/.test(address);
    return send(input, {
      ...init,
      headers,
      credentials: 'omit',
      ...(sensitive && { redirect: 'error' }),
    });
  };
}
