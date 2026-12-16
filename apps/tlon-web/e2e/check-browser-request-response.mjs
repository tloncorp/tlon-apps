import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const base = process.env.TRANSPORT_APP_URL ?? 'http://localhost:8907';
const code = process.env.TRANSPORT_BENCH_CODE;
if (!code)
  throw new Error('Set TRANSPORT_BENCH_CODE for the disposable caller ship');
const channel =
  process.env.TRANSPORT_BENCH_CHANNEL ?? 'chat/~bus/transport-benchmark';
const kind = channel.startsWith('~')
  ? 'dm'
  : channel.startsWith('0v')
    ? 'group-dm'
    : 'channel';
const requestPath =
  kind === 'dm'
    ? '/~/request/chat/chat-dm-request-1'
    : kind === 'group-dm'
      ? '/~/request-first/chat/chat-club-request-1'
      : '/~/request/channels/channel-request-1';
const group = '~bus/transport-benchmark';
const legacy = process.env.TRANSPORT_EXPECT_LEGACY === 'true';
const disconnectUpdates = process.env.TRANSPORT_DISCONNECT_UPDATES === 'true';
const output = `.evidence/browser-request-response-${kind}${disconnectUpdates ? '-offline-updates' : ''}${legacy ? '-legacy' : ''}`;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    window.__evalSockets = [];
    window.WebSocket = class extends NativeWebSocket {
      constructor(...args) {
        // Chromium blocks port 1 locally, so reconnection fails without
        // affecting the HTTP request/result endpoint.
        if (
          window.__evalBlockShipSockets &&
          String(args[0]).includes('/~/channel/')
        )
          args[0] = 'ws://127.0.0.1:1/~/channel/blocked';
        super(...args);
        window.__evalSockets.push(this);
      }
    };
  });
  const requests = [];
  const sockets = [];
  const frames = [];
  const received = [];
  const capabilities = [];
  page.on('response', async (r) => {
    if (r.url().includes('/~/request-capabilities/'))
      capabilities.push({
        url: r.url(),
        status: r.status(),
        body: await r.text(),
      });
  });
  page.on('request', (r) =>
    requests.push({ method: r.method(), url: r.url() })
  );
  page.on('websocket', (socket) => {
    if (!socket.url().includes('/~/channel/')) return;
    sockets.push(socket.url());
    socket.on('framereceived', (frame) =>
      received.push(JSON.parse(String(frame.payload)))
    );
    socket.on('framesent', (frame) =>
      frames.push(JSON.parse(String(frame.payload)))
    );
  });
  const login = await page.request.post(`${base}/~/login`, {
    form: { password: code },
  });
  assert.ok(login.ok());
  await page.goto(
    kind === 'channel'
      ? `${base}/apps/groups/group/${encodeURIComponent(group)}/channel/${encodeURIComponent(channel)}`
      : `${base}/apps/groups/${kind}/${encodeURIComponent(channel)}`,
    { waitUntil: 'domcontentloaded', timeout: 120000 }
  );
  const input = page.getByTestId('MessageInput');
  await input.waitFor({ state: 'visible', timeout: 120000 });
  if (disconnectUpdates) {
    await page.evaluate(() => {
      window.__evalBlockShipSockets = true;
      for (const socket of window.__evalSockets) {
        if (socket.url.includes('/~/channel/')) socket.close();
      }
    });
    await page.waitForFunction(() =>
      window.__evalSockets
        .filter((socket) => socket.url.includes('/~/channel/'))
        .every((socket) => socket.readyState !== WebSocket.OPEN)
    );
  }
  const content = `Browser HTTP completion ${Date.now()}`;
  await input.fill(content);
  requests.length = 0;
  frames.length = 0;
  capabilities.length = 0;
  const responsePromise = legacy
    ? undefined
    : page.waitForResponse((r) => r.url().includes(requestPath), {
        timeout: 40000,
      });
  void responsePromise?.catch(() => {});
  await input.press('Enter');
  let result;
  if (legacy) {
    await expect
      .poll(
        () => {
          const write = frames
            .flat()
            .find(
              (f) =>
                f.action === 'poke' &&
                ['channels', 'chat'].includes(f.app) &&
                JSON.stringify(f.json).includes(content)
            );
          return (
            write &&
            received.some(
              (f) => f.response === 'poke' && f.id === write.id && 'ok' in f
            )
          );
        },
        { timeout: 40000 }
      )
      .toBeTruthy();
  } else {
    const response = await responsePromise;
    assert.equal(response.status(), 200);
    result = await response.json();
    if (kind === 'channel') {
      assert.equal(result.nest, channel);
      assert.ok(
        JSON.stringify(
          result.response.post['r-post'].set.essay.content
        ).includes(content)
      );
    } else {
      assert.equal(result.recipient, '~bus');
      assert.ok(
        JSON.stringify(result.result.response.add.essay.content).includes(
          content
        )
      );
    }
  }
  assert.equal(capabilities.length, 1);
  if (legacy) {
    assert.ok(
      capabilities[0].status === 404 ||
        JSON.parse(capabilities[0].body).version !== 1 ||
        JSON.parse(capabilities[0].body).supported === false
    );
  } else
    assert.deepEqual(JSON.parse(capabilities[0].body), {
      version: 1,
      supported: true,
    });
  assert.equal(
    requests.filter((r) => r.method === 'POST' && r.url.includes(requestPath))
      .length,
    legacy ? 0 : 1
  );
  assert.equal(requests.filter((r) => r.url.includes('/~/channel/')).length, 0);
  assert.ok(sockets.length > 0);
  assert.equal(
    frames
      .flat()
      .filter(
        (f) =>
          f.action === 'poke' &&
          ['channels', 'chat'].includes(f.app) &&
          JSON.stringify(f.json).includes(content)
      ).length,
    legacy ? 1 : 0
  );
  await page
    .getByTestId('Post')
    .getByText(content, { exact: true })
    .waitFor({ state: 'visible' });
  if (disconnectUpdates) {
    assert.equal(
      await page.evaluate(
        () =>
          window.__evalSockets.filter(
            (socket) =>
              socket.url.includes('/~/channel/') &&
              socket.readyState === WebSocket.OPEN
          ).length
      ),
      0
    );
  }
  await page.screenshot({ path: `${output}/app.png` });
  await writeFile(
    `${output}/result.json`,
    JSON.stringify(
      {
        content,
        disconnectUpdates,
        legacy,
        capabilities,
        result,
        requests,
        sockets,
        frames,
        received,
      },
      null,
      2
    )
  );
  console.log(
    legacy
      ? 'PASS: preflight selected one legacy write with its normal ACK, without an HTTP write attempt.'
      : disconnectUpdates
        ? 'PASS: composer completed over HTTP with zero open ship WebSockets and reconnects blocked.'
        : 'PASS: composer send returned the completed host post over one HTTP request; live updates use WebSocket.'
  );
} catch (error) {
  for (const context of browser.contexts())
    for (const page of context.pages()) {
      console.error(
        'Page:',
        page.url(),
        (await page.locator('body').innerText()).slice(0, 6000)
      );
      await page.screenshot({ path: `${output}/failure.png` });
    }
  throw error;
} finally {
  await browser.close();
}
