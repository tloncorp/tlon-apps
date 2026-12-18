import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const caller = process.env.TRANSPORT_SHIP_URL ?? 'http://127.0.0.1:18082';
const host = process.env.TRANSPORT_HOST_URL ?? 'http://127.0.0.1:18080';
const results = [];
async function login(url, password) {
  assert.ok(password, 'Set TRANSPORT_BENCH_CODE and TRANSPORT_HOST_CODE');
  const response = await fetch(`${url}/~/login`, {
    method: 'POST',
    body: new URLSearchParams({ password }),
    redirect: 'manual',
  });
  assert.ok(response.status < 400);
  return response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
}
const callerCookie = await login(caller, process.env.TRANSPORT_BENCH_CODE);
const hostCookie = await login(host, process.env.TRANSPORT_HOST_CODE);
async function check(name, url, cookie, status, supported, method = 'GET') {
  const response = await fetch(url, {
    method,
    headers: cookie ? { Cookie: cookie } : {},
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.text();
  results.push({ name, status: response.status, body });
  assert.equal(response.status, status, name);
  if (supported !== undefined)
    assert.deepEqual(JSON.parse(body), { version: 1, supported }, name);
  console.log(`PASS ${name}`);
}
const endpoint = `${caller}/~/request-capabilities/`;
try {
  await check(
    'compatible DM peer',
    `${endpoint}chat/ships/~bus.json`,
    callerCookie,
    200,
    true
  );
  await check(
    'unknown DM peer',
    `${endpoint}chat/ships/~bud.json`,
    callerCookie,
    200,
    false
  );
  await check(
    'compatible channel host',
    `${endpoint}channels/host/~bus.json`,
    callerCookie,
    200,
    true
  );
  if (process.env.TRANSPORT_CLUB_ID) {
    await check(
      'mixed group DM',
      `${endpoint}chat/club/${process.env.TRANSPORT_CLUB_ID}.json`,
      callerCookie,
      200,
      true
    );
  }
  await check(
    'authentication required',
    `${endpoint}chat/ships/~bus.json`,
    undefined,
    403
  );
  await check(
    'preflight is read-only',
    `${endpoint}chat/ships/~bus.json`,
    callerCookie,
    405,
    undefined,
    'POST'
  );
  await check(
    'unpatched initiating runtime',
    `${host}/~/request-capabilities/chat/ships/~nec.json`,
    hostCookie,
    404
  );
} finally {
  await mkdir('.evidence/write-negotiation', { recursive: true });
  await writeFile(
    '.evidence/write-negotiation/capabilities.json',
    JSON.stringify(results, null, 2)
  );
}
