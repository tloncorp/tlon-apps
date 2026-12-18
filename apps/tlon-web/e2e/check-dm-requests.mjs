import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { da, render } from '@urbit/aura';

const caller = process.env.TRANSPORT_SHIP_URL ?? 'http://127.0.0.1:18082';
const peer = process.env.TRANSPORT_HOST_URL ?? 'http://127.0.0.1:18080';
const author = '~nec';
const offline = process.argv[2] === 'offline';
const recipient = offline ? '~bud' : '~bus';
async function login(url, password) {
  assert.ok(password, 'Set TRANSPORT_BENCH_CODE and TRANSPORT_HOST_CODE');
  const response = await fetch(`${url}/~/login`, {
    method: 'POST',
    body: new URLSearchParams({ password }),
    redirect: 'manual',
  });
  assert.ok(response.ok);
  return response.headers
    .getSetCookie()
    .map((s) => s.split(';')[0])
    .join('; ');
}
const cookie = await login(caller, process.env.TRANSPORT_BENCH_CODE);
const peerCookie = await login(peer, process.env.TRANSPORT_HOST_CODE);
const sent = Date.now();
const id = `${author}/${render('ud', da.fromUnix(sent))}`;
const content = [{ inline: [`DM HTTP completion ${sent}`] }];
const started = Date.now();
const response = await fetch(`${caller}/~/request/chat/chat-dm-request-1`, {
  method: 'POST',
  headers: { Cookie: cookie, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    ship: recipient,
    diff: {
      id,
      delta: {
        add: {
          essay: {
            author,
            sent,
            content,
            kind: '/chat',
            meta: null,
            blob: null,
          },
          time: null,
        },
      },
    },
  }),
  signal: AbortSignal.timeout(40000),
});
const body = await response.text();
if (offline) {
  assert.equal(response.status, 504, body);
  assert.ok(Date.now() - started >= 29000);
  await mkdir('.evidence/dm-request-response', { recursive: true });
  await writeFile(
    '.evidence/dm-request-response/offline.json',
    JSON.stringify(
      {
        recipient,
        id,
        status: response.status,
        elapsedMs: Date.now() - started,
        body,
      },
      null,
      2
    )
  );
  console.log(
    'PASS: offline DM recipient returns a normal timeout without retry.'
  );
  process.exit(0);
}
assert.equal(response.status, 200, body);
const result = JSON.parse(body);
assert.equal(result.recipient, recipient);
assert.deepEqual(result.result.response.add.essay.content, content);
const storedResponse = await fetch(
  `${peer}/~/scry/chat/v4/dm/${author}/writs/writ/id/${id}.json`,
  {
    headers: { Cookie: peerCookie },
    signal: AbortSignal.timeout(10000),
  }
);
assert.equal(storedResponse.status, 200);
const stored = await storedResponse.json();
assert.ok(JSON.stringify(stored).includes(`DM HTTP completion ${sent}`));
await mkdir('.evidence/dm-request-response', { recursive: true });
await writeFile(
  '.evidence/dm-request-response/online.json',
  JSON.stringify({ elapsedMs: Date.now() - started, result, stored }, null, 2)
);
console.log(
  'PASS: DM recipient applied the write and returned its result over HTTP.'
);
