// ~zod is the bot, the peer (~lux) its owner and the host of TEST_NEST, and the
// guest (~nec) an allowed ship. With the model held, the guest sends 12
// mentions in TEST_NEST so the head's 8-input per-conversation queue fills and
// the overflow is deferred. While that conversation is still held, a DM and a
// mention in a second channel are answered without waiting, and two more
// mentions in the first channel extend its deferred backlog. After release, all
// 14 mentions are answered once each in posted order and catchingUp returns to
// false. Restores defaults and policy; test messages remain.
import assert from 'node:assert/strict'
import { text as readText } from 'node:stream/consumers'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, readCookie, base, cookie } from './lib/ship-client.mjs'
import { authorShip } from './lib/author.mjs'

const nest = process.env.TEST_NEST, peerUrl = process.env.PEER_URL, guestUrl = process.env.GUEST_URL
assert.ok(nest && peerUrl && guestUrl && process.env.PEER_COOKIE && process.env.GUEST_COOKIE,
  'Set TEST_NEST, PEER_URL, PEER_COOKIE, GUEST_URL and GUEST_COOKIE')
const name = (auth) => auth.split('=')[0].slice('urbauth-'.length)
const owner = { url: peerUrl, cookie: await readCookie(process.env.PEER_COOKIE) }
const guest = { url: guestUrl, cookie: await readCookie(process.env.GUEST_COOKIE) }
owner.ship = name(owner.cookie); guest.ship = name(guest.cookie)
const client = new Client(), ship = `~${client.ship}`, marker = `defer-${randomUUID().slice(0, 8)}`
assert.equal(new Set([ship, owner.ship, guest.ship]).size, 3, 'The bot, owner and guest are three ships')
assert.equal(nest.split('/')[1], owner.ship, 'The owner hosts TEST_NEST')

const group = `${owner.ship}/harness-tests`
const nest2Name = 'harness-tests-deferred'
const nest2 = `chat/${owner.ship}/${nest2Name}`
const bot = { url: base, cookie }

const failures = [], requestedSteps = [], held = []
let event = 0, holding = () => false, defaults, policy

const words = (content) => typeof content === 'string' ? content : JSON.stringify(content ?? '')
const reference = /^(Recent public channel activity, oldest first\.|Public thread reference\.|\[Recent activity in other Tlon conversations|\[Tlon workspace context|Contact reference:|\[?Workspace rule,)/
const stepsIn = (text) => [...text.matchAll(new RegExp(`${marker}-(\\w+)`, 'g'))].map((m) => m[1])

const server = createServer(async (req, res) => {
  try {
    const body = JSON.parse(await readText(req))
    const last = body.messages.findLastIndex((m) => m.role === 'assistant')
    const added = body.messages.slice(last + 1).filter((m) => m.role === 'user').map((m) => words(m.content))
    const input = added.filter((text) => text.trim() && !reference.test(text)).join('\n')
    const steps = stepsIn(input)
    for (const step of steps) requestedSteps.push(step)
    if (steps.some((step) => holding(step))) await new Promise((resolve) => held.push(resolve))
    const content = steps.length ? steps.map((step) => `${marker}-${step}-ok`).join(' ') : 'NO_STEP'
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content } }], usage: { prompt_tokens: 20, completion_tokens: 10 } }))
  } catch (error) { failures.push(error); res.writeHead(500); res.end('fixture error') }
})
function release() {
  holding = () => false
  for (const resolve of held.splice(0)) resolve()
}

async function poke(who, app, mark, json) {
  const res = await fetch(`${who.url}/~/channel/${marker}-${who.ship.slice(1)}`, {
    method: 'PUT', headers: { cookie: who.cookie, 'content-type': 'application/json' },
    body: JSON.stringify([{ id: ++event, action: 'poke', ship: who.ship.slice(1), app, mark, json }]),
    signal: AbortSignal.timeout(15000),
  })
  assert.ok(res.ok, `poke as ${who.ship}: ${res.status}`)
}
async function scry(who, path) {
  const res = await fetch(`${who.url}/~/scry/${path}.json`, { headers: { cookie: who.cookie }, signal: AbortSignal.timeout(15000) })
  assert.ok(res.ok, `scry ${path}: ${res.status}`)
  return res.json()
}
const post = (who, target, inline) => poke(who, 'channels', 'channel-action-1', {
  channel: { nest: target, action: { post: { add: {
    content: [{ inline }], author: who.ship, sent: Date.now(), kind: '/chat', meta: null, blob: null,
  } } } },
})
const da = () => (((BigInt(Date.now()) * (1n << 64n)) / 1000n) + 170141184475152167957503069145530368000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const dm = (who, text) => poke(who, 'chat', 'chat-dm-action-2', {
  ship, diff: { id: `${who.ship}/${da()}`, delta: { add: { time: null, essay: {
    content: [{ inline: [text] }], author: who.ship, sent: Date.now(), kind: '/chat', meta: null, blob: null,
  } } } },
})
const onBot = async (target, step) => Object.values((await scry(bot, `channels/v5/${target}/posts/newest/64/post`)).posts)
  .some((p) => JSON.stringify(p?.essay?.content).includes(`${marker}-${step} `))
const answered = async (target, step) => Object.values((await scry(owner, `channels/v5/${target}/posts/newest/64/post`)).posts)
  .some((p) => authorShip(p?.essay?.author) === ship && JSON.stringify(p.essay.content).includes(`${marker}-${step}-ok`))
const dmAnswered = async (step) => Object.values((await scry(owner, `chat/v4/dm/${ship}/writs/newest/32/light`)).writs || {})
  .some((p) => authorShip(p?.essay?.author) === ship && JSON.stringify(p.essay.content).includes(`${marker}-${step}-ok`))

async function until(label, check, timeout = 90000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (failures.length) throw new AggregateError(failures)
    if (await check()) { console.log(`PASS ${label}`); return }
    await sleep(250)
  }
  throw new Error(`Timed out: ${label}`)
}

