import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const url = process.env.TRANSPORT_SHIP_URL ?? 'http://127.0.0.1:18082';
const code = process.env.TRANSPORT_BENCH_CODE;
if (!code) throw new Error('Set TRANSPORT_BENCH_CODE for the disposable ship');
const output = resolve(
  process.env.TRANSPORT_BENCH_OUTPUT ?? '.evidence/http-request'
);
await mkdir(output, { recursive: true });
const endpoint = `${url}/~/request/hood/helm-hi`;
const results = [];
async function check(name, target, options, status, code, completion) {
  const start = Date.now();
  const response = await fetch(target, {
    ...options,
    signal: AbortSignal.timeout(40000),
  });
  const body = await response.text();
  const result = {
    name,
    status: response.status,
    elapsedMs: Date.now() - start,
    body,
  };
  results.push(result);
  await writeFile(
    resolve(output, 'contract.json'),
    JSON.stringify(results, null, 2)
  );
  console.log(name, response.status, result.elapsedMs);
  assert.equal(response.status, status, name);
  assert.match(response.headers.get('content-type'), /application\/json/);
  const failure = JSON.parse(body).error;
  assert.equal(failure.code, code);
  assert.equal(failure.completion, completion);
  assert.ok(failure.reason.length > 0);
  assert.ok(Array.isArray(failure.diagnostics));
  if (status === 500)
    assert.ok(failure.diagnostics.length > 0, 'Gall trace retained');
  return result;
}
await check(
  'unauthenticated',
  endpoint,
  { method: 'POST', body: '"eval"' },
  403,
  'authentication_required',
  'not_started'
);
const login = await fetch(`${url}/~/login`, {
  method: 'POST',
  body: new URLSearchParams({ password: code }),
  redirect: 'manual',
});
assert.ok(login.status < 400, 'login');
const cookie = login.headers
  .getSetCookie()
  .map((value) => value.split(';')[0])
  .join('; ');
assert.ok(cookie, 'login cookie');
const headers = { Cookie: cookie };
await check(
  'wrong-method',
  endpoint,
  { headers },
  405,
  'method_not_allowed',
  'not_started'
);
await check(
  'invalid-json',
  endpoint,
  { method: 'POST', headers, body: '{' },
  400,
  'invalid_request',
  'not_started'
);
await check(
  'rejected-operation',
  `${url}/~/request/channels/channel-request-1`,
  {
    method: 'POST',
    headers,
    body: '{}',
  },
  500,
  'operation_rejected',
  'rejected'
);
const timeout = await check(
  'ack-is-not-completion',
  `${url}/~/request/channels/channel-action-2`,
  {
    method: 'POST',
    headers,
    body: JSON.stringify({
      channel: {
        nest: 'chat/~nec/transport-benchmark',
        action: {
          post: {
            add: {
              author: '~nec',
              sent: Date.now(),
              kind: '/chat',
              blob: null,
              meta: null,
              content: [{ inline: ['ACK-only HTTP timeout eval'] }],
            },
          },
        },
      },
    }),
  },
  504,
  'completion_unknown',
  'unknown'
);
assert.ok(
  timeout.elapsedMs >= 29000 && timeout.elapsedMs < 40000,
  'bounded server timeout'
);
