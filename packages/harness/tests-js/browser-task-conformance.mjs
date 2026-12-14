// Two browser workers in one owner DM, with interleaved handoffs and a thread handback.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { text as readText } from 'node:stream/consumers'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, base, readCookie } from './lib/ship-client.mjs'
import { rein } from './lib/ship-thread.mjs'
import { authorShip } from './lib/author.mjs'

const bot = new Client(), owner = new Client({ url: process.env.PEER_URL, auth: await readCookie(process.env.PEER_COOKIE) })
for (const url of [base, owner.base]) assert.equal(new URL(url).hostname, '127.0.0.1')
const botShip = `~${bot.ship}`, ownerShip = `~${owner.ship}`, marker = randomUUID()
const tasks = ['hotel', 'rail', 'stopped', 'revoked'].map(name => ({ name, prompt: `${marker} check ${name}`, session: randomUUID(),
  form: `${randomUUID()}.${'F'.repeat(43)}`, viewer: `${randomUUID()}.${'V'.repeat(43)}`, approved: false }))
const [hotel, rail, stopped, revoked] = tasks, created = [], released = []
const approval = randomUUID(), purchase = { request_key: randomUUID(), session_id: rail.session, merchant_name: 'Fixture Rail',
  amount: 1200, currency: 'usd', page_url: 'https://rail.example.test/ticket', order: { items: [{ name: 'Ticket', quantity: 1, amount: 1200 }], subtotal: 1200 } }
let origin, failure, previous, suspended = false, purchases = 0
const tool = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } })
const invoke = (id, name, args) => tool(id, 'call_mcp_tool', { server: 'kernel-browser', name, arguments: JSON.stringify(args) })
const message = (content, calls) => calls ? { role: 'assistant', content: '', tool_calls: calls } : { role: 'assistant', content }

