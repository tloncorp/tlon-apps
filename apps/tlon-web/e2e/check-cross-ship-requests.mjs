import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const caller = process.env.TRANSPORT_SHIP_URL ?? 'http://127.0.0.1:18082';
const host = process.env.TRANSPORT_HOST_URL ?? 'http://127.0.0.1:18080';
const author = process.env.TRANSPORT_CALLER_SHIP ?? '~nec';
const channel =
  process.env.TRANSPORT_BENCH_CHANNEL ?? 'chat/~bus/transport-benchmark';
const phase = process.argv[2] ?? 'online';
assert.ok(['online', 'operations', 'offline', 'recovered'].includes(phase));
assert.ok(channel.endsWith('/transport-benchmark'), 'Use a disposable channel');
assert.notEqual(channel.split('/')[1], author, 'Host must be a different ship');
const output = resolve(
  process.env.TRANSPORT_BENCH_OUTPUT ?? '.evidence/cross-ship'
);
await mkdir(output, { recursive: true });
const results = [];
async function login(url, password) {
  assert.ok(password, 'Set both TRANSPORT_BENCH_CODE and TRANSPORT_HOST_CODE');
  const response = await fetch(`${url}/~/login`, {
    method: 'POST',
    body: new URLSearchParams({ password }),
    redirect: 'manual',
    signal: AbortSignal.timeout(10000),
  });
  assert.ok(response.ok, `Login ${url}: ${response.status}`);
  return response.headers
    .getSetCookie()
    .map((s) => s.split(';')[0])
    .join('; ');
}
const cookie = await login(caller, process.env.TRANSPORT_BENCH_CODE);
const hostCookie =
  phase === 'offline'
    ? undefined
    : await login(host, process.env.TRANSPORT_HOST_CODE);
