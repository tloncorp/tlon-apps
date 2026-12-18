import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { da, render } from '@urbit/aura';

const caller = process.env.TRANSPORT_SHIP_URL ?? 'http://127.0.0.1:18082';
const peer = process.env.TRANSPORT_HOST_URL ?? 'http://127.0.0.1:18080';
const author = '~nec';
const recipient = '~bus';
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
const offline = process.argv[2] === 'offline';
const createStarted = Date.now();
const club = render('uv', BigInt(Date.now()));
const created = await fetch(
  `${caller}/~/request-first/chat/chat-club-create-request-1`,
  {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: club,
      hive: offline ? ['~bud'] : [recipient, '~bud'],
    }),
    signal: AbortSignal.timeout(40000),
  }
);
if (offline) {
  assert.equal(created.status, 504);
  assert.ok(Date.now() - createStarted >= 29000);
  await mkdir('.evidence/group-dm-request-response', { recursive: true });
  await writeFile(
    '.evidence/group-dm-request-response/offline.json',
    JSON.stringify(
      {
        club,
        status: created.status,
        elapsedMs: Date.now() - createStarted,
        body: await created.text(),
      },
      null,
      2
    )
  );
  console.log(
    'PASS: no group-DM recipient completed; normal timeout without retry.'
  );
  process.exit(0);
}
assert.equal(created.status, 200, await created.clone().text());
assert.equal((await created.json()).recipient, recipient);
const sent = Date.now();
const id = `${author}/${render('ud', da.fromUnix(sent))}`;
const content = [{ inline: [`Group DM HTTP first completion ${sent}`] }];
const started = Date.now();
const response = await fetch(
  `${caller}/~/request-first/chat/chat-club-request-1`,
  {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: club,
      diff: {
        uid: '0v0',
        delta: {
          writ: {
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
        },
      },
    }),
    signal: AbortSignal.timeout(40000),
  }
);
const body = await response.text();
assert.equal(response.status, 200, body);
const result = JSON.parse(body);
assert.equal(result.recipient, recipient);
assert.deepEqual(result.result.response.add.essay.content, content);
const storedResponse = await fetch(
  `${peer}/~/scry/chat/v4/club/${club}/writs/writ/id/${id}.json`,
  {
    headers: { Cookie: peerCookie },
    signal: AbortSignal.timeout(10000),
  }
);
assert.equal(storedResponse.status, 200);
const stored = await storedResponse.json();
assert.ok(
  JSON.stringify(stored).includes(`Group DM HTTP first completion ${sent}`)
);
await mkdir('.evidence/group-dm-request-response', { recursive: true });
await writeFile(
  '.evidence/group-dm-request-response/online.json',
  JSON.stringify({ elapsedMs: Date.now() - started, result, stored }, null, 2)
);
console.log(
  'PASS: Group DM completed on ~bus while ~bud was offline; recipient result matches stored content.'
);
