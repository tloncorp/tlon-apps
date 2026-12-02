// Run in the network namespace of a dedicated fake ship and local OTLP stack.
// The ship's %logs OTLP endpoint must already point at that collector.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { text as readText } from 'node:stream/consumers'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, readCookie } from './lib/authenticated-client.mjs'

const [url, cookieFile] = process.argv.slice(2)
assert.ok(cookieFile, 'Usage: node tests-js/turn-tracing.mjs BOT_URL BOT_COOKIE')
assert.equal(new URL(url).hostname, '127.0.0.1')
const client = new Client({ url, auth: await readCookie(cookieFile) })
const loki = 'http://127.0.0.1:3100'
const tempo = 'http://127.0.0.1:3200'
let attempts = 0
const model = createServer(async (req, res) => {
  await readText(req)
  attempts++
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({
    choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'Done.' } }],
    usage: { prompt_tokens: 30, completion_tokens: attempts },
  }))
})

async function until(description, lookup) {
  const deadline = Date.now() + 60_000
  do {
    const result = await lookup()
    if (result) return result
    await sleep(500)
  } while (Date.now() < deadline)
  throw Error('Timed out waiting for ' + description)
}

async function turnLogs(start) {
  const url = new URL('/loki/api/v1/query_range', loki)
  url.search = new URLSearchParams({
    query: '{service_name="/gall/harness"} |= "harness.turn.completed"',
    start: String(BigInt(start) * 1_000_000n), direction: 'forward', limit: '10',
  })
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  assert.equal(response.status, 200)
  const { data } = await response.json()
  return data.result.flatMap(({ stream, values }) =>
    values.map(([, , metadata]) => ({ ...stream, ...metadata })))
}

async function turnSpan(traceId) {
  const response = await fetch(new URL('/api/traces/' + traceId, tempo), {
    headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000),
  })
  if (response.status === 404) return
  assert.equal(response.status, 200)
  const trace = await response.json()
  const spans = trace.batches.flatMap(batch => batch.scopeSpans.flatMap(scope => scope.spans))
  assert.equal(spans.length, 1)
  const [span] = spans
  const id = /^[a-f0-9]{32}$/.test(span.traceId) ? span.traceId : Buffer.from(span.traceId, 'base64').toString('hex')
  assert.equal(id, traceId)
  assert.equal(span.name, 'harness.turn')
  assert.ok(!span.parentSpanId)
  assert.ok(BigInt(span.endTimeUnixNano) > BigInt(span.startTimeUnixNano))
  return span
}

let sid
try {
  await new Promise(resolve => model.listen(0, '127.0.0.1', resolve))
  await client.start()
  ;({ sessionId: sid } = await client.call('session/new', { name: 'trace-' + randomUUID() }))
  await client.call('harness/session/configure', { sessionId: sid, config: {
    url: 'http://127.0.0.1:' + model.address().port + '/completions',
    model: 'fixture', key: '', headers: [], 'max-context': 123456, system: 'Answer briefly.', tools: [],
  } })
  const start = Date.now()
  for (const text of ['First turn.', 'Second turn.']) {
    const done = await client.call('session/prompt', { sessionId: sid, prompt: [{ type: 'text', text }] })
    assert.equal(done.stopReason, 'end_turn')
  }
  assert.equal(attempts, 2)
  const logs = await until('two terminal records in Loki', async () => {
    const records = await turnLogs(start)
    if (records.length >= 2) return records
  })
  assert.equal(logs.length, 2)
  assert.ok(logs[0].session)
  assert.equal(logs[0].session, logs[1].session)
  assert.notEqual(logs[0].request, logs[1].request)
  assert.notEqual(logs[0].trace_id, logs[1].trace_id)
  for (const [index, log] of logs.entries()) {
    assert.equal(Number(log.completion_tokens), index + 1)
    assert.match(log.trace_id, /^[a-f0-9]{32}$/)
    const span = await until('Tempo trace ' + log.trace_id, () => turnSpan(log.trace_id))
    const request = span.attributes.find(attr => attr.key === 'request')
    assert.equal(String(request.value.intValue), log.request)
    console.log('Turn %d, request %s, trace %s, duration %d ms',
      index + 1, log.request, log.trace_id,
      Number(BigInt(span.endTimeUnixNano) - BigInt(span.startTimeUnixNano)) / 1e6)
  }
} finally {
  try { if (sid) await client.call('session/delete', { sessionId: sid }) }
  finally { await client.close(); model.close() }
}
