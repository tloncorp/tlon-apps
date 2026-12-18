import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const url =
  process.env.TRANSPORT_BENCH_URL ??
  'http://localhost:8903/apps/groups/transport-benchmark.html';
const code = process.env.TRANSPORT_BENCH_CODE;
if (!code)
  throw new Error('Set TRANSPORT_BENCH_CODE for a disposable test ship');
const mode = process.argv[2] ?? 'compare';
if (!['compare', 'messages', 'auto', 'reliability'].includes(mode))
  throw new Error('Expected compare, messages, auto, or reliability');
const output = resolve(
  process.env.TRANSPORT_BENCH_OUTPUT ?? '.evidence/transport'
);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1400, height: 1100 },
  });
  page.on('pageerror', (error) => console.error(error));
  const frames = [];
  page.on('websocket', (socket) => {
    if (!socket.url().includes('/~/channel/')) return;
    frames.push({ type: 'socket', url: socket.url() });
    socket.on('framesent', ({ payload }) =>
      frames.push({ type: 'sent', payload: String(payload) })
    );
    socket.on('framereceived', ({ payload }) =>
      frames.push({ type: 'received', payload: String(payload) })
    );
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const login = await page.request.post(new URL('/~/login', url).href, {
    form: { password: code },
  });
  if (!login.ok()) throw new Error(`Login failed: ${login.status()}`);
  await page.waitForFunction(
    () => typeof window.measureTransport === 'function'
  );
  const channelId =
    mode === 'messages'
      ? await page.evaluate(() => window.prepareMessages())
      : undefined;
  let result;
  if (mode === 'reliability') {
    result = await page.evaluate(async () =>
      (await import('./e2e/transport-reliability.ts')).checkReliability()
    );
  } else {
    for (
      let round = 0;
      round <
      (mode === 'auto' ? 1 : Number(process.env.TRANSPORT_BENCH_ROUNDS ?? 3));
      round++
    ) {
      for (const concurrency of mode === 'auto' ? [2] : [1, 10]) {
        for (const transport of mode === 'auto'
          ? ['auto']
          : round % 2
            ? ['websocket', 'sse']
            : ['sse', 'websocket']) {
          const sample = await page.evaluate(
            ({ transport, concurrency, count, channelId }) =>
              window.measureTransport(transport, count, concurrency, channelId),
            {
              transport,
              concurrency,
              channelId,
              count:
                mode === 'auto'
                  ? 10
                  : Number(process.env.TRANSPORT_BENCH_COUNT ?? 50),
            }
          );
          console.log(
            JSON.stringify({
              ...sample,
              samples: undefined,
              deliverySamples: undefined,
            })
          );
          if (sample.failures) throw new Error('Pokes failed');
        }
      }
    }
    result = await page.evaluate(() => window.transportResults);
  }
  await writeFile(
    resolve(output, `${mode}.json`),
    JSON.stringify(result, null, 2)
  );
  await writeFile(
    resolve(output, `${mode}-frames.json`),
    JSON.stringify(frames, null, 2)
  );
  await page.screenshot({
    path: resolve(output, `${mode}.png`),
    fullPage: true,
  });
  console.log(`Saved ${mode} evidence to ${output}`);
} finally {
  await browser.close();
}
