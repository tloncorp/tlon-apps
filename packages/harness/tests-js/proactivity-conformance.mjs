// Owner proactivity through native Tlon on two ships: the peer owns the bot
// and writes in their DM, their preferences are saved, the reviewer's wording
// is installed, the review searches the retained conversations and reads the
// DM through native Tlon with its read-only tools, and the one message it
// selects reaches that DM once, as the bot.
// Requires SHIP_COOKIE, SHIP_PIER, PEER_COOKIE and PEER_URL. Leaves marked test
// messages and the reviewer disarmed. The test runner resets the ship.
import assert from 'node:assert/strict'
import { text as readText } from 'node:stream/consumers'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, cookie as harnessCookie, base as harnessUrl } from './lib/ship-client.mjs'
import { turnSpans } from './lib/turn-spans.mjs'
import { instant, rows } from './lib/loki.mjs'
import { queries } from '../fixtures/observability/dashboard.mjs'
import { thread } from './lib/ship-thread.mjs'
import { authorShip, assertBotAuthor } from './lib/author.mjs'

assert.equal(process.env.CONTROLLED_MODEL, '1')
const peerUrl = process.env.PEER_URL, pier = process.env.SHIP_PIER
assert.ok(peerUrl && pier && process.env.PEER_COOKIE, 'Set PEER_URL, PEER_COOKIE and SHIP_PIER')
const row = (await readFile(process.env.PEER_COOKIE, 'utf8')).split('\n').find((line) => /\turbauth-~/.test(line)).split('\t')
const peer = row[5].slice('urbauth-'.length), peerCookie = `${row[5]}=${row[6]}`
const ship = harnessCookie.split('=')[0].slice('urbauth-'.length)
const channel = `proactivity-test-${randomUUID()}`
const marker = `heron-${Date.now()}`, wording = `review-${marker} Reply with the decision JSON.`
const archiveKey = `venue${randomUUID().slice(0, 8)}`
const venueFact = `The venue confirmation number is ${randomUUID().slice(0, 8)}.`
// With %logs pointed at the local collector, exercise a selected, discarded
// or skipped review and query the same panels an operator sees.
const traceOutcome = process.env.PROACTIVE_TRACE_OUTCOME
if (traceOutcome) assert.ok(['selected', 'discarded', 'skipped'].includes(traceOutcome))
let releaseDecision, sourceSession
const client = new Client()
const reviews = []
let event = 0
async function poke(app, mark, json) {
  const response = await fetch(`${peerUrl}/~/channel/${channel}`, {
    method: 'PUT', headers: { cookie: peerCookie, 'content-type': 'application/json' },
    body: JSON.stringify([{ id: ++event, action: 'poke', ship: peer.slice(1), app, mark, json }]),
    signal: AbortSignal.timeout(15_000),
  })
  assert.ok(response.ok, `${app}: HTTP ${response.status}`)
}
async function scry(path, local = false) {
  const response = await fetch(`${local ? harnessUrl : peerUrl}/~/scry/${path}.json`, {
    headers: { cookie: local ? harnessCookie : peerCookie }, signal: AbortSignal.timeout(15_000),
  })
  assert.ok(response.ok, `scry ${path}: HTTP ${response.status}`)
  return response.json()
}
async function until(label, check) {
  const start = Date.now()
  while (Date.now() - start < 90_000) {
    const value = await check()
    if (value) { console.log(`PASS ${label} (${Date.now() - start}ms)`); return value }
    await sleep(500)
  }
  throw new Error(`Timed out: ${label}`)
}
// The head takes the wording only as a same-ship poke.
const install = (body) => thread(pier, [
  '=/  m  (strand ,vase)',
  ';<  our=ship  bind:m  get-our',
  `;<  ~  bind:m  (poke [our %harness] harness-action+!>([%proactive-wording '${body}']))`,
  '(pure:m !>(~))',
])
const da = () => (((BigInt(Date.now()) * (1n << 64n)) / 1000n) + 170141184475152167957503069145530368000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const say = (text) => poke('chat', 'chat-dm-action-2', { ship, diff: { id: `${peer}/${da()}`, delta: { add: {
  essay: { content: [{ inline: [text] }], author: peer, sent: Date.now(), kind: '/chat', meta: null, blob: null }, time: null,
} } } })
const fromBot = (word) => async () => Object.values((await scry(`chat/v4/dm/${ship}/writs/newest/32/light`)).writs)
  .filter((p) => authorShip(p?.essay?.author) === ship && JSON.stringify(p.essay.content).includes(word))

await client.start()
console.log(`Connected: ${peer} owns ${ship}`)
const policy = (await client.call('harness/tlon')).policy
const defaults = await client.call('harness/defaults')
const zone = (await client.call('harness/timezone')).timezone ?? null
// A review's requests are the ones that carry the wording. The first searches
// the retained conversations, the second reads the owner's DM through native
// Tlon, and the third, which holds both results, selects a message citing the
// owner's newest DM message in its packet.
const model = createServer(async (req, res) => {
  const raw = await readText(req)
  let message = { role: 'assistant', content: [...raw.matchAll(/heron-\d+-[a-z]+/g)].at(-1)?.[0] || 'missing-fixture-prompt' }
  if (raw.includes(`review-${marker}`)) {
    const request = JSON.parse(raw)
    const packet = JSON.parse(request.messages.find((item) => item.role === 'user' && item.content.startsWith('{')).content)
    const found = request.messages.filter((item) => item.role === 'tool').map((item) => item.content)
    reviews.push({ packet, found, tools: (request.tools ?? []).map((tool) => tool.function.name) })
    if (!found.length) {
      const { sessions } = await client.call('session/list')
      reviews[0].listedDuringReview = sessions.map((session) => session.sessionId)
    }
    const next = [
      { name: 'lcm_search', arguments: JSON.stringify({ query: archiveKey }) },
      { name: 'tlon', arguments: JSON.stringify({ action: 'history', ship: peer }) },
    ][found.length]
    if (next) {
      message.content = ''
      message.tool_calls = [{ id: `read-${found.length}`, type: 'function', function: next }]
    } else {
      if (traceOutcome) await new Promise(resolve => { releaseDecision = resolve })
      const cited = packet.dm.items.find((item) => item.from === 'owner')
      message.content = JSON.stringify({
        select: { text: `${marker}-unprompted`, cites: [cited.id], timing: 'The fixture always selects.' },
        holds: [], reason: 'A fixture selection.',
      })
    }
  }
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({
    choices: [{ finish_reason: message.tool_calls ? 'tool_calls' : 'stop', message }],
    usage: { prompt_tokens: 30, completion_tokens: 7 },
  }))
})
try {
  // Stage the owner's DM and preferences before arming the fixture reviewer.
  await install('')
  await new Promise((resolve) => model.listen(0, '127.0.0.1', resolve))
  await client.call('harness/defaults/configure', { config: { ...defaults, url: `http://127.0.0.1:${model.address().port}/completions`, model: 'fixture', key: '', tools: [], headers: [] } })
  await client.call('harness/tlon/configure', { enabled: true, owner: peer, response: 'mentions', allowed: [], channels: [], trusted: [] })
  await client.call('harness/tlon/watch')
  // A review runs only from 09:00 to 21:00 in the owner's time, so the owner is
  // put where it is noon now. Etc zones name their offset with the sign turned.
  const ahead = 12 - new Date().getUTCHours()
  await client.call('harness/timezone/set', { timezone: `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}` })
  ;({ sessionId: sourceSession } = await client.call('session/new', { name: `${marker}-archive` }))
  await client.call('session/prompt', { sessionId: sourceSession, prompt: [{ type: 'text', text: `${archiveKey}: ${venueFact}` }] })
  await until('the separate conversation is indexed', async () => {
    const { hits } = await client.call('harness/corpus/search', { query: archiveKey })
    return hits.some((hit) => hit.sessionId === sourceSession && hit.snippet.includes(venueFact))
  })
  await say(`Reply with exactly ${marker}-asked. Do not use tools.`)
  await until('the owner’s DM is answered', async () => (await fromBot(`${marker}-asked`)()).length)
  // A reply still on its way out would change the packet under the review.
  await until('the answer’s delivery is settled', async () => (await scry('harness/hand-outbox/tlon', true)).length === 0)
  assert.equal(reviews.length, 0, 'no review runs without the wording')
  const preferences = `${marker}-weekdays only, never newsletters`
  await assert.rejects(client.call('harness/proactive/configure', { preferences: 7 }), /Expected \{preferences\}/)
  await assert.rejects(client.call('harness/proactive/configure', { preferences: 'x'.repeat(8193) }), /at most 8192 bytes/)
  assert.deepEqual(await client.call('harness/proactive/configure', { preferences }), { enabled: true, preferences })
  assert.deepEqual(await client.call('harness/proactive'), { enabled: true, preferences }, 'the preferences read back')
  await exerciseReview(preferences)
} finally {
  await install('')
  await client.call('harness/timezone/set', { timezone: zone })
  await client.call('harness/tlon/configure', policy)
  await client.call('harness/defaults/configure', { config: { ...defaults, key: '' } })
  if (sourceSession) await client.call('session/delete', { sessionId: sourceSession })
  await client.close()
  model.closeAllConnections()
  await new Promise((resolve) => model.close(resolve))
  await fetch(`${peerUrl}/~/channel/${channel}`, { method: 'PUT', headers: { cookie: peerCookie, 'content-type': 'application/json' }, body: JSON.stringify([{ id: ++event, action: 'delete' }]) })
}

