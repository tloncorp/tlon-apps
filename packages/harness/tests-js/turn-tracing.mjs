// Run in the network namespace of a dedicated fake ship and local OTLP stack.
// The ship's %logs OTLP endpoint must already point at that collector.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { text as readText } from 'node:stream/consumers'
import { setTimeout as sleep } from 'node:timers/promises'
import { instant } from './lib/loki.mjs'
import { attributes, turnSpans } from './lib/turn-spans.mjs'
import { queries } from '../fixtures/observability/dashboard.mjs'
import { Client, readCookie } from './lib/authenticated-client.mjs'

const [url, cookieFile] = process.argv.slice(2)
assert.ok(cookieFile, 'Usage: node tests-js/turn-tracing.mjs BOT_URL BOT_COOKIE')
assert.equal(new URL(url).hostname, '127.0.0.1')
const client = new Client({ url, auth: await readCookie(cookieFile) })
const loki = 'http://127.0.0.1:3100'
let attempts = 0, scenario, releaseTool
const model = createServer(async (req, res) => {
  if (req.url === '/tool') {
    await new Promise(resolve => { releaseTool = resolve })
    res.end('PRIVATE_TOOL_OUTPUT')
    return
  }
  const body = JSON.parse(await readText(req))
  attempts++
  if (scenario === 'Billing.' || scenario === 'Rate limit.') {
    res.writeHead(scenario === 'Billing.' ? 402 : 429, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'PRIVATE_PROVIDER_BODY' }))
    return
  }
  if (scenario === 'Tool.' && body.messages.at(-1).role !== 'tool') {
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({
      choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: '', tool_calls: [
        { id: 'PRIVATE_CALL_ID', type: 'function', function: { name: 'calculate', arguments: '{"operation":"PRIVATE_OPERATION","values":[2]}' } },
        { id: 'PRIVATE_SECOND_CALL_ID', type: 'function', function: { name: 'calculate', arguments: '{"operation":"PRIVATE_OPERATION","values":[2]}' } },
        { id: 'PRIVATE_FETCH_ID', type: 'function', function: { name: 'http_fetch', arguments: JSON.stringify({ url: `http://127.0.0.1:${model.address().port}/tool` }) } },
      ] } }], usage: { prompt_tokens: 30, completion_tokens: attempts },
    }))
    return
  }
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

async function turnLogs(start, event = 'harness.turn.completed') {
  const url = new URL('/loki/api/v1/query_range', loki)
  url.search = new URLSearchParams({
    query: '{service_name="/gall/harness"} |= ' + JSON.stringify(event),
    start: String(BigInt(start) * 1_000_000n), direction: 'forward', limit: '10',
  })
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  assert.equal(response.status, 200)
  const { data } = await response.json()
  return data.result.flatMap(({ stream, values }) =>
    values.map(([, , metadata]) => ({ ...stream, ...metadata })))
}