function model(body) {
  const user = body.messages.findLastIndex(row => row.role === 'user'), prompt = body.messages[user].content
  const receipts = new Map(body.messages.slice(user + 1).filter(row => row.role === 'tool').map(row => [row.tool_call_id, row.content]))
  const names = body.tools.map(row => row.function.name)
  if (prompt.includes(`${marker} other question`)) return message(`${marker} unrelated answer`)
  if (prompt.includes(`${marker} unauthorized`)) {
    assert.ok(!names.includes('browser_task'))
    if (!receipts.size) return message('', [tool('denied', 'browser_task', { prompt: hotel.prompt }), tool('clock', 'current_time', {})])
    assert.match(receipts.get('denied'), /not granted|owner DM/i)
    return message(`${marker} denied`)
  }
  const start = tasks.find(task => prompt.includes(`${marker} start ${task.name}`))
  if (start) {
    assert.ok(names.includes('browser_task'))
    if (!receipts.size) return message('', [tool('start', 'browser_task', { prompt: start.prompt })])
    const receipt = JSON.parse(receipts.get('start'))
    assert.equal(receipt.status, 'started')
    assert.ok(receipt.task)
    start.worker = receipt.task
    return message(`${marker} started ${start.name}`)
  }
  if (prompt.includes(`${marker} stop one task`)) {
    if (!receipts.size) return message('', [tool('stop', 'browser_task', { task: stopped.worker, prompt: '/stop' })])
    assert.equal(JSON.parse(receipts.get('stop')).status, 'queued')
    return message(`${marker} stop sent`)
  }
  if (prompt.includes(`${marker} check on hotel`)) {
    if (!receipts.size) return message('', [tool('follow', 'browser_task', { task: hotel.worker, prompt: `${marker} hotel progress` })])
    assert.doesNotMatch(receipts.get('follow'), /^(error|rejected)/i)
    return message(`${marker} asked hotel`)
  }
  for (const name of ['browser_task', 'run_subagent', 'harness_admin', 'tlon']) {
    assert.ok(!names.includes(name), `a browser worker is not offered ${name}`)
  }
  if (prompt.includes(`${marker} hotel progress`)) {
    assert.ok(body.messages.some(row => row.role === 'tool' && row.content.includes(hotel.session)))
    return message(`${marker} hotel is waiting`)
  }
  if (prompt.includes(`${marker} handed back`)) {
    assert.ok(body.messages.some(row => row.role === 'tool' && row.content.includes(hotel.session)), 'handback continues the original worker history')
    if (!receipts.size) return message('', [invoke('page', 'kernel_playwright_execute', { session_id: hotel.session, code: 'return await page.title()' })])
    assert.ok(receipts.get('page').includes('owner-updated hotel page'))
    if (!receipts.has('release')) return message('', [invoke('release', 'browser_session_release', { session_id: hotel.session })])
    return message(`${marker} finished hotel`)
  }
  const task = tasks.find(t => prompt.includes(t.prompt))
  assert.ok(task, `unexpected model input ${prompt}`)
  if (!receipts.has('create')) return message('', [invoke('create', 'browser_session_create', {})])
  assert.ok(receipts.get('create').includes(task.session), 'task keeps its own opaque handle')
  if (task === rail) {
    if (!receipts.has('approval')) return message('', [tool('approval', 'browser_request_payment', { arguments: JSON.stringify(purchase) })])
    assert.match(receipts.get('approval'), /approved/)
    assert.ok(rail.approved)
    if (!receipts.has('confirm')) return message('', [invoke('confirm', 'kernel_playwright_execute', {
      session_id: rail.session, code: "await page.getByRole('button', { name: 'Place order' }).click(); return await page.title()",
    })])
    assert.ok(receipts.get('confirm').includes('ticket confirmed'))
    if (!receipts.has('release')) return message('', [invoke('release', 'browser_session_release', { session_id: rail.session })])
    return message(`${marker} finished rail`)
  }
  if (!receipts.has('form')) return message('', [tool('form', 'browser_secure_entry', { session_id: task.session, markers: ['otp'] })])
  assert.equal(task.approved, true, 'only this form may resume its worker')
  assert.match(receipts.get('form'), /^Secure entry filled/)
  assert.equal(task, hotel, 'a revoked worker must never resume')
  if (!receipts.has('share')) return message('', [tool('share', 'browser_share', { session_id: task.session })])
  assert.match(receipts.get('share'), /^Open browser card sent/)
  return message(`${marker} waiting hotel`)
}

function kernel(body) {
  assert.equal(body.method, 'tools/call')
  const { name, arguments: args } = body.params
  if (name === 'browser_session_create') {
    const task = tasks[created.length]
    created.push(task.session)
    return { content: [], structuredContent: { session_id: task.session, task_tab: true, viewer_url: `${origin}/s/${task.viewer}` } }
  }
  if (name === 'payment_request' || name === 'payment_status') {
    if (name === 'payment_request') assert.deepEqual(args, purchase)
    else assert.deepEqual(args, { request_id: approval })
    return { content: [], structuredContent: { kind: 'payment', session_id: rail.session, request_id: approval, expires_at: Date.now() + 600_000,
      status: rail.approved ? 'ready' : 'review', owner_action_required: !rail.approved, payment_source: 'site_saved' } }
  }
  const task = tasks.find(t => t.session === args.session_id)
  assert.ok(task, 'Kernel received a live handle')
  if (name === 'browser_session_live_view') {
    if (args.action) assert.deepEqual(args.fields, [{ name: 'tlon-mark:otp' }])
    const viewer_url = `${origin}/s/${args.action ? task.form : task.viewer}`
    return { content: [], structuredContent: { session_id: task.session, viewer_url, ...(args.action && { card: { purpose: 'login', site: 'example.test' } }) } }
  }
  if (name === 'kernel_playwright_execute') {
    if (task === rail) {
      assert.ok(rail.approved)
      assert.equal(++purchases, 1, 'only submit once after the owner approves')
      return { content: [{ type: 'text', text: 'ticket confirmed' }] }
    }
    assert.equal(task, hotel)
    assert.ok(task.handedBack)
    return { content: [{ type: 'text', text: 'owner-updated hotel page' }] }
  }
  assert.equal(name, 'browser_session_release')
  released.push(task.name)
  return { content: [], structuredContent: { released: true } }
}

