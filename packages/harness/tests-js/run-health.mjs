// Disposable fake ships only. Runs the dashboard queries against local Loki.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { text as readText } from 'node:stream/consumers'
import { setTimeout as sleep } from 'node:timers/promises'
import { queries } from '../fixtures/observability/dashboard.mjs'
import { HandClient } from '../acp/hand-client.mjs'
import { authorShip } from './lib/author.mjs'
import { Client, readCookie } from './lib/authenticated-client.mjs'
import { instant } from './lib/loki.mjs'
import { turnSpans } from './lib/turn-spans.mjs'
import { rein } from './lib/ship-thread.mjs'

const [botUrl, botCookie, peerUrl, peerCookie, pier] = process.argv.slice(2)
assert.ok(pier, 'Usage: node tests-js/run-health.mjs BOT_URL BOT_COOKIE PEER_URL PEER_COOKIE BOT_PIER')
for (const address of [botUrl, peerUrl]) assert.equal(new URL(address).hostname, '127.0.0.1')
const client = new Client({ url: botUrl, auth: await readCookie(botCookie) })
const peer = new Client({ url: peerUrl, auth: await readCookie(peerCookie) })
const ship = '~' + client.ship
const owner = '~' + peer.ship
assert.equal(ship, '~zod')
assert.ok(['~nec', '~lux'].includes(owner))
const hand = new HandClient(client, { hand: 'tlon', worker: 'run-health-fixture' })
const loki = 'http://127.0.0.1:3100'
const marker = 'run-health-' + randomUUID()
const schedules = []
const priorConfigs = new Map()
let defaults, policy, chatSuspended = false, handSuspended = false, start, held
const model = createServer(async (req, res) => {
  const body = JSON.parse(await readText(req))
  const prompt = body.messages.findLast(message => message.role === 'user')?.content
  const scenario = String(prompt).match(new RegExp(marker + ' ([a-z]+)'))?.[1]
  if (scenario === 'failure') {
    res.writeHead(401, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: { message: 'fixture credentials rejected' } }))
    return
  }
  const finish = () => {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: {
        role: 'assistant', content: scenario === 'silent' ? 'NO_REPLY' : marker + '-' + scenario,
      } }],
      usage: { prompt_tokens: 30, completion_tokens: 3 },
    }))
  }
  if (scenario === 'unacknowledged' || scenario === 'first') held = finish
  else finish()
})

async function until(description, lookup) {
  const deadline = Date.now() + 90_000
  do {
    const result = await lookup()
    if (result) return result
    await sleep(250)
  } while (Date.now() < deadline)
  throw Error('Timed out waiting for ' + description)
}

async function json(base, path, params, headers) {
  const url = new URL(path, base)
  if (params) url.search = new URLSearchParams(params)
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) })
  assert.ok(res.ok, `${url.pathname} HTTP ${res.status} ${await res.clone().text()}`)
  return res.json()
}
const nanos = ms => String(BigInt(ms) * 1_000_000n)
async function rows(query) {
  const { data } = await json(loki, '/loki/api/v1/query_range', { query, start: nanos(start), direction: 'forward' })
  return data.result.flatMap(({ stream, values }) => values.map(([ts, line, metadata]) => ({
    ts, line, ...stream, ...metadata,
  }))).sort((a, b) => a.ts.localeCompare(b.ts))
}
const vector = query => instant(query, start)
async function waiting(stage, traceId) {
  return until(stage, async () => (await vector(queries.inFlight)).find(row =>
    row.stage === stage && (!traceId || row.trace_id === traceId)))
}
const executions = () => rows('{service_name="/gall/harness"} |= "harness.run.settled"')
const deliveries = id => rows(`{service_name=~"/gall/harness(-tlon)?"} |= "harness.delivery" | trace_id="${id}"`)
async function run(index, execution, trigger) {
  const row = await until('execution ' + index, async () => (await executions())[index])
  assert.equal(row.execution, execution)
  assert.equal(row.trigger, trigger)
  assert.match(row.trace_id, /^[a-f0-9]{32}$/)
  return row
}
async function delivery(row, status) {
  const events = await until('hand ' + status, async () => {
    const events = await deliveries(row.trace_id)
    if (events.some(event => event.delivery === status)) return events
  })
  const requested = events.find(event => event.delivery === 'requested')
  assert.equal(requested.service_name, '/gall/harness-tlon')
  const settled = events.find(event => event.delivery === status)
  assert.equal(settled.service_name, status === 'requested' ? '/gall/harness-tlon' : '/gall/harness')
  assert.equal(requested.attempt, settled.attempt)
  return events
}

