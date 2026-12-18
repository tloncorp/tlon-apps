import { chromium } from '@playwright/test';
import net from 'node:net';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const target = new URL(
  process.env.TRANSPORT_BENCH_URL ??
    'http://localhost:8905/apps/groups/transport-benchmark.html'
);
const code = process.env.TRANSPORT_BENCH_CODE;
const port = Number(process.env.TRANSPORT_EVAL_PROXY_PORT);
if (!code || !port)
  throw new Error(
    'Set TRANSPORT_BENCH_CODE and TRANSPORT_EVAL_PROXY_PORT (reserve with stim ports get transport-reliability)'
  );
if (target.protocol !== 'http:')
  throw new Error('Use a local HTTP Vite server for this TCP fault proxy');
const output = resolve(
  process.env.TRANSPORT_BENCH_OUTPUT ?? '.evidence/write-confirmation'
);
await mkdir(output, { recursive: true });
const pairs = new Set();
let stalled = false;
const proxy = net.createServer((socket) => {
  const upstream = net.connect(
    Number(target.port || 80),
    target.hostname === 'localhost' ? '127.0.0.1' : target.hostname
  );
  const pair = { socket, upstream };
  pairs.add(pair);
  socket.pipe(upstream);
  upstream.pipe(socket);
  if (stalled) upstream.pause();
  const close = () => {
    socket.destroy();
    upstream.destroy();
    pairs.delete(pair);
  };
  socket.on('error', close);
  upstream.on('error', close);
  socket.on('close', close);
  upstream.on('close', close);
});
await new Promise((resolve, reject) => {
  proxy.once('error', reject);
  proxy.listen(port, '127.0.0.1', resolve);
});
function stall(value) {
  stalled = value;
  for (const { upstream } of pairs)
    if (value) upstream.pause();
    else upstream.resume();
}
const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const transport of (
    process.env.TRANSPORT_EVAL_TRANSPORTS ?? 'sse,websocket,http'
  ).split(',')) {
    for (const scenario of [
      'baseline',
      'missing-subscription',
      'downlink-stall',
    ]) {
      const context = await browser.newContext();
      const page = await context.newPage();
      const requests = [];
      const sockets = [];
      page.on('request', (request) =>
        requests.push({ method: request.method(), url: request.url() })
      );
      page.on('websocket', (socket) => {
        if (socket.url().includes('/~/channel/')) sockets.push(socket.url());
      });
      const url = new URL(target);
      url.hostname = '127.0.0.1';
      url.port = String(port);
      try {
        await page.goto(url.href, { waitUntil: 'domcontentloaded' });
        const login = await page.request.post(new URL('/~/login', url).href, {
          form: { password: code },
        });
        if (!login.ok()) throw new Error(`Login failed: ${login.status()}`);
        await page.waitForFunction(
          () => typeof window.prepareMessages === 'function'
        );
        const channelId =
          process.env.TRANSPORT_BENCH_CHANNEL ??
          (await page.evaluate(() => window.prepareMessages()));
        requests.length = 0;
        sockets.length = 0;
        await page.evaluate(
          async ({ transport, channelId }) => {
            const { startWriteEval } =
              await import('./e2e/transport-write-evals.ts');
            window.writeEval = await startWriteEval(transport, channelId);
          },
          { transport, channelId }
        );
        if (scenario === 'missing-subscription')
          await page.evaluate(() => window.writeEval.setSubscription(false));
        if (scenario === 'downlink-stall') stall(true);
        await page.evaluate((scenario) => {
          window.writeEval.mark('scenario', scenario);
          window.writeRun = Promise.all(
            Array.from({ length: 3 }, () => window.writeEval.send())
          );
        }, scenario);
        const duration = scenario === 'downlink-stall' ? 40000 : 21000;
        for (let elapsed = 0; elapsed < duration; elapsed += 10000) {
          await sleep(Math.min(10000, duration - elapsed));
          console.log(
            `${transport} ${scenario}: ${Math.min(duration, elapsed + 10000)} ms`
          );
        }
        stall(false);
        const result = await page.evaluate(async () => {
          await window.writeRun;
          window.writeEval.mark('network-restored');
          await window.writeEval.reconcile();
          return window.writeEval.snapshot();
        });
        result.network = {
          writes: requests.filter(
            (r) => r.method === 'POST' && r.url.includes('/~/request/')
          ).length,
          channelRequests: requests.filter((r) => r.url.includes('/~/channel/'))
            .length,
          sockets: sockets.length,
        };
        const summary = result.summary;
        const passed =
          (transport !== 'http' ||
            (result.network.writes === 3 &&
              result.network.channelRequests === 0 &&
              result.network.sockets === 0 &&
              result.samples.every(
                (s) => !s.ackAt || s.resultMatchesStored
              ))) &&
          summary.reconciled &&
          result.samples.every((s) => s.storedCopies === 1) &&
          (scenario === 'downlink-stall'
            ? summary.storedDespitePokeError === 3
            : summary.acked === 3) &&
          (scenario !== 'baseline' ||
            transport === 'http' ||
            summary.ackedWithoutTimelyFact === 0) &&
          (scenario !== 'missing-subscription' ||
            summary.ackedWithoutTimelyFact === 3);
        results.push({ scenario, passed, ...result });
        console.log(
          JSON.stringify({ scenario, transport, passed, ...summary })
        );
      } catch (error) {
        results.push({
          scenario,
          transport,
          passed: false,
          error: String(error),
        });
        console.error(scenario, transport, error);
      } finally {
        stall(false);
        await page
          .evaluate(() => window.writeEval?.close())
          .catch((error) => console.error('Channel cleanup failed', error));
        await context.close();
        await writeFile(
          resolve(output, 'write-confirmation.json'),
          JSON.stringify(results, null, 2)
        );
      }
    }
  }
} finally {
  await browser.close();
  for (const { socket, upstream } of pairs) {
    socket.destroy();
    upstream.destroy();
  }
  await new Promise((resolve) => proxy.close(resolve));
}
if (results.some((result) => !result.passed)) process.exitCode = 1;