let sid
try {
  await new Promise(resolve => model.listen(0, '127.0.0.1', resolve))
  await client.start()
  ;({ sessionId: sid } = await client.call('session/new', { name: 'trace-' + randomUUID() }))
  await client.call('harness/session/configure', { sessionId: sid, config: {
    url: 'http://127.0.0.1:' + model.address().port + '/completions',
    model: 'fixture', key: '', headers: [], 'max-context': 123456, system: 'Answer briefly.', tools: ['web'],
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
    const { root: span, children } = await until('Tempo trace ' + log.trace_id, () => turnSpans(log.trace_id, 1))
    assert.equal(children[0].name, 'harness.model.attempt')
    assert.equal(attributes(children[0]).outcome, 'success')
    const request = span.attributes.find(attr => attr.key === 'request')
    assert.equal(String(request.value.intValue), log.request)
    console.log('Turn %d, request %s, trace %s, duration %d ms',
      index + 1, log.request, log.trace_id,
      Number(BigInt(span.endTimeUnixNano) - BigInt(span.startTimeUnixNano)) / 1e6)
  }
  for (const [prompt, outcomes] of [['Billing.', ['credits']], ['Rate limit.', ['rate-limit']], ['Tool.', ['error', 'error', 'success', 'success', 'success']]]) {
    scenario = prompt
    const since = Date.now()
    const request = client.call('session/prompt', { sessionId: sid, prompt: [{ type: 'text', text: prompt }] })
    let activeTool
    if (prompt === 'Tool.') {
      request.catch(() => {})
      await until('HTTP tool request', () => releaseTool)
      activeTool = await until('Grafana waiting on the tool', async () =>
        (await instant(queries.inFlight, since)).find(row => row.stage === 'waiting_on_tool'))
      releaseTool()
      assert.equal((await request).stopReason, 'end_turn')
    } else await assert.rejects(request)
    const row = await until('settlement for ' + prompt, async () => (await turnLogs(since, 'harness.run.settled'))[0])
    assert.equal(row.execution, prompt === 'Tool.' ? 'reply' : 'failure')
    const { children } = await until('child spans for ' + prompt, () => turnSpans(row.trace_id, outcomes.length))
    assert.deepEqual(children.map(span => attributes(span).outcome).sort(), outcomes)
    assert.ok(!JSON.stringify(children).includes('PRIVATE_'))
    const tools = children.filter(span => span.name === 'harness.tool.execution').map(attributes)
    if (prompt === 'Tool.') {
      assert.deepEqual(tools.map(attrs => attrs.tool).sort(), ['calculate', 'calculate', 'http_fetch'])
      assert.equal(activeTool.trace_id, row.trace_id)
      assert.ok(Number(tools.find(attrs => attrs.tool === 'http_fetch').duration_ms) > 0)
      const toolLogs = (event, count) => until(event + ' in Loki', async () => {
        const records = (await turnLogs(since, event + ' ')).filter(log => log.trace_id === row.trace_id)
        if (records.length >= count) return records
      })
      const errors = await toolLogs('harness.tool.error', 2)
      assert.equal(errors.length, 2)
      assert.equal(new Set(errors.map(log => log.span_id)).size, 2)
      assert.equal(errors[0].error_fingerprint, errors[1].error_fingerprint)
      assert.ok(!JSON.stringify(errors).includes('PRIVATE_'))
      for (const log of errors) {
        assert.equal(log.session, row.session)
        assert.equal(log.tool, 'calculate')
        assert.match(log.error_message, /calculate needs operation/)
        assert.ok(log.error_fingerprint)
        const span = children.find(child => child.spanId === log.span_id ||
          Buffer.from(child.spanId, 'base64').toString('hex') === log.span_id)
        assert.equal(span?.name, 'harness.tool.execution')
        assert.equal(attributes(span).error_fingerprint, log.error_fingerprint)
        assert.equal(attributes(span).error_message, log.error_message)
      }
      const executions = await toolLogs('harness.tool.execution', 3)
      assert.equal(executions.length, 3)
      assert.ok(executions.every(log => !log.error_message && !log.error_fingerprint))
    }
    for (const span of children) {
      const attrs = attributes(span)
      if (span.name === 'harness.tool.execution') {
        assert.equal(attrs.outcome, attrs.tool === 'calculate' ? 'error' : 'success')
      } else {
        assert.equal(span.name, 'harness.model.attempt')
        assert.deepEqual([attrs.provider, attrs.model, attrs.route], ['custom', 'fixture', 'initial'])
      }
    }
    console.log(prompt, row.execution, row.trace_id, outcomes.join(', '))
  }
  for (const [expr, expected] of [[queries.attempts, { success: 4, credits: 1, 'rate-limit': 1 }], [queries.toolFailures, { calculate: 2 }]]) {
    await until('dashboard counts', async () => {
      const rows = await instant(expr, start)
      const actual = Object.fromEntries(rows.map(row => [row.tool || row.outcome, row.value]))
      if (Object.values(actual).reduce((a, b) => a + b, 0) < Object.values(expected).reduce((a, b) => a + b, 0)) return
      assert.deepEqual(actual, expected)
      return true
    })
  }
} finally {
  releaseTool?.()
  try { if (sid) await client.call('session/delete', { sessionId: sid }) }
  finally { await client.close(); model.close() }
}
