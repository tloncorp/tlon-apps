// The runner boots a held build on a fake ship, then restores the standard desk
// and restarts the pier between seed and check. All HTTP traffic stays local.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { text as readText } from 'node:stream/consumers'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, base, cookie, readCookie } from './lib/ship-client.mjs'
import { authorShip } from './lib/author.mjs'
import { thread } from './lib/ship-thread.mjs'
import { cutover } from '../acp/openclaw-cutover.mjs'
import { idOf, timeOf } from '../acp/import-openclaw-schedules.mjs'
import { compare, factsOf, listMemories } from '../acp/import-openclaw-memory.mjs'
import { approvalSource } from '../acp/import-openclaw-approvals.mjs'

const { PEER_URL: peerUrl, PEER_COOKIE: peerCookiePath, PEER_PIER: peerPier, PEER_SHIP: owner, TEST_NEST: nest, MIGRATION_FIXTURE: fixture } = process.env
const phase = process.argv[2]
assert.ok(['seed', 'check'].includes(phase) && fixture && nest && peerCookiePath)
assert.equal(base, 'http://127.0.0.1:9190')
assert.equal(peerUrl, 'http://127.0.0.1:9191')
assert.equal(owner, '~lux')
assert.equal(peerPier, '/piers/lux')
const client = new Client()
assert.equal(client.ship, 'zod')
const ship = '~zod', peerCookie = await readCookie(peerCookiePath)
assert.match(peerCookie, /^urbauth-~lux=/)

const settings = { dmAllowlist: ['~nec'] }
const saved = phase === 'check' ? JSON.parse(await readFile(fixture, 'utf8')) : null
const marker = saved?.marker ?? 'migration-' + Date.now()
const prompt = label => marker + '-' + label + '-request'
const reply = label => marker + '-' + label + '-answer'
const calls = []
let modelError, event = 0
const server = createServer(async (req, res) => {
  try {
    if (req.url === '/completions') {
      const { messages } = JSON.parse(await readText(req))
      const input = JSON.stringify(messages.findLast(message => message.role === 'user')?.content ?? '')
      const label = ['seed', 'restart', 'cron', 'live', 'peer-live'].find(label => input.includes(prompt(label)))
      assert.ok(label, 'Every model call must come from a fixture message or task')
      calls.push(label)
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: reply(label) } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }))
      return
    }
    if (req.url === '/spider/harness/json/hosted-cutover/json.json') {
      const result = await hosted('cutover', JSON.parse(await readText(req)))
      res.end(JSON.stringify({ status: 200, body: result }))
      return
    }
    const response = req.url === '/~/scry/settings/desk/moltbot.json'
      ? new Response(JSON.stringify({ desk: { tlon: settings } }))
      : await fetch(base + req.url, { headers: { cookie }, signal: AbortSignal.timeout(15_000) })
    res.writeHead(response.status).end(await response.text())
  } catch (error) {
    modelError = error
    res.writeHead(500).end('Fixture failure')
  }
})
// Exercise native A2A from the same owner that holds the bot's peer grant.
const peerSession = 'peer--' + owner
const askAsPeer = label => thread(peerPier, [
  '=/  m  (strand ,vase)',
  ';<  ~  bind:m  (poke [~zod %harness] harness-a2a-0+!>([%ask (sham ' +
    "'" + prompt(label) + "') %text '" + prompt(label) + "']))",
  '(pure:m !>(~))',
])
const peerSessionExists = async () => (await client.call('session/list')).sessions.some(row => row.sessionId === peerSession)

const channel = marker + '-' + phase
async function post(label) {
  const json = { channel: { nest, action: { post: { add: {
    content: [{ inline: [{ ship }, ' ' + prompt(label)] }], author: owner, sent: Date.now(),
    kind: '/chat', meta: null, blob: null,
  } } } } }
  const response = await fetch(peerUrl + '/~/channel/' + channel, {
    method: 'PUT', headers: { cookie: peerCookie, 'content-type': 'application/json' },
    body: JSON.stringify([{ id: ++event, action: 'poke', ship: 'lux', app: 'channels', mark: 'channel-action-1', json }]),
    signal: AbortSignal.timeout(15_000),
  })
  assert.ok(response.ok, 'The fake owner can post a message')
}
async function posts(url, auth, path) {
  const response = await fetch(url + '/~/scry/' + path + '.json', { headers: { cookie: auth }, signal: AbortSignal.timeout(15_000) })
  if (response.status === 404) return []
  assert.ok(response.ok, path)
  const { posts, writs } = await response.json()
  return Object.values(posts ?? writs ?? {})
}
const channelPath = 'channels/v5/' + nest + '/posts/newest/32/post'
const botPosts = () => posts(base, cookie, channelPath)
const peerPosts = () => posts(peerUrl, peerCookie, channelPath)
const ownerDm = () => posts(peerUrl, peerCookie, 'chat/v4/dm/' + ship + '/writs/newest/32/light')
const replies = (posts, label) => posts.filter(post => authorShip(post.essay?.author) === ship && JSON.stringify(post.essay?.content).includes(reply(label)))
async function until(label, check) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (modelError) throw modelError
    if (await check()) return
    await sleep(250)
  }
  throw new Error('Timed out: ' + label)
}
async function hosted(endpoint, body = {}, status = 200) {
  const response = await fetch(base + '/spider/harness/json/hosted-' + endpoint + '/json.json', {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
  })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.status, status, JSON.stringify(result))
  return result.body
}
const mode = (body, status) => hosted('cutover', body, status)
const hand = () => client.call('harness/tlon')
const task = async job => (await client.call('harness/cron')).find(row => row.id === idOf(job))
const checkHeld = async () => assert.equal((await mode()).held, true)
const checkNoWork = async () => {
  if (modelError) throw modelError
  assert.deepEqual(calls, [], 'The held bot never reaches the model')
  assert.equal(await peerSessionExists(), false, 'A remote peer ask opens no conversation while held')
  assert.equal(replies(await peerPosts(), 'seed').length, 0)
  assert.equal(replies(await peerPosts(), 'restart').length, 0)
  assert.equal(replies(await ownerDm(), 'cron').length, 0)
}

