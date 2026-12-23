// Two-ship test of the models mirror and relay against a real Steward with
// the models module: the owner (the peer) trusts the bot through Steward,
// reads the bot's models and changes the model of its DM with the bot as the
// app does, through Steward's JSON interface, and reads what the bot can be
// switched to. Both ships run this checkout's %groups. Controlled inference:
// the only model request goes to the local fixture provider, and the
// OpenRouter key it sets, which a change to OpenRouter requires, is a
// placeholder no request is made with. No provider's model list is read: the
// listing read here is one the bot refuses. Restores policy, defaults and
// that credential.
import assert from 'node:assert/strict'
import { text as readText } from 'node:stream/consumers'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, cookie, base, readCookie } from './lib/ship-client.mjs'

const peerUrl = process.env.PEER_URL
assert.ok(peerUrl && process.env.PEER_COOKIE, 'Set PEER_URL and PEER_COOKIE')
const peerCookie = await readCookie(process.env.PEER_COOKIE)
const name = (auth) => auth.split('=')[0].slice('urbauth-'.length)
const ship = name(cookie), peer = name(peerCookie)
const bot = { url: base, auth: cookie, ship }, owner = { url: peerUrl, auth: peerCookie, ship: peer }
const marker = `models-${randomUUID()}`, client = new Client(), address = `dm/${peer}`
// A default model named for this run, so a mirrored entry left by an earlier
// run on the same ships is not taken for this one.
const fixture = `fixture-${marker.slice(7, 15)}`
let event = 0, stamp = 0, defaults, policy, keyed = false
const requests = []
const server = createServer(async (req, res) => {
  requests.push(JSON.parse(await readText(req)))
  res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: `${marker}-reply-${requests.length}` } }] }))
})

