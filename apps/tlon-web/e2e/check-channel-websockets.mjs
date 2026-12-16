import assert from 'node:assert/strict';
import WebSocket from 'ws';

const base = process.env.TRANSPORT_SHIP_URL;
const code = process.env.TRANSPORT_BENCH_CODE;
if (!base || !code)
  throw new Error(
    'Set TRANSPORT_SHIP_URL and TRANSPORT_BENCH_CODE for a disposable ship'
  );
const response = await fetch(new URL('/~/login', base), {
  method: 'POST',
  body: new URLSearchParams({ password: code }),
});
assert.ok(response.ok);
const cookie = response.headers
  .getSetCookie()
  .map((value) => value.split(';')[0])
  .join('; ');
async function probe(path, headers) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, base);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url, { headers, handshakeTimeout: 5000 });
    const messages = [];
    const timer = setTimeout(() => {
      socket.terminate();
      reject(new Error('Socket failed to close'));
    }, 5000);
    socket.on('message', (message) =>
      messages.push(JSON.parse(String(message)))
    );
    socket.on('unexpected-response', (_request, response) => {
      response.resume();
      clearTimeout(timer);
      resolve({ status: response.statusCode });
    });
    socket.on('error', reject);
    socket.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, messages });
    });
  });
}
assert.deepEqual(await probe('/~/channel/no-auth', { Origin: base }), {
  status: 403,
});
assert.deepEqual(
  await probe('/~/channel/bad-origin', {
    Cookie: cookie,
    Origin: 'https://foreign.invalid',
  }),
  { status: 403 }
);
// Accept + message + disconnect share one Eyre event, before H2O finishes 101.
for (let i = 0; i < 30; i++) {
  const result = await probe(`/~/channel/missing-${i}?reconnect=true`, {
    Cookie: cookie,
    Origin: base,
  });
  assert.equal(result.code, 1000);
  assert.deepEqual(result.messages, [{ response: 'reaped' }]);
}
const activeUrl = new URL('/~/channel/logout-check', base);
activeUrl.protocol = activeUrl.protocol === 'https:' ? 'wss:' : 'ws:';
const active = new WebSocket(activeUrl, {
  headers: { Cookie: cookie, Origin: base },
});
await new Promise((resolve, reject) => {
  active.once('open', resolve);
  active.once('error', reject);
});
const closed = new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    active.terminate();
    reject(new Error('Logout did not close the channel'));
  }, 5000);
  active.once('close', () => {
    clearTimeout(timer);
    resolve();
  });
});
await fetch(new URL('/~/logout', base), {
  method: 'POST',
  headers: { Cookie: cookie },
  redirect: 'manual',
});
await closed;
assert.deepEqual(
  await probe('/~/channel/logged-out', { Cookie: cookie, Origin: base }),
  { status: 403 }
);
console.log(
  'Passed: logout revocation,  missing cookie, foreign Origin, 30 immediate reaped/close handshakes'
);