async function exerciseReview(preferences) {
  if (traceOutcome === 'skipped') {
    await client.call('harness/timezone/set', { timezone: null })
    const start = Date.now()
    await install(wording)
    const skip = await until('the skip before inference in Loki', async () =>
      (await rows('{service_name="/gall/harness"} |= "harness.proactive.skipped"', start))[0])
    assert.equal(skip.reason, 'no-timezone')
    assert.equal(reviews.length, 0)
    assert.deepEqual(await instant(queries.proactive, start), [])
    return
  }
  const start = Date.now()
  await install(wording)
  if (traceOutcome) {
    await until('the reviewer is awaiting its final model response', () => releaseDecision)
    try {
      const active = await until('the reviewer is visible in flight', async () =>
        (await instant(queries.inFlight, start)).find(row => row.stage === 'waiting_on_model'))
      if (traceOutcome === 'discarded') {
        const update = `The venue is confirmed now. ${marker}-resolved`
        await say(update)
        await until('the new owner message arrives in the bot’s DM', async () => {
          const { writs } = await scry(`chat/v4/dm/${peer}/writs/newest/8/light`, true)
          return Object.values(writs).some(post => authorShip(post.essay.author) === peer
            && JSON.stringify(post.essay.content).includes(update))
        })
      }
      releaseDecision()
      await checkTelemetry(start, active.trace_id)
    } finally {
      releaseDecision()
    }
  }
  if (traceOutcome !== 'discarded') {
    const sent = await until('the selected message reaches the owner’s DM', async () => (await fromBot(`${marker}-unprompted`)())[0])
    assertBotAuthor(sent.essay.author, ship)
  } else {
    assert.equal((await fromBot(`${marker}-unprompted`)()).length, 0, 'a discarded review sends nothing')
  }
  assert.equal(reviews.length, 3, 'one review: a search, a Tlon read, then the decision')
  for (const name of ['lcm_search', 'workspace', 'tlon']) {
    assert.ok(reviews[0].tools.includes(name), `the review is offered ${name}`)
  }
  for (const name of ['web_search', 'http_fetch', 'tlon_react', 'tlon_workspace_plan', 'cron_add', 'harness_admin', 'call_mcp_tool', 'run_subagent']) {
    assert.ok(!reviews[0].tools.includes(name), `the review is not offered ${name}`)
  }
  const recall = reviews[2].found[0]
  const { hits } = JSON.parse(recall.slice(recall.indexOf('\n') + 1))
  assert.ok(!JSON.stringify(reviews[0].packet).includes(venueFact), 'the archived fact is outside the review packet')
  assert.ok(hits.some((hit) => hit.sessionId === sourceSession && hit.snippet.includes(venueFact)), 'the reviewer retrieved the fact from the separate conversation')
  assert.ok(!hits.some((hit) => hit.sessionId === '~proactive'), 'recall excludes the review’s own tool call')
  assert.ok(reviews[0].listedDuringReview.includes(sourceSession), 'ordinary conversations are still listed')
  assert.ok(!reviews[0].listedDuringReview.includes('~proactive'), 'the running review is hidden from the ordinary list')
  assert.ok(reviews[2].found[1].includes(`${marker}-asked`), 'the Tlon read returned the owner’s DM')
  assert.ok(JSON.stringify(reviews[0].packet.dm).includes(`${marker}-asked`), 'the packet holds the owner’s DM')
  assert.equal(reviews[0].packet.preferences, preferences, 'the packet holds the owner’s preferences')
  if (traceOutcome !== 'discarded') {
    await say('/proactive')
    const report = await until('/proactive shows the decision', async () =>
      (await fromBot('Proactive messages: on')()).find((post) => JSON.stringify(post.essay.content).includes(`${marker}-unprompted`)))
    assert.ok(JSON.stringify(report.essay.content).includes('selected'), 'the decision is listed as selected')
    assert.ok(JSON.stringify(report.essay.content).includes(preferences), '/proactive shows the preferences')
    assert.equal((await fromBot(`${marker}-unprompted`)()).length, 2, 'the message is posted once, and quoted once by /proactive')
    assert.equal(reviews.length, 3, 'no second review within the hour')
  }
}