async function until(label, check, ms = 60_000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const value = await check()
    if (value) { console.log(`PASS ${label}`); return value }
    await sleep(250)
  }
  throw new Error(`Timed out: ${label}`)
}
async function request(who, path, init = {}) {
  const response = await fetch(`${who.url}${path}`, { ...init, headers: { cookie: who.auth, 'content-type': 'application/json' }, signal: AbortSignal.timeout(60_000) })
  assert.ok(response.ok, `${path}: HTTP ${response.status} ${await response.clone().text()}`)
  return response
}
const scry = async (who, path) => (await request(who, `/~/scry/${path}.json`)).json()
const channel = (who) => `/~/channel/${marker}-${who.ship.slice(1)}`
const put = (who, actions) => request(who, channel(who), { method: 'PUT', body: JSON.stringify(actions) })
const poke = (who, app, mark, json) => put(who, [{ id: ++event, action: 'poke', ship: who.ship.slice(1), app, mark, json }])
const entry = async () => (await scry(owner, 'steward/v1/models'))[ship]
const sessions = async () => (await client.call('harness/tlon')).sessions
const da = (ms) => (((BigInt(ms) * (1n << 64n)) / 1000n) + 170141184475152167957503069145530368000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
// The owner's DM post to the bot.
async function say(text) {
  stamp = Math.max(Date.now(), stamp + 1)
  const essay = { content: [{ inline: [text] }], author: peer, sent: stamp, blob: null, kind: '/chat', meta: null }
  await poke(owner, 'chat', 'chat-dm-action-2', { ship, diff: { id: `${peer}/${da(stamp)}`, delta: { add: { essay, time: null } } } })
}

// A request id as Steward writes one, (scot %uv id).
const mint = () => `0v${(1 + Math.floor(Math.random() * 31)).toString(32)}${randomUUID().replace(/[^0-9a-v]/g, '').slice(0, 4)}`
// The messages for one Eyre channel subscription, read from the channel's
// event stream as the app reads them.
async function watch(who, app, path) {
  const id = ++event, facts = [], stop = new AbortController()
  await put(who, [{ id, action: 'subscribe', ship: who.ship.slice(1), app, path }])
  const response = await fetch(`${who.url}${channel(who)}`, { headers: { cookie: who.auth, accept: 'text/event-stream' }, signal: stop.signal })
  assert.ok(response.ok, `${path}: HTTP ${response.status}`)
  const reading = (async () => {
    const decoder = new TextDecoder()
    let buffer = ''
    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream: true })
      let end
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const data = buffer.slice(0, end).split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('')
        buffer = buffer.slice(end + 2)
        if (!data) continue
        const message = JSON.parse(data)
        if (message.id === id) facts.push(message)
      }
    }
  })().catch(() => {})
  return { facts, close: async () => { stop.abort(); await reading } }
}
// A change to one conversation's model, as the app sends it from .who's
// ship for .target: the answer path is watched first, then the edit is
// poked. Gives Steward's answer.
async function relay(who, target, action) {
  const requestId = mint()
  const answers = await watch(who, 'steward', `/v1/models/request/${target}/${requestId}`)
  try {
    const acked = await until('the answer path is watched', () => answers.facts.find((f) => f.response === 'subscribe'))
    assert.ok(!acked.err, `watch refused: ${JSON.stringify(acked)}`)
    await poke(who, 'steward', 'steward-models-action-1', { edit: { requestId, bot: target, action } })
    const answer = await until(`${JSON.stringify(action)} answered`, () => answers.facts.find((f) => f.response === 'diff'), 90_000)
    console.log(`answer ${JSON.stringify(answer.json)}`)
    assert.equal(answer.json.requestId, requestId)
    return answer.json.body
  } finally { await answers.close() }
}
const set = (provider, model) => ({ set: { address, choice: { provider, model } } })
// A text path segment as Hoon's (scot %t) writes it.
const knot = (text) => '~~' + [...text].map((c) => /[a-z0-9-]/.test(c) ? c : c === ' ' ? '.' : c === '.' ? '~.' : c === '~' ? '~~' : `~${c.codePointAt(0).toString(16)}.`).join('')
// A one-shot read of .target's catalog from .who's Steward, as the app makes
// it: the first message on the local path answers it. Gives the answer, or
// how the read was refused.
async function read(who, target, tail) {
  const id = mint()
  const answers = await watch(who, 'steward', `/v1/models/catalog/${target}/${id}/${tail}`)
  try {
    const first = await until(`${tail} answered`, () => answers.facts.find((f) => f.response === 'diff' || f.response === 'quit' || (f.response === 'subscribe' && f.err)), 90_000)
    console.log(`read ${tail}: ${JSON.stringify(first)}`)
    return first.response === 'diff' ? first.json : { refused: first.response }
  } finally { await answers.close() }
}