let lastSent = Date.now();
async function write(name, nest = channel, claimedAuthor = author) {
  const sent = (lastSent = Math.max(Date.now(), lastSent + 1));
  const started = Date.now();
  const response = await fetch(
    `${caller}/~/request/channels/channel-request-1`,
    {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: {
          nest,
          action: {
            post: {
              add: {
                author: claimedAuthor,
                sent,
                kind: '/chat',
                blob: null,
                meta: null,
                content: [
                  { inline: [`Cross-ship request eval ${name} ${sent}`] },
                ],
              },
            },
          },
        },
      }),
      signal: AbortSignal.timeout(40000),
    }
  );
  const text = await response.text();
  const result = {
    name,
    sent,
    status: response.status,
    elapsedMs: Date.now() - started,
    body: response.ok ? JSON.parse(text) : text,
  };
  results.push(result);
  await writeFile(
    resolve(output, `${phase}.json`),
    JSON.stringify(results, null, 2)
  );
  console.log(name, result.status, `${result.elapsedMs} ms`);
  return result;
}
async function hostPosts() {
  const response = await fetch(
    `${host}/~/scry/channels/v5/${channel}/posts/newest/100/post.json`,
    {
      headers: { Cookie: hostCookie },
      signal: AbortSignal.timeout(10000),
    }
  );
  assert.ok(response.ok, `Host scry ${response.status}`);
  const body = await response.json();
  return Object.values(body.posts);
}
async function verifyStored(samples) {
  const posts = await hostPosts();
  for (const sample of samples) {
    const matches = posts.filter((post) => post.essay?.sent === sample.sent);
    sample.storedCopies = matches.length;
    assert.equal(matches.length, 1, `${sample.name}: host stores one post`);
    if (sample.status === 200) {
      assert.equal(sample.body.nest, channel);
      assert.equal(sample.body.response.post.id, matches[0].seal.id);
      assert.deepEqual(sample.body.response.post['r-post'].set, matches[0]);
      sample.resultMatchesHost = true;
    }
  }
}
try {
  if (phase === 'online') {
    const accepted = [];
    for (let i = 0; i < 3; i++) accepted.push(await write(`sequential-${i}`));
    accepted.push(
      ...(await Promise.all(
        Array.from({ length: 3 }, (_, i) => write(`concurrent-${i}`))
      ))
    );
    for (const sample of accepted) assert.equal(sample.status, 200);
    await verifyStored(accepted);
    const forbidden = await write(
      'host-rejects-forged-author',
      channel,
      channel.split('/')[1]
    );
    assert.equal(forbidden.status, 500);
    const missing = await write(
      'host-rejects-missing-channel',
      channel.replace('transport-benchmark', 'transport-benchmark-missing')
    );
    assert.equal(missing.status, 500);
    for (const sample of [forbidden, missing]) {
      const { error } = JSON.parse(sample.body);
      assert.equal(error.code, 'operation_rejected');
      assert.equal(error.completion, 'rejected');
      assert.ok(error.diagnostics.length > 0, 'remote Gall trace retained');
    }
    const posts = await hostPosts();
    assert.ok(posts.every((post) => post.essay?.sent !== forbidden.sent));
  } else if (phase === 'operations') {
    const created = await write('operations-create');
    assert.equal(created.status, 200);
    const storedId = created.body.response.post.id;
    const toUd = (value) => value.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const id = toUd(storedId);
    async function mutate(name, action) {
      const started = Date.now();
      const response = await fetch(
        `${caller}/~/request/channels/channel-request-1`,
        {
          method: 'POST',
          headers: { Cookie: cookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: { nest: channel, action: { post: action } },
          }),
          signal: AbortSignal.timeout(40000),
        }
      );
      const body = await response.text();
      results.push({
        name,
        status: response.status,
        elapsedMs: Date.now() - started,
        body,
      });
      assert.equal(response.status, 200, `${name}: ${body}`);
      const post = JSON.parse(body).response.post['r-post'].set;
      const stored = (await hostPosts()).find(
        (p) => (p.seal?.id ?? p.id) === storedId
      );
      // ca-apply-post merges content/reactions/replies but retains the subscriber's mod-at.
      const comparable = (value) =>
        JSON.parse(
          JSON.stringify(value, (key, item) =>
            key === 'mod-at' ? undefined : item
          )
        );
      assert.deepEqual(
        comparable(post),
        comparable(stored),
        `${name}: result matches replicated host content`
      );
      console.log(name, response.status);
      return post;
    }
    const essay = created.body.response.post['r-post'].set.essay;
    await mutate('edit', {
      edit: {
        id,
        essay: { ...essay, content: [{ inline: ['Edited HTTP result'] }] },
      },
    });
    await mutate('react', { 'add-react': { id, ship: author, react: '👍' } });
    await mutate('unreact', { 'del-react': { id, ship: author } });
    const parent = await mutate('reply', {
      reply: {
        id,
        action: {
          add: {
            author,
            sent: Date.now(),
            content: [{ inline: ['HTTP reply'] }],
            blob: null,
          },
        },
      },
    });
    const replyId = Object.keys(parent.seal.replies)[0];
    assert.ok(replyId, 'Host stored the reply');
    await mutate('delete-reply', {
      reply: { id, action: { del: toUd(replyId) } },
    });
    await mutate('delete', { del: id });
  } else if (phase === 'offline') {
    const timeout = await write('host-offline');
    assert.equal(timeout.status, 504);
    assert.ok(timeout.elapsedMs >= 29000 && timeout.elapsedMs < 40000);
  } else {
    const [timedOut] = JSON.parse(
      await readFile(resolve(output, 'offline.json'), 'utf8')
    );
    assert.equal(timedOut.status, 504);
    const deadline = Date.now() + 120000;
    while (
      !(await hostPosts()).some((post) => post.essay?.sent === timedOut.sent)
    ) {
      assert.ok(
        Date.now() < deadline,
        'Ames eventually delivers the timed-out write'
      );
      await sleep(1000);
    }
    await verifyStored([timedOut]);
    results.push({
      ...timedOut,
      name: 'late-ames-delivery-without-http-retry',
    });
    const next = await write('request-after-late-result');
    assert.equal(next.status, 200);
    await verifyStored([next]);
  }
  console.log(`PASS ${phase}`);
} finally {
  await writeFile(
    resolve(output, `${phase}.json`),
    JSON.stringify(results, null, 2)
  );
}