try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  await client.start()
  defaults = await client.call('harness/defaults')
  policy = (await client.call('harness/tlon')).policy

  // Ensure a second chat channel exists in the shared test group and the bot has joined it.
  const hosted = async () => (await scry(owner, 'groups/v2/groups'))[group]
  if (!(await hosted())?.channels?.[nest2]) {
    await poke(owner, 'channels', 'channel-action-2', {
      create: {
        kind: 'chat', name: nest2Name, group, title: 'Harness deferred tests',
        description: '', meta: null, readers: [], writers: [],
      },
    })
    await until('second channel created', async () => (await hosted())?.channels?.[nest2])
  }
  const botJoined2 = async () => Object.hasOwn(await scry(bot, 'channels/v4/channels'), nest2)
  if (!await botJoined2()) {
    await poke(bot, 'channels', 'channel-action-2', { channel: { nest: nest2, action: { join: group } } })
    await until('bot joined second channel', botJoined2)
  }

  await client.call('harness/defaults/configure', {
    config: { ...defaults, url: `http://127.0.0.1:${server.address().port}/completions`, model: 'fixture', key: '', headers: [], tools: [] },
  })
  await client.call('harness/tlon/configure', {
    enabled: true, owner: owner.ship, response: 'mentions', allowed: [guest.ship], channels: [], trusted: [],
  })

  // Hold the model for Channel 1's burst of 12 guest mentions so the head's
  // 8-input queue fills and overflows into deferred.
  const firstTwelve = Array.from({ length: 12 }, (_, i) => `b${i + 1}`)
  const allFourteen = [...firstTwelve, 'b13', 'b14']
  holding = (step) => allFourteen.includes(step)

  for (const step of firstTwelve) {
    await post(guest, nest, [{ ship }, ` ${marker}-${step} burst mention`])
    await sleep(50)
  }
  await until('first mention reached the model', () => requestedSteps.includes('b1'))
  await until('twelfth mention reached the bot', () => onBot(nest, 'b12'))
  await until('catchingUp is true while channel 1 is deferred', async () => (await client.call('harness/tlon')).catchingUp)

  // While Channel 1 is still held and deferred, send a DM, a mention in Channel 2,
  // and two more mentions in Channel 1.
  await dm(owner, `${marker}-dm1 owner dm while channel 1 is held`)
  await post(owner, nest2, [{ ship }, ` ${marker}-ch2 second channel while channel 1 is held`])
  await post(guest, nest, [{ ship }, ` ${marker}-b13 burst mention`])
  await sleep(50)
  await post(guest, nest, [{ ship }, ` ${marker}-b14 burst mention`])

  await until('owner DM is answered while channel 1 is still held', () => dmAnswered('dm1'))
  await until('second channel mention is answered while channel 1 is still held', () => answered(nest2, 'ch2'))
  assert.ok(held.length > 0, 'channel 1 still had a held turn when DM and channel 2 were answered')
  await until('fourteenth mention reached the bot before release', () => onBot(nest, 'b14'))

  // Release the model and verify all 14 mentions are answered once each in posted
  // order, and catchingUp returns to false.
  release()
  for (const step of allFourteen) {
    await until(`${step} answered in channel 1`, () => answered(nest, step), 120000)
  }
  await until('catchingUp returns to false and queue drains', async () => {
    const status = await client.call('harness/tlon')
    return !status.catchingUp && status.pending === 0
  })

  const burstOrder = requestedSteps.filter((step) => allFourteen.includes(step))
  assert.deepEqual(burstOrder, allFourteen, `expected all 14 mentions once in posted order, got ${JSON.stringify(burstOrder)}`)
  console.log('PASS all 14 mentions reached the model once each in posted order')
} finally {
  release()
  if (policy) await client.call('harness/tlon/configure', policy).catch(() => {})
  if (defaults) await client.call('harness/defaults/configure', { config: defaults }).catch(() => {})
  await client.close().catch(() => {})
  server.close()
}