try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); await client.start()
  defaults = await client.call('harness/defaults'); policy = (await client.call('harness/tlon')).policy
  await client.call('harness/defaults/configure', { config: { url: `http://127.0.0.1:${server.address().port}/completions`, model: fixture, key: '', headers: [], system: 'Fixture', 'max-context': 80000, tools: [] } })
  await client.call('harness/tlon/configure', { enabled: true, owner: peer, response: 'mentions', allowed: [], channels: [], trusted: [] })
  // The owner's mirror watch is refused until the bot's Steward has taken
  // its owner, and a refusal waits a minute to retry, so trust is asked
  // again until the entry arrives.
  const mirrored = await until('(1) the owner\'s ship mirrors the bot\'s entry', async () => {
    const found = await entry()
    if (found?.default?.model === fixture) return found
    if (!found) await poke(owner, 'steward', 'steward-action-1', { 'trust-bot': { ship } })
    await sleep(3000)
  }, 120_000)
  assert.deepEqual(mirrored.default, { provider: 'custom', model: fixture }, 'the default is the bot\'s, named by provider')

  const before = await sessions()
  await say(`${marker} hello`)
  await until('the owner\'s DM is answered by the fixture provider', () => requests.some((r) => JSON.stringify(r).includes(`${marker} hello`)))
  const sid = await until('the DM session', async () => (await sessions()).find((s) => !before.includes(s)))

  // (2) A relayed set pins the DM, and its next request uses the new model.
  await client.call('harness/credential/set', { provider: 'openrouter', key: 'conformance-key' }); keyed = true
  const chosen = `conformance/${marker.slice(7, 15)}`
  assert.deepEqual(await relay(owner, ship, set('openrouter', chosen)), { type: 'ok', message: '' }, '(2) a set is answered ok')
  await until('(2) the entry pins the owner\'s DM', async () => (await entry())?.pinned?.[address]?.model === chosen)
  assert.deepEqual((await entry()).pinned[address], { provider: 'openrouter', model: chosen })
  // The conversation's next request would go to OpenRouter, so none is made:
  // its settings say where it would go.
  const config = await client.call('harness/session/config', { sessionId: sid })
  assert.equal(config.model, chosen); assert.match(config.url, /^https:\/\/openrouter\.ai\//)
  console.log('PASS (2) a relayed set changes the conversation\'s model and the entry')

  // (3) A relayed clear unpins it.
  assert.deepEqual(await relay(owner, ship, { clear: { address } }), { type: 'ok', message: '' }, '(3) a clear is answered ok')
  await until('(3) the entry stays and its pin is gone', async () => {
    const found = await entry()
    return found?.default?.model === fixture && !Object.hasOwn(found.pinned, address)
  })

  // (4) A provider the bot has no key for is refused, with /model's reason.
  const unchanged = await entry(), kept = await client.call('harness/session/config', { sessionId: sid })
  const refused = await relay(owner, ship, set('xai', 'grok-conformance'))
  assert.equal(refused.type, 'error'); assert.equal(refused.errorType, 'refused')
  assert.match(refused.message, /^Connect this provider before selecting its model: xai\b/, 'the refusal names the missing key')
  await sleep(3000)
  assert.deepEqual(await entry(), unchanged, '(4) nothing changes')
  assert.deepEqual(await client.call('harness/session/config', { sessionId: sid }), kept, '(4) the DM keeps its settings')
  console.log('PASS (4) a provider the bot has no key for is refused')

  // (6) The owner reads what its DM can be switched to: OpenRouter, through
  // the placeholder key, and the fixture provider, a custom endpoint, not.
  assert.deepEqual(await read(owner, ship, `providers/${knot(address)}`), { providers: { providers: ['openrouter'], zdr: false } }, '(6) the providers')
  console.log('PASS (6) the owner reads the providers its DM can be switched to')

  // (7) A listing the bot refuses comes back with /models's reason.
  assert.deepEqual(await read(owner, ship, `models/${knot('xai')}/${knot(address)}`), { error: { type: 'refused', message: 'xai is not connected. Send /models to see the connected providers.' } }, '(7) the refused listing')
  console.log('PASS (7) a listing the bot cannot make is refused with its reason')

  // (8) The bot's own ship is not its owner: the bot's Steward refuses the
  // watch, and the asking Steward answers that refusal as unavailable.
  assert.deepEqual(await read(bot, ship, `providers/${knot(address)}`), { error: { type: 'unavailable', message: '' } }, '(8) a read from a ship that is not the owner')
  console.log('PASS (8) a ship that is not the owner is refused')

  // (5) The bot's own ship is not its owner: its change gets no ok.
  const stranger = await relay(bot, ship, { clear: { address } })
  console.log(`(5) a change from a ship that is not the owner is answered ${JSON.stringify(stranger)}`)
  assert.deepEqual({ type: stranger.type, errorType: stranger.errorType }, { type: 'error', errorType: 'unsupported' })
  console.log('PASS (5) a ship that is not the owner gets no ok')
} finally {
  if (keyed) await client.call('harness/credential/set', { provider: 'openrouter', key: '' })
  if (policy) await client.call('harness/tlon/configure', policy)
  if (defaults) await client.call('harness/defaults/configure', { config: { ...defaults, key: '' } })
  await client.close()
  server.closeAllConnections(); await new Promise((resolve) => server.close(resolve))
}