try {
  // Use the same provider port after the fake pier restarts.
  await new Promise((resolve, reject) => server.once('error', reject).listen(saved?.port ?? 0, '127.0.0.1', resolve))
  await client.start()
  await checkHeld()
  if (phase === 'seed') {
    const port = server.address().port
    await client.call('harness/tlon/configure', { ...(await hand()).policy, owner })
    await hosted('provision', { providerKeys: {}, timezone: 'UTC' })
    await client.call('harness/defaults/configure', { config: {
      url: 'http://127.0.0.1:' + port + '/completions',
      model: 'migration-mode-fixture', key: '', headers: [], system: 'Migration mode fixture.', 'max-context': 80000, tools: [],
    } })
    await until('Tlon hand connects while held', async () => (await hand()).headConnected)
    await post('seed')
    await askAsPeer('peer-held')
    await until('the first message arrives on the bot moon', async () => JSON.stringify(await botPosts()).includes(prompt('seed')))

    const job = {
      id: marker + '-cron', name: 'Fixture scheduled task', enabled: true,
      schedule: { kind: 'at', at: new Date(Date.now() + 30_000).toISOString() },
      payload: { kind: 'agentTurn', message: prompt('cron') }, delivery: { mode: 'announce', channel: 'tlon', to: owner },
    }
    const prompts = { 'MEMORY.md': 'The fixture garden gate is green.' }
    const target = {
      ship: client.ship, initialized: client.initialized, call: client.call.bind(client),
      base: 'http://127.0.0.1:' + port, cookie,
    }
    const { blocked } = await approvalSource(target)
    const source = { version: 1, captured: new Date().toISOString(), ship, owner, settings, channels: [nest], blocked, prompts, holds: {}, exported: { jobs: [job] } }
    const preflight = await cutover(target, source, owner, 'preflight')
    assert.equal(preflight.blocked, false, JSON.stringify(preflight))
    const applied = await cutover(target, source, owner, 'apply')
    assert.equal(applied.blocked, false, JSON.stringify(applied))
    assert.equal(applied.memory.present, 1)
    assert.equal(applied.approvals.present, 1)
    assert.equal(applied.schedules[0].state, 'active')
    const schedule = await task(job)
    assert.equal(schedule.remaining, 1)
    await mode({ release: true, owner: '~nec' }, 409)
    await checkHeld()
    await checkNoWork()
    await writeFile(fixture, JSON.stringify({ marker, job, prompts, next: schedule.next, port, source }), { mode: 0o600 })
    console.log('PASS held from first boot while importing permissions, memory and schedules')
  } else {
    assert.ok((await hand()).policy.dmGrants.includes('~nec'))
    const { facts, snapshot } = factsOf(saved.prompts['MEMORY.md'])
    const memory = compare(facts, snapshot, await listMemories(client))
    assert.equal(memory.same.length, facts.length, 'The imported memory survives restart')
    await post('restart')
    await until('the message after restart reaches the bot moon', async () => JSON.stringify(await botPosts()).includes(prompt('restart')))
    await sleep(Math.max(1_500, timeOf(saved.next) + 1_500 - Date.now()))
    await checkHeld()
    await checkNoWork()
    const overdue = await task(saved.job)
    assert.equal(overdue.state, 'active')
    assert.equal(overdue.remaining, 1)
    assert.equal(overdue.next, saved.next, 'The due task has not started while held')

    const target = {
      ship: client.ship, initialized: client.initialized, call: client.call.bind(client),
      base: 'http://127.0.0.1:' + saved.port, cookie,
    }
    const released = await cutover(target, saved.source, owner, 'release')
    assert.equal(released.blocked, false, JSON.stringify(released))
    assert.equal(released.cutoverHeld, false)
    await until('both held messages get a reply after release', async () => {
      const posts = await peerPosts()
      return replies(posts, 'seed').length && replies(posts, 'restart').length
    })
    await until('the overdue task delivers a single reply', async () => replies(await ownerDm(), 'cron').length)
    assert.equal((await task(saved.job)).remaining, 0)
    await post('live')
    await until('new messages get a reply', async () => replies(await peerPosts(), 'live').length)
    assert.equal((await mode()).held, false)
    await askAsPeer('peer-live')
    await until('the same peer can get a model response after release', async () => calls.includes('peer-live') && await peerSessionExists())
    assert.deepEqual([...calls].sort(), ['cron', 'live', 'peer-live', 'restart', 'seed'])
    console.log('PASS held through desk upgrade and restart, then resumed delivery on release')
  }
} finally {
  if (client.running) await client.close()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
}