async function send(scenario) {
  const now = Date.now()
  const timestamp = ((BigInt(now) << 64n) / 1_000n + 170141184475152167957503069145530368000n)
    .toString().replace(/\B(?=(\d{3})+$)/g, '.')
  await peer.pokeAgent('chat', 'chat-dm-action-2', {
    ship, diff: { id: `${owner}/${timestamp}`, delta: { add: { time: null, essay: {
      content: [{ inline: [marker + ' ' + scenario] }], author: owner, sent: now, kind: '/chat', meta: null, blob: null,
    } } } },
  })
}
const status = () => json(client.base, '/~/scry/harness-tlon/status.json', null, { cookie: client.cookie })
async function input(sessionId, scenario) {
  const { entries } = await client.call('harness/session/snapshot', { sessionId })
  return entries.find(entry => entry.role === 'user' && entry.body.includes(marker + ' ' + scenario))
}
async function publication(sessionId, scenario) {
  const entry = await input(sessionId, scenario)
  assert.ok(entry?.inputId)
  return hand.effect(entry.inputId)
}
async function schedule(source, scenario) {
  const id = '0v' + BigInt('0x' + randomUUID().replaceAll('-', '')).toString(32).replace(/\B(?=(.{5})+$)/g, '.')
  const at = new Date(Date.now() + 7_000).toISOString().replace(/\.\d{3}Z$/, 'Z')
  const job = await hand.schedule(source, { id, actor: owner, at, destination: 'dm/' + owner, prompt: marker + ' ' + scenario })
  schedules.push(job.id)
  return job
}