async function checkTelemetry(start, traceId) {
  const review = await until('the proactive decision in Loki', async () =>
    (await rows(`{service_name="/gall/harness"} |= "harness.proactive.reviewed" | trace_id="${traceId}"`, start))[0])
  assert.match(traceId, /^[a-f0-9]{32}$/)
  assert.equal(review.trigger, 'proactive')
  assert.equal(review.outcome, traceOutcome)
  assert.match(review.wording, /^0v/)
  assert.deepEqual([review.prompt_tokens, review.completion_tokens, review.tool_calls], ['90', '21', '2'])
  assert.ok(Number(review.duration_ms) > 0)
  assert.deepEqual(JSON.parse(review.cited), traceOutcome === 'selected' ? ['dm'] : [])
  const settled = await until('the reviewer settlement sharing its trace', async () =>
    (await rows(`{service_name="/gall/harness"} |= "harness.run.settled" | trace_id="${traceId}"`, start))[0])
  assert.equal(settled.trigger, 'proactive')
  await until('settlement clears the reviewer from in-flight turns', async () =>
    !(await instant(queries.inFlight, start)).some(row => row.trace_id === traceId))
  assert.equal((await instant(queries.proactive, start)).find(row => row.outcome === traceOutcome)?.value, 1)
  const { root, children } = await until('the review trace and its five child spans', () => turnSpans(traceId, 5))
  assert.equal(children.filter(span => span.name === 'harness.model.attempt').length, 3)
  assert.equal(children.filter(span => span.name === 'harness.tool.execution').length, 2)
  const records = [review, settled, root, ...children]
  if (traceOutcome === 'selected') {
    assert.match(review.delivery_trace_id, /^[a-f0-9]{32}$/)
    assert.notEqual(review.delivery_trace_id, traceId)
    const delivered = await until('the Messenger receipt sharing the selection’s delivery trace', async () =>
      (await rows(`{service_name=~"/gall/harness(-tlon)?"} |= "harness.delivery" | trace_id="${review.delivery_trace_id}"`, start))
        .find(row => row.delivery === 'delivered'))
    records.push(delivered)
    assert.equal((await instant(queries.proactiveDelivery, start)).find(row => row.outcome === 'Confirmed')?.value, 1)
  } else {
    assert.equal(review.reason, 'changed')
    assert.equal(review.delivery_trace_id, undefined)
    assert.ok((await instant(queries.proactiveDelivery, start)).every(row => row.value === 0))
  }
  const citedId = reviews[0].packet.dm.items.find(item => item.from === 'owner').id
  for (const secret of [marker, sourceSession, citedId, venueFact, archiveKey, 'A fixture selection.', 'The fixture always selects.']) {
    assert.ok(!JSON.stringify(records).includes(secret), 'telemetry excludes private review and message content')
  }
}