const server = createServer(async (req, res) => {
  try {
    res.setHeader('content-type', 'application/json')
    const cancelled = [stopped, revoked].find(task => req.url === `/credentials/${task.form}`)
    if (cancelled) {
      assert.equal(req.method, 'DELETE')
      assert.ok(!cancelled.cancelled, 'revoke a pending form once')
      cancelled.cancelled = true
      return res.end(JSON.stringify({ ok: true }))
    }
    const pending = tasks.find(task => req.url === `/credential-result/${task.form}`)
    if (pending === revoked) {
      assert.ok(!pending.reply, 'only one status request is outstanding')
      pending.reply = res
      return
    }
    if (pending) return res.end(JSON.stringify({ status: pending.approved ? 'filled' : 'pending', submitted: false }))
    const raw = await readText(req)
    const body = JSON.parse(raw)
    if (req.url === '/mcp') return res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: kernel(body) }))
    assert.equal(req.url, '/model')
    for (const task of tasks) assert.ok(!raw.includes(task.viewer), 'the worker never receives the private viewer URL')
    const answer = model(body)
    res.end(JSON.stringify({ choices: [{ finish_reason: answer.tool_calls ? 'tool_calls' : 'stop', message: answer }] }))
  } catch (error) {
    failure ??= error
    res.writeHead(500)
    res.end('fixture failed')
  }
})