try {
  await new Promise(resolve => model.listen(0, '127.0.0.1', resolve))
  await client.start()
  defaults = await client.call('harness/defaults')
  policy = (await client.call('harness/tlon')).policy
  await client.call('harness/defaults/configure', { config: {
    ...defaults, url: `http://127.0.0.1:${model.address().port}/completions`, model: 'fixture',
    key: '', headers: [], 'max-context': 80_000, system: 'Fixture.', tools: [],
  } })
  await client.call('harness/tlon/configure', { enabled: true, owner, response: 'mentions', allowed: [], channels: [], trusted: [] })
  const { sessions } = await client.call('session/list')
  for (const { sessionId } of sessions.filter(row => row.sessionId.startsWith(peer.ship + '-dm-'))) {
    const config = await client.call('harness/session/config', { sessionId })
    priorConfigs.set(sessionId, config)
    await client.call('harness/session/configure', { sessionId, config: {
      ...config,
      url: `http://127.0.0.1:${model.address().port}/completions`, model: 'fixture', key: '', headers: [],
    } })
  }
  start = Date.now()
  await send('first')
  await until('first model request held', () => held)
  const active = await waiting('waiting_on_model')
  await send('second')
  const queued = await waiting('queued')
  assert.notEqual(queued.trace_id, active.trace_id)
  await rein(pier, 'harness', 'harness-tlon', false)
  handSuspended = true
  held()
  held = undefined
  const first = await run(0, 'reply', 'hand')
  assert.equal(first.trace_id, active.trace_id)
  const pending = await waiting('waiting_for_hand', first.trace_id)
  assert.ok(pending.value >= active.value)
  assert.deepEqual(await deliveries(first.trace_id), [])
  await rein(pier, 'harness', 'harness-tlon', true)
  handSuspended = false
  await delivery(first, 'delivered')
  const sessionId = (await status()).sessions.find(id => id.startsWith(peer.ship + '-dm-'))
  const source = await publication(sessionId, 'first')
  assert.equal(source.status, 'delivered')
  await until('first Messenger reply at peer', async () => {
    const posts = await json(peerUrl, `/~/scry/chat/v4/dm/${ship}/writs/newest/32/light.json`, null, { cookie: peer.cookie })
    return Object.values(posts.writs || {}).some(row => authorShip(row.essay?.author) === ship &&
      JSON.stringify(row.essay.content).includes(marker + '-first'))
  })

  const second = await run(1, 'reply', 'hand')
  await delivery(second, 'delivered')
  assert.equal((await publication(sessionId, 'second')).sessionId, source.sessionId)
  assert.equal(second.session, first.session)
  assert.equal(second.trace_id, queued.trace_id)
  assert.notEqual(second.trace_id, first.trace_id)

  const scheduledJob = await schedule(source.binding, 'scheduled')
  const scheduled = await run(2, 'reply', 'scheduled')
  await delivery(scheduled, 'delivered')
  assert.equal((await publication(scheduledJob.runSessionId, 'scheduled')).sessionId, scheduledJob.runSessionId)
  assert.ok(scheduled.schedule)

  const silentJob = await schedule(source.binding, 'silent')
  const silent = await run(3, 'silent', 'scheduled')
  const quiet = (await hand.schedules(source.binding)).find(job => job.id === silentJob.id)
  assert.equal(quiet.execution, 'completed')
  assert.deepEqual(await deliveries(silent.trace_id), [])
  const silentInput = await input(silentJob.runSessionId, 'silent')
  assert.ok(silentInput?.inputId)
  await assert.rejects(hand.effect(silentInput.inputId), /Unknown effect/)

  await send('failure')
  const failure = await run(4, 'failure', 'hand')
  assert.equal(failure.reason, 'authentication')
  await delivery(failure, 'delivered')

  await send('unacknowledged')
  await until('model request held', () => held)
  const heldModel = await waiting('waiting_on_model')
  assert.ok(heldModel.value >= 0)
  await rein(pier, 'groups', 'chat', false)
  chatSuspended = true
  held()
  const unacknowledged = await run(5, 'reply', 'hand')
  assert.equal(unacknowledged.trace_id, heldModel.trace_id)
  const heldDelivery = await waiting('waiting_on_delivery', heldModel.trace_id)
  assert.ok(heldDelivery.value >= heldModel.value)
  const deliveryHeldAt = Date.now()
  const handEvents = await delivery(unacknowledged, 'requested')
  const finalDelivery = handEvents.find(event => ['failed', 'uncertain'].includes(event.delivery))
  assert.ok(!handEvents.some(event => event.delivery === 'delivered'))
  const outstanding = await publication(sessionId, 'unacknowledged')
  assert.ok(['claimed', 'failed', 'uncertain'].includes(outstanding.status))

  const runs = await executions()
  assert.equal(runs.length, 6)
  assert.equal(new Set(runs.map(row => row.trace_id)).size, 6)
  for (const row of runs) {
    const { root: span, children } = await until('Tempo trace ' + row.trace_id, () => turnSpans(row.trace_id, 1))
    assert.equal(children[0].name, 'harness.model.attempt')
    const elapsed = Number(BigInt(span.endTimeUnixNano) - BigInt(span.startTimeUnixNano)) / 1e6
    assert.ok(Math.abs(elapsed - Number(row.duration_ms)) < 1.01)
    console.log(row.trigger, row.execution, row.reason || '-', row.trace_id, row.duration_ms + 'ms')
  }

  const sum = (values, result) => values.filter(row => row.execution === result).reduce((total, row) => total + row.value, 0)
  const interactive = await vector(queries.interactive)
  assert.equal(sum(interactive, 'reply'), 3)
  assert.equal(sum(interactive, 'failure'), 1)
  const scheduledCounts = await vector(queries.scheduled)
  assert.equal(sum(scheduledCounts, 'reply'), 1)
  assert.equal(sum(scheduledCounts, 'silent'), 1)
  const duration = await vector(queries.duration)
  assert.equal(duration.length, 6)
  for (const row of duration) {
    const sorted = runs.filter(run => run.trigger === row.trigger && (run.schedule || '') === (row.schedule || ''))
      .map(run => Number(run.duration_ms)).sort((a, b) => a - b)
    const percentile = Number(row.percentile.slice(1)) / 100
    const rank = percentile * (sorted.length - 1)
    const offset = rank % 1
    const expected = sorted[Math.floor(rank)] * (1 - offset) + sorted[Math.ceil(rank)] * offset
    assert.ok(Math.abs(row.value - expected) < 0.01)
  }
  const outcomes = Object.fromEntries((await vector(queries.delivery)).map(row => [row.outcome, row.value]))
  assert.equal(outcomes.Confirmed, 4)
  assert.equal(outcomes.Failed + outcomes.Uncertain, 1)
  const unhealthy = await vector(queries.unhealthy)
  assert.equal(unhealthy.length, 2)
  assert.equal(unhealthy.find(row => row.trace_id === failure.trace_id)?.reason, failure.reason)
  assert.equal(unhealthy.find(row => row.trace_id === unacknowledged.trace_id)?.reason,
    finalDelivery?.delivery === 'failed' ? 'hand_reported_failure' :
      finalDelivery?.delivery === 'uncertain' ? 'uncertain_hand_receipt' : 'missing_acknowledgement')
  const lag = await vector(queries.scheduleLag)
  assert.deepEqual(lag.map(row => row.trace_id).sort(), [silent.trace_id, scheduled.trace_id].sort())
  for (const record of await rows('{service_name="/gall/harness"} |= "harness.schedule.started"')) {
    const measured = lag.find(row => row.trace_id === record.trace_id)
    assert.equal(measured.schedule, record.schedule)
    assert.ok(Math.abs(measured.value - (Number(record.started_ms) - Number(record.due_ms))) < 1.01)
  }
  await rein(pier, 'groups', 'chat', true)
  chatSuspended = false
  await delivery(unacknowledged, 'delivered')
  const timings = await until('confirmed timing breakdown', async () => {
    const result = (await vector(queries.confirmedTime)).filter(row => row.trace_id === heldModel.trace_id)
    if (result.length === 4) return Object.fromEntries(result.map(row => [row.phase, row.value]))
  })
  assert.equal(timings.Queue + timings.Execution, Number(unacknowledged.duration_ms))
  assert.equal(timings.Queue + timings.Execution + timings.Delivery, timings['End to end'])
  assert.ok(timings.Delivery > 0)
  assert.equal((await vector(queries.inFlight)).length, 0)
  assert.ok((await vector(queries.confirmedTime)).some(row =>
    row.trace_id === second.trace_id && row.phase === 'Queue' && row.value > 0))
  console.log('Held Messenger turn', heldModel.trace_id, { modelAge: heldModel.value, deliveryAge: heldDelivery.value, timings })
  console.log(JSON.stringify({ window: { from: start, to: Date.now(), deliveryHeldAt }, interactive, scheduledCounts, duration, outcomes, unhealthy }))
} finally {
  if (handSuspended) await rein(pier, 'harness', 'harness-tlon', true)
  if (chatSuspended) await rein(pier, 'groups', 'chat', true)
  for (const id of schedules) {
    await hand.cancelSchedule(id).catch(error => console.error('Fixture cancel:', error.message))
    await hand.clearSchedule(id).catch(error => console.error('Fixture clear:', error.message))
  }
  for (const [sessionId, config] of priorConfigs) {
    await client.call('harness/session/configure', { sessionId, config: { ...config, key: '' } })
  }
  if (policy) await client.call('harness/tlon/configure', policy)
  if (defaults) await client.call('harness/defaults/configure', { config: { ...defaults, key: '' } })
  await client.close()
  await peer.close()
  model.closeAllConnections()
  model.close()
}
