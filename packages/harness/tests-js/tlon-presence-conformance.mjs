// Two disposable ships, real Messenger/Activity/ACP/Presence, controlled Iris.
// Exercises provider failure and repair without needing a paid credential.
// Restores policy/defaults; test messages and their audit sessions remain.
import assert from 'node:assert/strict'
import { text as readText } from 'node:stream/consumers'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, cookie } from './lib/ship-client.mjs'

const peerUrl = process.env.PEER_URL
assert.ok(peerUrl && process.env.PEER_COOKIE, 'Set PEER_URL and PEER_COOKIE')
const row = (await readFile(process.env.PEER_COOKIE, 'utf8')).split('\n').find((r) => /\turbauth-~/.test(r)).split('\t')
const peerCookie = `${row[5]}=${row[6]}`, peer = row[5].slice('urbauth-'.length)
const ship = cookie.split('=')[0].slice('urbauth-'.length)
const channel = `presence-test-${randomUUID()}`, client = new Client()
let event = 0, defaults, policy, sessionId, url
const requests = [], tools = []
const server = createServer(async (req, res) => {
  if (req.url === '/slow-tool') { tools.push(res); return }
  const body = await readText(req)
  requests.push({ url: req.url, body: JSON.parse(body), header: req.headers['x-fixture'], res })
})
async function scry(path) {
  const res = await fetch(`${peerUrl}/~/scry/${path}.json`, { headers: { cookie: peerCookie }, signal: AbortSignal.timeout(15000) })
  assert.ok(res.ok, `${path}: HTTP ${res.status}`)
  return res.json()
}
async function poke(actions) {
  const res = await fetch(`${peerUrl}/~/channel/${channel}`, { method: 'PUT',
    headers: { cookie: peerCookie, 'content-type': 'application/json' },
    body: JSON.stringify(actions), signal: AbortSignal.timeout(15000) })
  assert.ok(res.ok)
}
async function send(text) {
  const da = (((BigInt(Date.now()) * (1n << 64n)) / 1000n) + 170141184475152167957503069145530368000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  await poke([{ id: ++event, action: 'poke', ship: peer.slice(1), app: 'chat', mark: 'chat-dm-action-2', json: {
    ship, diff: { id: `${peer}/${da}`, delta: { add: { time: null, essay: {
      content: [{ inline: [text] }], author: peer, sent: Date.now(), kind: '/chat', meta: null, blob: null,
    } } } },
  } }])
}
async function until(label, check) {
  const start = Date.now()
  while (Date.now() - start < 30000) {
    const result = await check()
    if (result) { console.log(`PASS ${label} (${Date.now() - start}ms)`); return result }
    await sleep(200)
  }
  throw new Error(`Timed out: ${label}`)
}
const presence = async () => (await scry('presence/v1/init')).init?.[`/dm/${ship}`]?.computing?.[ship]
const usage = async () => {
  const entry = (await scry('presence/v1/init')).init?.[`/dm/${ship}`]?.other?.[ship]
  return entry && JSON.parse(entry.display.blob)
}
const snapshot = () => client.call('harness/session/snapshot', { sessionId })
const answer = (res, content, calls) => res.end(JSON.stringify({ choices: [{ finish_reason: calls ? 'tool_calls' : 'stop', message: {
  role: 'assistant', content, ...(calls ? { tool_calls: calls } : {}),
} }], usage: { prompt_tokens: 10, completion_tokens: 5 } }))
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${server.address().port}`
  await client.start()
  defaults = await client.call('harness/defaults')
  policy = (await client.call('harness/tlon')).policy
  const config = { url: `${url}/first`, model: 'first-model', key: '', headers: [{ name: 'x-fixture', value: 'first' }],
    system: 'Keep these instructions.', 'max-context': 80000, tools: ['web'] }
  await client.call('harness/defaults/configure', { config })
  await client.call('harness/tlon/configure', { enabled: true, owner: peer, response: 'mentions', allowed: [], channels: [], trusted: [] })
  // A DM session from an earlier run keeps its config, including a dead fixture URL.
  for (const existing of (await client.call('harness/tlon')).sessions) {
    await client.call('harness/session/configure', { sessionId: existing, config })
  }
  await send('/help')
  await until('slash help delivered through a real DM', async () => JSON.stringify(await scry(`chat/v4/dm/${ship}/writs/newest/8/light`)).includes('/model default'))
  assert.equal(requests.length, 0, 'Tlon commands do not invoke inference')
  await send('Presence fixture: first request')
  await until('DM reaches inference', () => requests.length === 1)
  ;[sessionId] = (await client.call('harness/tlon')).sessions
  assert.ok(sessionId)
  const firstPresence = await until('peer sees computing', async () => (await presence())?.display.text === 'Thinking...' && await presence())
  assert.equal(JSON.parse(firstPresence.display.blob).protocol, 'tlon.computing-status.v1')
  assert.equal(firstPresence.timing.timeout, '~s30')
  await until('long-running inference renews its presence lease', async () => {
    const current = await presence()
    return current && current.timing.since !== firstPresence.timing.since
  })
  requests[0].res.writeHead(401, { 'content-type': 'application/json' })
  requests[0].res.end('{"error":{"message":"User not found.","code":401}}')
  await until('provider error is visible in the shared session', async () => (await snapshot()).error?.includes('http error 401'))
  await until('failure clears computing', async () => !await presence())
  await until('safe authentication failure delivered to peer', async () => JSON.stringify(await scry(`chat/v4/dm/${ship}/writs/newest/8/light`)).includes('could not authenticate'))
  const prior = await client.call('harness/session/config', { sessionId })
  assert.deepEqual(prior.tools, ['web'], 'owner conversations inherit configured defaults, not the full catalog')
  await client.call('harness/session/configure', { sessionId, config: { ...prior, key: '', tools: ['web'] } })
  // A DM session from an earlier run has its own model; this one must follow the default.
  await send('/model default')
  await until('DM command makes the conversation follow the default', async () => {
    const current = await client.call('harness/session/config', { sessionId })
    return !('model' in current) && current['model-in-use'].model === 'first-model'
  })
  await client.call('harness/defaults/configure', { config: { ...config, url: `${url}/second`, model: 'second-model',
    headers: [{ name: 'x-fixture', value: 'second' }], system: 'Updated default instructions for following sessions.', tools: [] } })
  const changed = await client.call('harness/session/config', { sessionId })
  assert.equal(changed['model-in-use'].model, 'second-model', 'a changed default reaches a conversation that follows it')
  assert.equal('model' in changed, false)
  assert.ok(changed.system.startsWith('Updated default instructions for following sessions.\n\nThis session is a Tlon conversation '),
    'a changed default prompt reaches an unpinned conversation while keeping its place framing')
  assert.deepEqual(changed.tools, ['web'])
  console.log('PASS a changed default reaches a following conversation, updates its prompt with framing, and keeps its grants')
  await send('Presence fixture: new provider, then a slow tool')
  await until('existing DM uses new inference configuration', () => requests.length === 2)
  assert.equal(requests[1].url, '/second'); assert.equal(requests[1].body.model, 'second-model'); assert.equal(requests[1].header, 'second')
  // The text beside a tool call is the row's status, cleaned, while the tool
  // runs and while the next response is pending; it is never posted.
  const said = `PRESENCE_SAID_${Date.now()}`, shown = `Fetching the fixture page ${said}`
  const slow = (id) => [{ id, type: 'function', function: { name: 'http_fetch', arguments: JSON.stringify({ url: `${url}/slow-tool` }) } }]
  const exact = { protocol: 'tlon.computing-status.v1', thinking: true, toolCalls: [{ toolName: 'http_fetch', label: 'Fetching a page' }] }
  answer(requests[1].res, `  Fetching the fixture\n\tpage ${said} `, slow('presence-slow'))
  await until('tool starts', () => tools.length === 1)
  const saidPresence = await until('peer sees the commentary while the tool runs', async () => {
    const current = await presence()
    return current?.display.text === shown && current
  })
  assert.deepEqual(JSON.parse(saidPresence.display.blob), exact)
  assert.ok(!JSON.stringify(saidPresence).includes(url), 'presence does not expose tool arguments')
  tools[0].end('SLOW_TOOL_RESULT')
  await until('the next model response is requested', () => requests.length === 3)
  await until('the commentary stays while the next response is held', async () => {
    const current = await presence()
    return current?.display.text === shown && JSON.parse(current.display.blob).toolCalls.length === 0
  })
  const done = `PRESENCE_DONE_${Date.now()}`
  answer(requests[2].res, done)
  await until('the final answer is delivered', async () => JSON.stringify(await scry(`chat/v4/dm/${ship}/writs/newest/8/light`)).includes(done))
  await until('the end of the turn clears computing', async () => !await presence())
  // Until the next turn's first response, the previous turn's text is out of
  // the row.
  const seen = new Set()
  await send('Presence fixture: the next turn')
  await until('the next turn reaches inference and shows thinking', async () => {
    const current = await presence()
    if (current) seen.add(current.display.text)
    return requests.length === 4 && current?.display.text === 'Thinking...'
  })
  for (let i = 0; i < 10; i++) { const current = await presence(); if (current) seen.add(current.display.text); await sleep(200) }
  assert.deepEqual([...seen], ['Thinking...'], 'the next turn starts without the previous turn\'s text')
  console.log('PASS the previous turn\'s commentary does not open the next turn')
  answer(requests[3].res, '', slow('presence-slow-2'))
  await until('second tool starts', () => tools.length === 2)
  const toolPresence = await until('peer sees named tool activity', async () => {
    const current = await presence()
    return current?.display.text === 'Fetching a page' && current
  })
  assert.deepEqual(JSON.parse(toolPresence.display.blob), exact)
  assert.ok(!JSON.stringify(toolPresence).includes(url), 'presence does not expose tool arguments')
  await send('/stop')
  await until('cancellation clears computing', async () => !await presence())
  await until('slash stop acknowledgement reaches the peer', async () => JSON.stringify(await scry(`chat/v4/dm/${ship}/writs/newest/8/light`)).includes('Stopped.'))
  tools[1].end('LATE_TOOL_RESULT')
  await send('Presence fixture: resume after cancellation')
  await until('cancelled DM accepts another message', () => requests.length === 5)
  const marker = `PRESENCE_OK_${Date.now()}`
  answer(requests[4].res, marker)
  await until('real response delivered to peer', async () => JSON.stringify(await scry(`chat/v4/dm/${ship}/writs/newest/8/light`)).includes(marker))
  await until('success clears computing', async () => !await presence())
  assert.ok(!(await snapshot()).entries.some((e) => e.body?.includes('LATE_TOOL_RESULT')))
  assert.ok(!JSON.stringify(await scry(`chat/v4/dm/${ship}/writs/newest/32/light`)).includes(said), 'the commentary is not posted')
  console.log('PASS only final answers are posted')
  const before = await until('the DM keeps a context estimate while idle', usage)
  assert.equal(before.protocol, 'tlon.context-usage.v1')
  assert.equal(before.budget, 67904)
  assert.ok(before.used > 0)

  await send('/compact')
  const summary = await until('the peer sees compaction in the Thinking row', async () => {
    const current = await presence()
    return current?.display.text === 'Compacting…' && requests[5]
  })
  assert.equal(JSON.parse((await presence()).display.blob).thinking, true)
  const text = 'Summary of the completed exchanges.'
  answer(summary.res, summary.body.messages[0].content.includes('Return one JSON object with summary')
    ? JSON.stringify({ summary: text, memories: [] }) : text)
  await until('compaction clears computing and refreshes the estimate', async () => {
    const after = await usage()
    return after && after.used !== before.used && !await presence()
  })
  assert.ok((await snapshot()).compactions > 0)

  const wide = { ...config, 'max-context': 872000 }
  await client.call('harness/defaults/configure', { config: wide })
  await send('/context default')
  await until('default gauge uses the working input budget', async () => (await usage())?.budget === 240704)
  await send('/context long')
  await until('long mode uses the larger input budget', async () => (await usage())?.budget === 780704)
  await send('/context default')
  await until('the gauge returns to the default budget', async () => (await usage())?.budget === 240704)
  const priorUsage = await usage()
  await send('/new')
  await until('a new conversation refreshes the estimate', async () => (await usage())?.used < priorUsage.used)
} finally {
  if (policy) await client.call('harness/tlon/configure', policy)
  if (defaults) await client.call('harness/defaults/configure', { config: { ...defaults, key: '' } })
  await client.close()
  await poke([{ id: ++event, action: 'delete' }])
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
}