async function send(text, parent) {
  const sent = Date.now(), content = [{ inline: [`${marker} ${text}`] }]
  const da = (((BigInt(sent) << 64n) / 1000n) + 170141184475152167957503069145530368000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const id = `${ownerShip}/${da}`, reply = { content, author: ownerShip, sent, blob: null }
  const delta = parent ? { reply: { id, meta: null, delta: { add: { 'reply-essay': reply, time: null } } } }
    : { add: { essay: { ...reply, kind: '/chat', meta: null }, time: null } }
  await owner.pokeAgent('chat', 'chat-dm-action-2', { ship: botShip, diff: { id: parent || id, delta } })
}

async function until(label, find) {
  const deadline = Date.now() + 45_000
  while (Date.now() < deadline) {
    if (failure) throw failure
    const res = await fetch(`${owner.base}/~/scry/chat/v4/dm/${botShip}/writs/newest/32/heavy.json`, { headers: { cookie: owner.cookie }, signal: AbortSignal.timeout(15_000) })
    assert.ok(res.ok)
    const { writs } = await res.json()
    const value = await find(Object.values(writs))
    if (value) return value
    await sleep(150)
  }
  throw new Error(`timed out waiting for ${label}`)
}
const replies = post => Object.values(post.seal.replies ?? {}).map(row => row['reply-essay']).filter(essay => authorShip(essay.author) === botShip)
const hasText = (essay, suffix) => authorShip(essay.author) === botShip && JSON.stringify(essay.content).includes(`${marker} ${suffix}`)
const hasCard = (essay, type, token) => JSON.parse(essay.blob ?? '[]').some(card => card.type === type && card.viewerUrl.includes(token))
async function handStatus() {
  const res = await fetch(`${base}/~/scry/harness-tlon/status.json`, { headers: { cookie: bot.cookie }, signal: AbortSignal.timeout(10_000) })
  return res.ok ? res.json() : null
}
const rootSays = suffix => until(suffix, posts => posts.some(post => hasText(post.essay, suffix)))
const threadSays = (task, suffix) => until(suffix, posts => posts.some(post => post.seal.id === task.parent && replies(post).some(essay => hasText(essay, suffix))))

try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${server.address().port}`
  await bot.start()
  previous = { servers: await bot.call('harness/mcp/servers'), defaults: await bot.call('harness/defaults'), policy: (await bot.call('harness/tlon')).policy }
  const policy = { enabled: true, owner: ownerShip, trusted: [], response: 'mentions', allowed: [], channels: [] }
  await bot.call('harness/mcp/configure', { servers: [...previous.servers.filter(s => s.id !== 'kernel-browser'), { id: 'kernel-browser', name: 'Kernel Browser', url: `${origin}/mcp`, headers: [], enabled: true }] })
  await bot.call('harness/defaults/configure', { config: { ...previous.defaults, key: '', url: `${origin}/model`, model: 'browser-worker-fixture', headers: [], tools: [] } })
  await bot.call('harness/tlon/configure', policy)
  for (const task of [hotel, rail]) {
    await send(`start ${task.name}`)
    await rootSays(`started ${task.name}`)
    task.parent = await until(`${task.name} handoff card`, posts => posts.find(post => replies(post).some(essay => task === hotel
      ? hasCard(essay, 'browser-secure-entry', task.form)
      : JSON.parse(essay.blob ?? '[]').some(card => card.type === 'browser-wallet' && card.requestId === approval)))?.seal.id)
  }
  assert.notEqual(hotel.parent, rail.parent)
  await send('other question')
  await rootSays('unrelated answer')
  await send('start stopped')
  await rootSays('started stopped')
  await until('third worker waiting', posts => posts.some(post => replies(post).some(essay => hasCard(essay, 'browser-secure-entry', stopped.form))))
  await send('stop one task')
  await rootSays('stop sent')
  await until('only the targeted worker form revoked', () => stopped.cancelled)
  suspended = true
  await rein(process.env.SHIP_PIER, 'harness', 'harness-tlon', false)
  await until('hand suspended with pending form and payment', async () => !await handStatus())
  await rein(process.env.SHIP_PIER, 'harness', 'harness-tlon', true)
  await until('hand reconnected', async () => (await handStatus())?.headConnected)
  suspended = false
  rail.approved = true
  await threadSays(rail, 'finished rail')
  assert.deepEqual(released, ['rail'])
  hotel.approved = true
  await threadSays(hotel, 'waiting hotel')
  await until('hotel takeover card', posts => posts.some(post => post.seal.id === hotel.parent && replies(post).some(essay => hasCard(essay, 'browser-session', hotel.viewer))))
  await send('check on hotel')
  await rootSays('asked hotel')
  await threadSays(hotel, 'hotel is waiting')
  hotel.handedBack = true
  await send('handed back', hotel.parent)
  await threadSays(hotel, 'finished hotel')
  assert.deepEqual(released, ['rail', 'hotel'])
  await send('start revoked')
  await rootSays('started revoked')
  await until('last worker has a pending form', posts => posts.some(post => replies(post).some(essay => hasCard(essay, 'browser-secure-entry', revoked.form))))
  await until('pending status request before revocation', () => revoked.reply)
  await bot.call('harness/tlon/configure', { ...policy, owner: botShip, trusted: [{ ship: ownerShip, tools: [{ mcp: 'kernel-browser' }] }] })
  await until('ownership change revokes the worker form', () => revoked.cancelled)
  revoked.reply.end(JSON.stringify({ status: 'filled', submitted: false }))
  await send('unauthorized')
  await rootSays('denied')
  assert.equal(created.length, 4)
  assert.equal(purchases, 1)
  if (failure) throw failure
  console.log('PASS concurrent browser tasks, responsive owner DM, payment and form across hand reload, task-local handback and revocation')
} finally {
  try {
    if (suspended) await rein(process.env.SHIP_PIER, 'harness', 'harness-tlon', true)
    if (previous) {
      await bot.call('harness/tlon/configure', previous.policy)
      await bot.call('harness/defaults/configure', { config: { ...previous.defaults, key: '' } })
      await bot.call('harness/mcp/configure', { servers: previous.servers })
    }
  } finally {
    await bot.close()
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
  }
}
