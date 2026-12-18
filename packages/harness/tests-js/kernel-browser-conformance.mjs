// Two local fake ships, a scripted model, and a loopback Kernel MCP fixture.
import assert from 'node:assert/strict'
import { lookup } from 'node:dns/promises'
import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { text as readText } from 'node:stream/consumers'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, base, readCookie } from './lib/ship-client.mjs'
import { HandClient } from '../acp/hand-client.mjs'
import { authorShip } from './lib/author.mjs'

const peerUrl = process.env.PEER_URL
for (const url of [base, peerUrl]) {
  assert.equal(new URL(url).hostname, '127.0.0.1', 'Use the disposable loopback test ships')
}
const bot = new Client()
const peer = new Client({ url: peerUrl, auth: await readCookie(process.env.PEER_COOKIE) })
assert.notEqual(bot.ship, peer.ship)
const marker = `kernel-browser-${randomUUID()}`
const browser = 'kernel-browser', other = 'browser-test-unrelated'
const create = 'browser_session_create', execute = 'kernel_playwright_execute', release = 'browser_session_release'
const screenshot = 'kernel_computer_screenshot'
const prepare = 'browser_session_live_view', secureEntry = 'browser_secure_entry'
const approveLogin = 'browser_approve_login', requestPayment = 'browser_request_payment'
const connectWallet = 'browser_connect_wallet', walletConnect = 'wallet_connect', walletStatus = 'payment_status'
const share = 'browser_share', payment = 'payment_request', fill = 'browser_fill_payment'
const walletId = randomUUID(), paymentId = randomUUID()
const book = 'The Moonstone', orderNumber = randomUUID()
const viewerPath = `/s/${randomUUID()}.${'C'.repeat(43)}`
const cart = { items: [], note: '' }
const ownerNote = `gift-${randomUUID()}`
const purchase = { request_key: marker, merchant_name: 'Fixture Books', page_url: 'https://example.test/checkout',
  amount: 1200, currency: 'usd', order: { items: [{ name: book, quantity: 1, amount: 1200 }], subtotal: 1200 },
  context: 'Approve one copy of The Moonstone from Fixture Books for this simulated order only. No other purchases are requested.' }
let paymentApproved = false, paymentExpiresAt, submitted = false, confirmation
const fixtureHandle = `opaque-${randomUUID()}`, fixtureKey = randomUUID()
const viewerToken = `fixture.${'A'.repeat(43)}`
const resultPath = `/credential-result/${viewerToken}`
const privateResult = 'PRIVATE_RESULT_VALUE'
const calls = [], failures = []
let origin, sessionId, state = 'idle', previous, completed = false, polls = 0, resumed = 0
let walletConnected = false, walletPolls = 0, walletResumed = 0
let secondHandChecked = false, revocation
let screenshots = 0
let aggregate, proxyInstalled = false, scheduledJob
const scheduledPrompt = `${marker}-scheduled-digest`
const sessionOptions = 'browser_session_options'
const proxyCalls = [], proxySession = `proxy-${randomUUID()}`
const viewerHost = 'browser-session-harness-fixture.test.tlon.systems'
const proxyViewer = `https://${viewerHost}/s/${randomUUID()}.${'D'.repeat(43)}`
const proxyInvoke = (id, name, args) => tool(id, 'call_mcp_tool', {
  server: aggregate, name, arguments: JSON.stringify(args),
})
const proxyCall = (id, name, args) => proxyInvoke(id, 'call', { name: `browser_${name}`, arguments: args })

const tool = (id, name, args = {}) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } })
const list = (id, name) => tool(id, name ? 'describe_mcp_tool' : 'list_mcp_tools', { server: browser, ...(name && { name }) })
const invoke = (id, name, args = {}) => tool(id, 'call_mcp_tool', { server: browser, name, arguments: JSON.stringify(args) })
const result = (receipt) => {
  assert.ok(receipt.startsWith('HTTP 200\n\n'))
  const payload = receipt.slice('HTTP 200\n\n'.length)
  const envelope = payload.startsWith('{') ? JSON.parse(payload) : payload.split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => JSON.parse(line.slice(5)))
    .find(({ id }) => id === 1)
  assert.ok(envelope, 'Missing MCP response envelope')
  const { result, error } = envelope
  assert.ok(result && !error && !result.isError)
  return result
}
const browse = [
  { id: 'discover', call: tool('discover', 'list_mcp_servers'), check: (value) => {
    assert.ok(JSON.parse(value).some(({ id }) => id === browser))
  } },
  { id: 'list', call: list('list'), check: (value) => {
    assert.deepEqual(result(value).tools.map(({ name }) => name).sort(), [create, release, screenshot, execute])
  } },
  { id: 'schema', call: list('schema', execute), check: (value) => {
    const [schema] = result(value).tools
    assert.equal(schema.name, execute)
    assert.deepEqual(schema.inputSchema.required, ['session_id', 'code'])
  } },
  { id: 'create', call: invoke('create', create), check: (value) => {
    sessionId = result(value).structuredContent.session_id
    assert.equal(sessionId, fixtureHandle)
  } },
  { id: 'navigate', call: () => invoke('navigate', execute, {
    session_id: sessionId, code: "await page.goto('https://example.test/'); return await page.locator('h1').innerText();",
  }), check: (value) => assert.match(result(value).content[0].text, /Ready to continue/) },
  { id: 'screenshot', call: () => invoke('screenshot', screenshot, { session_id: sessionId }),
    check: (value) => assert.match(value, /Screenshot image input is unavailable on this route/) },
  { id: 'malformed-screenshot', call: () => invoke('malformed-screenshot', screenshot, { session_id: sessionId }),
    check: (value) => assert.equal(value, 'error: Invalid browser screenshot reply.') },
  { id: 'secure-entry', call: () => tool('secure-entry', secureEntry, { session_id: sessionId, markers: ['login-password'] }),
    check: (value) => {
      assert.equal(completed, true, 'The model waits for the owner result')
      assert.match(value, /^Secure entry filled/)
      resumed++
    } },
  { id: 'click', call: () => invoke('click', execute, {
    session_id: sessionId, code: "await page.getByRole('button', { name: 'Add The Moonstone to cart' }).click(); return await page.locator('main').innerText();",
  }), check: (value) => assert.equal(result(value).content[0].text, book) },
  { id: 'share-cart', call: () => tool('share-cart', share, { session_id: sessionId }),
    check: (value) => assert.match(value, /^Open browser card sent/) },
]
const requestCheckoutApproval = (id, details = purchase) => tool(id, requestPayment, {
  arguments: JSON.stringify({ ...details, session_id: sessionId }),
})
const checkout = [
  { id: 'inspect-cart', call: () => invoke('inspect-cart', execute, {
    session_id: sessionId, code: "return await page.locator('main').innerText();",
  }), check: (value) => assert.equal(result(value).content[0].text, `${book}: ${ownerNote}`) },
  { id: 'missing-url', call: () => requestCheckoutApproval('missing-url', { ...purchase, page_url: undefined }),
    check: (value) => {
      assert.match(value, /^error: .*page_url.*payment_request/)
      assert.equal(state, 'handed-back', 'An incomplete checkout must never reach Kernel')
    } },
  { id: 'uppercase-currency', call: () => requestCheckoutApproval('uppercase-currency', { ...purchase, currency: 'USD' }),
    check: (value) => assert.match(value, /^error: .*lowercase three-letter currency/) },
  { id: 'request-payment', call: () => requestCheckoutApproval('request-payment'),
    check: (value) => {
      assert.match(value, /payment_status.*original request_key/)
      assert.match(value, /browser_request_payment.*same request_key.*identical arguments/)
    } },
  { id: 'find-payment', call: invoke('find-payment', walletStatus, { request_key: purchase.request_key }),
    check: (value) => {
      const recovered = result(value).structuredContent
      assert.equal(recovered.request_id, paymentId)
      assert.equal(recovered.status, 'review')
      assert.equal(recovered.owner_action_required, true)
    } },
  { id: 'approve', call: () => requestCheckoutApproval('approve'), check: (value) => {
    assert.ok(paymentApproved)
    assert.match(value, /approved/)
    assert.ok(value.includes(paymentId))
  } },
  { id: 'status', call: invoke('status', walletStatus, { request_id: paymentId }),
    check: (value) => assert.equal(result(value).structuredContent.status, 'ready') },
  { id: 'fill', call: invoke('fill', fill, { request_id: paymentId, fields: [
    { field: 'number', selector: '#number' }, { field: 'expiration', selector: '#expiration', format: 'MM/YY' },
    { field: 'cvc', selector: '#cvc' },
  ] }), check: (value) => assert.equal(result(value).structuredContent.fill_status, 'completed') },
  { id: 'review', call: () => invoke('review', execute, {
    session_id: sessionId, code: "return await page.locator('main').innerText();",
  }), check: (value) => assert.equal(result(value).content[0].text, `Fixture Books: ${book}, $12.00`) },
  { id: 'submit', call: () => invoke('submit', execute, { session_id: sessionId,
    code: "await page.getByRole('button', { name: 'Place order' }).click(); return await page.locator('h1').innerText();",
  }), check: (value) => {
    confirmation = result(value).content[0].text
    assert.equal(confirmation, `Order confirmed: ${orderNumber}`)
  } },
  { id: 'release', call: () => invoke('release', release, { session_id: sessionId }),
    check: (value) => assert.equal(result(value).structuredContent.released, true) },
]

function model(body) {
  const user = body.messages.findLastIndex(({ role }) => role === 'user')
  const receipts = new Map(body.messages.slice(user + 1).filter(({ role }) => role === 'tool')
    .map(({ tool_call_id, content }) => [tool_call_id, content]))
  const steps = body.messages[user]?.content.includes(`${marker}-owner`) ? browse
    : body.messages[user]?.content.includes(`${marker}-checkout`) ? checkout : null
  if (steps) {
    assert.ok(body.tools.some(({ function: fn }) => fn.name === share), 'The owner can discover browser_share')
    const step = steps[receipts.size]
    if (receipts.size) {
      const last = steps[receipts.size - 1]
      last.check(receipts.get(last.id))
    }
    return step ? [typeof step.call === 'function' ? step.call() : step.call] : []
  }
  if (body.messages[user]?.content.includes(`${marker}-connect`)) {
    if (!receipts.size) return [tool('connect', connectWallet)]
    assert.equal(walletConnected, true)
    assert.match(receipts.get('connect'), /^Stripe Link is connected.*separate payment approval/)
    walletResumed++
    return []
  }
  if (body.messages[user]?.content.includes(`${marker}-schedule-digest`)) {
    if (!receipts.size) return [tool('schedule', 'cron_add', {
      schedule: '0 0 1 1 *', timezone: 'UTC', prompt: scheduledPrompt, runs: '1',
    })]
    scheduledJob = JSON.parse(receipts.get('schedule'))
    assert.equal(scheduledJob.prompt, scheduledPrompt)
    return []
  }
  if (body.messages[user]?.content.includes(scheduledPrompt)) {
    const names = body.tools.map(({ function: fn }) => fn.name)
    for (const name of [share, secureEntry, approveLogin, requestPayment, connectWallet]) {
      assert.ok(!names.includes(name), `Scheduled work must not offer ${name}`)
    }
    if (!receipts.size) return [proxyCall('list', sessionOptions, { action: 'list' })]
    if (receipts.size === 1) {
      assert.deepEqual(result(receipts.get('list')).structuredContent.sessions, [])
      return [proxyCall('create', create, {})]
    }
    if (receipts.size === 2) {
      assert.equal(result(receipts.get('create')).structuredContent.session_id, proxySession)
      return [proxyCall('read', execute, { session_id: proxySession, code: 'return await page.title()' }),
        proxyCall('viewer', prepare, { session_id: proxySession }),
        tool('share', share, { session_id: proxySession })]
    }
    assert.equal(result(receipts.get('read')).content[0].text, 'Daily edition')
    for (const id of ['viewer', 'share']) assert.match(receipts.get(id), /not granted|owner DM/i)
    return []
  }
  if (body.messages[user]?.content.includes(`${marker}-proxy-disabled`)) {
    if (!receipts.size) return [proxyCall('create', create, {}), tool('share', share, { session_id: proxySession }), tool('clock', 'current_time')]
    assert.match(receipts.get('create'), /503|disabled/)
    assert.match(receipts.get('share'), /could not obtain the Open browser card/)
    return []
  }
  if (body.messages[user]?.content.includes(`${marker}-proxy-share`)) {
    const tools = body.tools.map(({ function: fn }) => fn.name)
    const system = body.messages.filter(({ role }) => role === 'system').map(({ content }) => content).join('\n')
    for (const skill of ['kernel-browser', 'kernel-browser-secure-entry', 'kernel-browser-payments']) {
      assert.ok(system.includes(`- ${skill}: `), `Owner sees the ${skill} instructions in the skill catalog`)
    }
    for (const name of [share, secureEntry, approveLogin, requestPayment, connectWallet]) assert.ok(tools.includes(name), name)
    if (!receipts.size) return [tool('discover', 'list_mcp_servers')]
    if (receipts.size === 1) {
      assert.deepEqual(JSON.parse(receipts.get('discover')).map(server => server.id), [aggregate])
      return [proxyInvoke('search', 'search', { server: 'browser', query: 'browser_session_create' })]
    }
    if (receipts.size === 2) {
      const catalog = JSON.parse(result(receipts.get('search')).content[0].text)
      assert.ok(catalog.tools.some(({ name }) => name === `browser_${create}`))
      return [proxyCall('create', create, {})]
    }
    if (receipts.size === 3) {
      assert.equal(result(receipts.get('create')).structuredContent.session_id, proxySession)
      return [proxyCall('handoff', 'browser_session_handoff', { session_id: proxySession })]
    }
    if (receipts.size === 4) {
      assert.match(receipts.get('handoff'), /browser_share.*session_id/)
      return [tool('share', share, { session_id: proxySession })]
    }
    assert.match(receipts.get('share'), /^Open browser card sent/)
    return []
  }
  if (body.messages[user]?.content.includes(`${marker}-proxy-login`)) {
    if (!receipts.size) return [proxyCall('navigate', execute, { session_id: proxySession,
      code: "await page.goto('https://example.test/login'); return await page.getByLabel('Password', { exact: true }).evaluate(el => { const marker = crypto.randomUUID(); el.setAttribute('data-tlon-input', marker); return marker; });" })]
    if (receipts.size === 1) {
      assert.equal(result(receipts.get('navigate')).content[0].text, 'login-password')
      return [proxyCall('lookup', 'browser_login', { session_id: proxySession, action: 'list' })]
    }
    assert.equal(receipts.size, 2, 'The model waits for owner entry')
    assert.match(receipts.get('lookup'), /vault_unavailable/)
    return [tool('entry', secureEntry, { session_id: proxySession, markers: ['login-password'] })]
  }
  if (body.messages[user]?.content.includes(`${marker}-proxy-peer`)) {
    const names = body.tools.map(({ function: fn }) => fn.name)
    for (const name of [share, secureEntry, approveLogin, requestPayment, connectWallet]) assert.ok(!names.includes(name), name)
    if (!receipts.size) return [
      proxyCall('lookup', 'browser_login', { session_id: proxySession, action: 'list' }),
      proxyInvoke('direct', `browser_${execute}`, { session_id: proxySession, code: 'return await page.title()' }),
      tool('share', share, { session_id: proxySession }),
      tool('clock', 'current_time'),
    ]
    for (const id of ['lookup', 'direct', 'share']) assert.match(receipts.get(id), /not granted|owner/i)
    return []
  }
  if (body.messages[user]?.content.includes(`${marker}-open`)) {
    if (!receipts.size) return [invoke('open', create)]
    assert.equal(result(receipts.get('open')).structuredContent.session_id, sessionId)
    return []
  }
  if (body.messages[user]?.content.includes(`${marker}-revoke-`)) {
    assert.equal(receipts.size, 0, 'The former owner turn must not resume')
    return [tool('revoke-form', secureEntry, { session_id: sessionId, markers: ['login-password'] })]
  }
  const secondHand = body.messages[user]?.content.includes(`${marker}-second-hand`)
  if (secondHand || body.messages[user]?.content.includes(`${marker}-trusted-browser`)) {
    const names = (body.tools ?? []).map(({ function: fn }) => fn.name)
    for (const name of [share, secureEntry, approveLogin, requestPayment, connectWallet]) {
      assert.ok(!names.includes(name), `${name} is hidden from the model`)
    }
    if (!receipts.size) {
      return [
        tool('discover', 'list_mcp_servers'),
        list('browser-list'),
        invoke('new-session', create),
        invoke('use-known-session', execute, { session_id: sessionId, code: 'return await page.title();' }),
        invoke('screenshot-known-session', 'kernel_computer_screenshot', { session_id: sessionId }),
        tool('browser-entry', secureEntry, { session_id: sessionId, markers: ['login-password'] }),
        tool('share-cart', share, { session_id: sessionId }),
        tool('saved-login', approveLogin, { session_id: sessionId, form_id: walletId,
          record: { id: 'fake-record', revision: 1 }, bindings: [{ sourceField: 'password', targetField: 'f0' }] }),
        tool('payment', requestPayment, { arguments: JSON.stringify({ session_id: sessionId, request_key: 'second-hand-test', amount_cents: 100, currency: 'USD' }) }),
        tool('connect-wallet', connectWallet),
        // A successful local call lets the model inspect the denials before the loop guard halts it.
        tool('clock', 'current_time'),
      ]
    }
    const discovery = receipts.get('discover')
    if (!secondHand) assert.ok(discovery.startsWith('['), 'The scoped MCP catalog is still callable')
    if (discovery.startsWith('[')) {
      assert.ok(!JSON.parse(discovery).some(({ id }) => id === browser))
    } else {
      assert.match(discovery, /not granted/)
    }
    for (const id of ['browser-list', 'new-session', 'use-known-session', 'screenshot-known-session',
      'browser-entry', 'share-cart', 'saved-login', 'payment', 'connect-wallet']) {
      assert.match(receipts.get(id), /not granted/)
    }
    if (secondHand) secondHandChecked = true
    return []
  }
  assert.ok(body.messages[user]?.content.includes(`${marker}-trusted`))
  if (!receipts.size) {
    return [tool('discover', 'list_mcp_servers'), list('browser-list'),
      invoke('known-handle', execute, { session_id: sessionId, code: 'return await page.title();' }),
      tool('browser-entry', secureEntry, { session_id: sessionId, markers: ['login-password'] })]
  }
  assert.deepEqual(JSON.parse(receipts.get('discover')).map(({ id }) => id), [other])
  assert.match(receipts.get('browser-list'), /not granted/)
  assert.match(receipts.get('known-handle'), /not granted/)
  assert.match(receipts.get('browser-entry'), /not granted/)
  return []
}

function kernel(request) {
  calls.push(request.params.name ?? request.method)
  if (request.method === 'tools/list') {
    return { tools: [create, execute, release, screenshot].map((name) => ({
      name, description: name,
      inputSchema: { type: 'object', properties: { session_id: { type: 'string' }, code: { type: 'string' } },
        required: name === execute ? ['session_id', 'code'] : name === create ? [] : ['session_id'] },
    })) }
  }
  assert.equal(request.method, 'tools/call')
  const { name, arguments: args } = request.params
  const reply = (text, structuredContent) => ({ content: [{ type: 'text', text }], structuredContent })
  if (name === payment || (name === walletStatus && (args.request_id === paymentId || args.request_key === purchase.request_key))) {
    if (name === payment) {
      assert.deepEqual(args, { ...purchase, session_id: fixtureHandle })
      assert.ok(state === 'handed-back' || state === 'payment-found-by-key')
      if (state === 'handed-back') paymentExpiresAt = Date.now() + 10 * 60_000
      state = state === 'handed-back' ? 'payment-requested' : 'payment-recovered'
    } else if (args.request_key) {
      assert.deepEqual(args, { request_key: purchase.request_key })
      assert.equal(state, 'payment-requested')
      state = 'payment-found-by-key'
    }
    return reply('Fixture payment status', { kind: 'payment', session_id: fixtureHandle, request_id: paymentId, expires_at: paymentExpiresAt,
      status: paymentApproved ? 'ready' : 'review', owner_action_required: !paymentApproved, payment_source: 'link' })
  }
  if (name === fill) {
    assert.ok(paymentApproved)
    assert.equal(args.request_id, paymentId)
    assert.equal(state, 'payment-recovered')
    state = 'filled'
    return reply('Fixture payment fields filled', { fill_status: 'completed' })
  }
  if (name === walletConnect || name === walletStatus) {
    assert.deepEqual(args, name === walletConnect ? {} : { request_id: walletId })
    if (name === walletStatus) walletPolls++
    return reply(privateResult, {
      kind: 'connect', request_id: walletId,
      status: walletConnected ? 'connected' : 'pending',
      owner_action_required: !walletConnected,
      action: { url: 'https://example.test/' + privateResult },
    })
  }
  if (name === create) {
    assert.ok(['idle', 'released'].includes(state))
    state = state === 'idle' ? 'open' : 'open-for-permission-tests'
    return reply('Session started', { session_id: fixtureHandle })
  }
  assert.equal(args.session_id, fixtureHandle)
  if (name === screenshot) {
    if (++screenshots === 2) return null
    return { content: [{ type: 'text', text: 'Screenshot captured.' },
      { type: 'image', mimeType: 'image/png', data: 'dGVzdA==' }] }
  }
  if (name === prepare && !args.action) {
    assert.equal(state, 'cart-built')
    assert.deepEqual(args, { session_id: fixtureHandle })
    return reply('Live browser session', { session_id: fixtureHandle, viewer_url: origin + viewerPath })
  }
  if (name === prepare) {
    assert.equal(state, revocation ? 'open-for-permission-tests' : 'ready')
    assert.deepEqual(args, {
      session_id: fixtureHandle, action: 'prepare_form', fields: [{ name: 'tlon-mark:login-password' }],
    })
    return reply('Prepared private form', {
      session_id: fixtureHandle, viewer_url: `${origin}/s/${revocation?.token ?? viewerToken}?clipboardBridge=true`,
      card: { purpose: 'login', site: 'example.test' },
    })
  }
  if (name === execute && state === 'open') {
    assert.match(args.code, /page\.goto/)
    state = 'ready'
    return reply('result: Ready to continue')
  }
  if (name === execute && state === 'ready') {
    assert.match(args.code, /Add The Moonstone to cart/)
    cart.items.push(book)
    state = 'cart-built'
    return reply(cart.items.join(', '))
  }
  if (name === execute && state === 'handed-back') {
    assert.match(args.code, /innerText/)
    return reply(`${cart.items.join(', ')}: ${cart.note}`)
  }
  if (name === execute && state === 'filled') {
    assert.match(args.code, /innerText/)
    state = 'reviewed'
    return reply(`Fixture Books: ${cart.items.join(', ')}, $12.00`)
  }
  if (name === execute && state === 'reviewed') {
    assert.match(args.code, /Place order/)
    assert.equal(submitted, false)
    submitted = true
    state = 'confirmed'
    return reply(`Order confirmed: ${orderNumber}`)
  }
  assert.equal(name, release)
  assert.equal(state, 'confirmed')
  state = 'released'
  return reply('Session released', { released: true })
}

const server = createServer(async (req, res) => {
  try {
    res.setHeader('content-type', 'application/json')
    if (req.url === viewerPath) {
      assert.equal(req.method, 'GET')
      assert.equal(state, 'cart-built')
      return res.end(JSON.stringify(cart))
    }
    if (req.url === resultPath) {
      assert.equal(req.method, 'GET')
      assert.equal(req.headers['x-api-key'], undefined, 'Result lookup does not forward the MCP key')
      polls++
      return res.end(JSON.stringify(completed ? { status: 'filled', submitted: false, privateResult } : { status: 'pending' }))
    }
    if (revocation && req.url === `/credential-result/${revocation.token}`) {
      assert.equal(req.method, 'GET')
      revocation.polls++
      return res.end(JSON.stringify({ status: revocation.status }))
    }
    if (revocation && req.url === `/credentials/${revocation.token}`) {
      assert.equal(req.method, 'DELETE')
      assert.equal(req.headers['x-api-key'], undefined)
      assert.equal(++revocation.deletes, 1, 'Cancel the specific pending form once')
      assert.equal(revocation.status, revocation.busy ? 'filling' : 'pending')
      if (revocation.busy) {
        res.statusCode = 409
        return res.end(JSON.stringify({ code: 'session_busy' }))
      }
      revocation.status = 'cancelled'
      return res.end(JSON.stringify({ ok: true }))
    }
    const raw = await readText(req)
    const body = JSON.parse(raw)
    if (req.url === '/proxy-upstream') {
      assert.equal(req.headers['x-api-key'], fixtureKey)
      let value
      if (body.method === 'initialize') {
        value = { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'Kernel fixture', version: '1' } }
      } else if (body.method === 'notifications/initialized') {
        res.writeHead(202)
        return res.end()
      } else if (body.method === 'tools/list') {
        value = { tools: [sessionOptions, create, execute, 'browser_login', prepare, walletConnect, walletStatus].map(name =>
          ({ name, description: name, inputSchema: { type: 'object', properties: {} } })) }
      } else {
        assert.equal(body.method, 'tools/call')
        const { name, arguments: args } = body.params
        proxyCalls.push(name)
        if (name === walletConnect || name === walletStatus) {
          value = kernel(body)
        } else if (name === sessionOptions) {
          assert.deepEqual(args, { action: 'list' })
          value = { content: [], structuredContent: { sessions: [] } }
        } else if (name === create) {
          assert.deepEqual(args, {})
          value = { content: [], structuredContent: { session_id: proxySession } }
        } else {
          assert.equal(args.session_id, proxySession)
          if (name === execute && args.code === 'return await page.title()') {
            value = { content: [{ type: 'text', text: 'Daily edition' }] }
          } else if (name === execute) {
            assert.match(args.code, /example\.test\/login/)
            assert.match(args.code, /data-tlon-input/)
            value = { content: [{ type: 'text', text: 'login-password' }] }
          } else if (name === 'browser_login') {
            assert.equal(args.action, 'list')
            value = { isError: true, content: [{ type: 'text', text: 'vault_unavailable' }],
              structuredContent: { error: { code: 'vault_unavailable' } } }
          } else {
            assert.equal(name, prepare)
            if (args.action) assert.deepEqual(args, {
              session_id: proxySession, action: 'prepare_form', fields: [{ name: 'tlon-mark:login-password' }],
            })
            value = { content: [], structuredContent: { session_id: proxySession, viewer_url: proxyViewer,
              ...(args.action && { card: { purpose: 'login', site: 'example.test' } }) } }
          }
        }
      }
      return res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: value }))
    }
    if (req.url === '/kernel/mcp') {
      assert.ok(req.headers['x-api-key'] === fixtureKey, 'MCP request uses the configured key')
      const losePaymentReply = body.params.name === payment && state === 'handed-back'
      const envelope = JSON.stringify({ jsonrpc: '2.0', id: body.id, result: kernel(body) })
      if (losePaymentReply) {
        // Kernel created the request, but the gateway lost the upstream response.
        res.writeHead(502)
        return res.end()
      }
      if (body.method === 'tools/call') {
        res.setHeader('content-type', 'text/event-stream')
        return res.end(`event: message\ndata: ${envelope}\n\n`)
      }
      return res.end(envelope)
    }
    assert.equal(req.url, '/completions')
    assert.ok(!raw.includes(fixtureKey), 'The model request does not contain the MCP key')
    assert.ok(!raw.includes(proxyViewer), 'The model never receives the proxy viewer capability')
    assert.ok(!raw.includes(viewerToken) && !raw.includes(viewerPath), 'The model request does not contain a viewer capability')
    assert.ok(!revocation || !raw.includes(revocation.token), 'The model request does not contain the revoked capability')
    assert.ok(!raw.includes(privateResult), 'The model request does not contain private result fields')
    assert.ok(!raw.includes('dGVzdA=='), 'The unsupported model route receives no screenshot pixels')
    if (process.env.HARNESS_BROWSER_OWNER_TOOLS && !calls.length &&
        body.messages.findLast(({ role }) => role === 'user')?.content.includes(marker + '-owner')) {
      await writeFile(process.env.HARNESS_BROWSER_OWNER_TOOLS, JSON.stringify(body.tools))
    }
    const tool_calls = model(body)
    const prompt = body.messages.findLast(({ role }) => role === 'user')?.content
    let done = `${marker}-done-${state}`
    if (prompt?.includes(`${marker}-checkout`)) done = confirmation
    if (prompt?.includes(scheduledPrompt)) done = `${marker}-delivered-digest`
    const content = tool_calls.length ? '' : done
    res.end(JSON.stringify({ choices: [{ finish_reason: tool_calls.length ? 'tool_calls' : 'stop',
      message: { role: 'assistant', content, ...(tool_calls.length && { tool_calls }) } }] }))
  } catch (error) {
    failures.push(error)
    res.writeHead(500)
    res.end('Browser fixture assertion failed')
  }
})

const configure = (servers) => bot.call('harness/mcp/configure', { servers })
const proxyAction = async (action) => {
  const response = await fetch(`${base}/apps/mcp/api/action`, { method: 'POST',
    headers: { cookie: bot.cookie, 'content-type': 'application/json' }, body: JSON.stringify(action), redirect: 'error' })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
}
const browserCards = (replies, type) => replies.flatMap(({ essay }) => JSON.parse(essay.blob ?? '[]')).filter(card => card.type === type)

const nest = process.env.TEST_NEST
async function channelAndWait(actor, isDone) {
  const sent = Date.now()
  const essay = { content: [{ inline: [{ ship: `~${bot.ship}` }, ` ${marker}-${actor}`] }],
    author: `~${peer.ship}`, sent, kind: '/chat', meta: null, blob: null }
  await peer.pokeAgent('channels', 'channel-action-1', { channel: { nest, action: { post: { add: essay } } } })
  return waitForChannel(actor, sent, isDone)
}

async function waitForChannel(actor, sent, isDone, timeout = 45_000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (failures.length) throw new AggregateError(failures)
    const response = await fetch(`${peerUrl}/~/scry/channels/v5/${nest}/posts/newest/32/post.json`, {
      headers: { cookie: peer.cookie }, signal: AbortSignal.timeout(15_000),
    })
    assert.ok(response.ok, `Channel read HTTP ${response.status}`)
    const { posts } = await response.json()
    const replies = Object.values(posts).filter(({ essay }) => authorShip(essay?.author) === `~${bot.ship}` && essay.sent >= sent)
    for (const privateValue of [proxyViewer, walletId, privateResult]) {
      assert.ok(!JSON.stringify(posts).includes(privateValue), 'Private browser cards and results stay out of the channel')
    }
    if (replies.some(({ essay }) => JSON.stringify(essay.content).includes(isDone))) return replies
    await sleep(200)
  }
  throw new Error(`Timed out waiting for ${actor} channel result`)
}

async function dmAndWait(actor, isDone) {
  const sent = Date.now(), author = `~${peer.ship}`, ship = `~${bot.ship}`
  const da = (((BigInt(sent) * (1n << 64n)) / 1000n) + 170141184475152167957503069145530368000n)
    .toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const essay = { content: [{ inline: [`${marker}-${actor}`] }], author, sent, kind: '/chat', meta: null, blob: null }
  await peer.pokeAgent('chat', 'chat-dm-action-2', {
    ship, diff: { id: `${author}/${da}`, delta: { add: { time: null, essay } } },
  })
  return waitForDm(actor, sent, isDone)
}

async function waitForDm(actor, sent, isDone, timeout = 45_000) {
  const ship = `~${bot.ship}`
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (failures.length) throw new AggregateError(failures)
    const response = await fetch(`${peerUrl}/~/scry/chat/v4/dm/${ship}/writs/newest/20/heavy.json`, {
      headers: { cookie: peer.cookie }, signal: AbortSignal.timeout(15_000),
    })
    assert.ok(response.ok, `DM read HTTP ${response.status}`)
    const { writs } = await response.json()
    const replies = Object.values(writs).filter(({ essay }) => authorShip(essay?.author) === ship && essay.sent >= sent)
    if (actor.startsWith('owner') && !completed && polls > 1) {
      const cards = browserCards(replies, 'browser-secure-entry')
      assert.deepEqual(cards, [{
        type: 'browser-secure-entry', version: 1,
        viewerUrl: `${origin}/s/${viewerToken}?clipboardBridge=true`,
        presentation: { purpose: 'login', site: 'example.test' },
      }])
      assert.equal(resumed, 0)
      completed = true
    }
    if (actor === 'connect' && !walletConnected && walletPolls > 1) {
      const cards = browserCards(replies, 'browser-wallet')
      assert.deepEqual(cards, [{ type: 'browser-wallet', version: 1, requestId: walletId }])
      assert.equal(walletResumed, 0)
      walletConnected = true
    }
    if (actor.startsWith('checkout') && !paymentApproved && state === 'payment-recovered') {
      const cards = browserCards(replies, 'browser-wallet')
      if (cards.length) {
        assert.deepEqual(cards, [{ type: 'browser-wallet', version: 1, requestId: paymentId }])
        paymentApproved = true
      }
    }
    const done = typeof isDone === 'function'
      ? isDone(replies)
      : replies.some(({ essay }) => JSON.stringify(essay.content).includes(isDone))
    if (done) return replies
    await sleep(200)
  }
  throw new Error(`Timed out waiting for ${actor} DM result`)
}

try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${server.address().port}`
  await bot.start()
  previous = { servers: await bot.call('harness/mcp/servers'),
    defaults: { ...await bot.call('harness/defaults'), key: '' },
    policy: (await bot.call('harness/tlon')).policy }
  assert.ok(previous.servers.every(({ id }) => id !== browser && id !== other), 'Use a clean fixture ship')
  await configure([...previous.servers, { id: browser, name: 'Kernel Browser', url: `${origin}/kernel/mcp`,
    headers: [{ name: 'x-api-key', value: fixtureKey }], enabled: true },
  { id: other, name: 'Unrelated test service', url: `${origin}/unrelated`, headers: [], enabled: true }])
  await bot.call('harness/defaults/configure', { config: {
    ...previous.defaults, url: `${origin}/completions`, model: 'fixture', key: '', headers: [], system: 'Browser fixture.', tools: [],
  } })
  const policy = { enabled: true, owner: `~${peer.ship}`, trusted: [], response: 'mentions', allowed: [], channels: [] }
  await bot.call('harness/tlon/configure', policy)
  const replies = await dmAndWait('owner: Add The Moonstone to my cart and let me take over that browser.', (rows) =>
    rows.some(({ essay }) => JSON.stringify(essay.content).includes(`${marker}-done-cart-built`)) && browserCards(rows, 'browser-session').length)
  const cards = browserCards(replies, 'browser-session')
  assert.deepEqual(cards, [{ type: 'browser-session', version: 1, viewerUrl: origin + viewerPath }])
  const opened = await fetch(cards[0].viewerUrl)
  assert.ok(opened.ok)
  assert.deepEqual(await opened.json(), { items: [book], note: '' })
  // Simulate the owner editing this same cart in the viewer and handing it back.
  cart.note = ownerNote
  state = 'handed-back'
  const expectedCalls = ['tools/list', 'tools/list', create, execute, screenshot, screenshot, prepare, execute, prepare]
  assert.deepEqual(calls, expectedCalls)
  const checkoutReplies = await dmAndWait('checkout: I handed the cart back. Please complete checkout.', `Order confirmed: ${orderNumber}`)
  assert.deepEqual(browserCards(checkoutReplies, 'browser-wallet'), [{ type: 'browser-wallet', version: 1, requestId: paymentId }])
  assert.ok(submitted)
  const paymentCalls = calls.slice(expectedCalls.length)
  assert.deepEqual(paymentCalls.slice(0, 4), [execute, payment, walletStatus, payment])
  assert.deepEqual(paymentCalls.slice(4).filter(name => name !== walletStatus), [fill, execute, execute, release])
  expectedCalls.push(...paymentCalls)
  assert.equal(resumed, 1)
  await dmAndWait('connect', `${marker}-done-released`)
  assert.equal(walletResumed, 1)
  assert.equal(walletPolls, 3)
  expectedCalls.push(walletConnect, walletStatus, walletStatus, walletStatus)

  await dmAndWait('open', `${marker}-done-open-for-permission-tests`)
  expectedCalls.push(create)

  const [conversationId] = (await bot.call('harness/tlon')).sessions
  assert.ok(conversationId.startsWith(`${peer.ship}-dm-`))
  const config = await bot.call('harness/session/config', { sessionId: conversationId })
  await bot.call('harness/session/configure', {
    sessionId: conversationId, config: { ...config, key: '', tools: [{ mcp: browser }] },
  })
  const hand = new HandClient(bot, { hand: marker, worker: 'fixture' })
  await hand.bind(marker, { sessionId: conversationId, address: 'other-hand', actors: ['another-sender'] })
  try {
    const { inputId } = await hand.observe(marker, { event: 'second-hand', actor: 'another-sender', text: `${marker}-second-hand` })
    const deadline = Date.now() + 45_000
    let publication
    while (!publication && Date.now() < deadline) {
      if (failures.length) throw new AggregateError(failures)
      publication = (await hand.outbox()).find((entry) => entry.inputId === inputId)
      if (!publication) await sleep(200)
    }
    if (failures.length) throw new AggregateError(failures)
    assert.ok(publication, 'The second hand completes its turn on the owner DM session')
    assert.equal(publication.text, `${marker}-done-open-for-permission-tests`)
    assert.ok(secondHandChecked, 'The model received and checked the second hand tool receipts')
    assert.deepEqual(calls, expectedCalls, 'The second hand never reaches Kernel')
  } finally {
    await hand.enable(marker, false)
  }

  for (const busy of [false, true]) {
    await bot.call('harness/tlon/configure', policy)
    revocation = { token: `${randomUUID()}.${'B'.repeat(43)}`, busy, status: 'pending', polls: 0, deletes: 0 }
    await dmAndWait(`revoke-${busy}`, (replies) => revocation.polls && replies.some(({ essay }) =>
      JSON.parse(essay.blob ?? '[]').some(({ type, viewerUrl }) =>
        type === 'browser-secure-entry' && viewerUrl.includes(revocation.token))))
    if (busy) revocation.status = 'filling'
    await bot.call('harness/tlon/configure', { ...policy, owner: `~${bot.ship}` })
    const deadline = Date.now() + 10_000
    while (!revocation.deletes && Date.now() < deadline) {
      if (failures.length) throw new AggregateError(failures)
      await sleep(100)
    }
    assert.equal(revocation.deletes, 1, 'Changing owners revokes the active form at Kernel')
    assert.equal(revocation.status, busy ? 'filling' : 'cancelled')
    expectedCalls.push(prepare)
  }

  await bot.call('harness/tlon/configure', {
    ...policy, owner: `~${bot.ship}`, trusted: [{ ship: `~${peer.ship}`, tools: [{ mcp: other }] }],
  })
  await dmAndWait('trusted', `${marker}-done-open-for-permission-tests`)
  await bot.call('harness/tlon/configure', {
    ...policy, owner: `~${bot.ship}`, trusted: [{ ship: `~${peer.ship}`, tools: [{ mcp: browser }, { mcp: other }] }],
  })
  await dmAndWait('trusted-browser', `${marker}-done-open-for-permission-tests`)
  assert.deepEqual(calls, expectedCalls, 'The non-owner does not reach the browser endpoint')
  // The aggregate uses hosted viewer validation. Its synthetic HTTPS hostname is
  // pinned to loopback in the test container before any poll or revocation can run.
  const addresses = await lookup(viewerHost, { all: true })
  assert.ok(addresses.length && addresses.every(({ address }) => address === '127.0.0.1'),
    'Map the fixture viewer hostname to loopback on the disposable ships and test host')
  const servers = await fetch(`${base}/apps/mcp/api/servers`, { headers: { cookie: bot.cookie }, redirect: 'error' })
  assert.ok(servers.ok)
  assert.ok(!(await servers.json()).servers.some(({ id }) => id === 'browser'), 'Use a disposable ship without a browser upstream')
  await proxyAction({ action: 'add-server', mode: 'proxy', id: 'browser', name: 'Kernel fixture',
    url: `${origin}/proxy-upstream`, headers: [{ key: 'x-api-key', value: fixtureKey }] })
  proxyInstalled = true
  const local = previous.servers.find(server => server.enabled && server.url === `urbit://~${bot.ship}/mcp-proxy`)
  assert.ok(local, 'Harness auto-registered the real aggregate proxy')
  aggregate = local.id
  await configure([local])
  await bot.call('harness/tlon/configure', policy)
  await proxyAction({ action: 'toggle-server', id: 'browser' })
  const disabled = await dmAndWait('proxy-disabled', `${marker}-done-open-for-permission-tests`)
  assert.deepEqual(browserCards(disabled, 'browser-session'), [])
  assert.deepEqual(proxyCalls, [], 'A disabled browser upstream receives no calls')
  await proxyAction({ action: 'toggle-server', id: 'browser' })
  assert.ok(nest, 'Set TEST_NEST to a channel shared by the two ships')
  await bot.call('harness/defaults/configure', { config: {
    ...await bot.call('harness/defaults'), key: '', tools: ['skills', { mcp: aggregate }],
  } })
  await bot.call('harness/tlon/watch')
  for (const [send, wait] of [[channelAndWait, waitForChannel], [dmAndWait, waitForDm]]) {
    const before = proxyCalls.length
    await send('schedule-digest', `${marker}-done-open-for-permission-tests`)
    const scheduledSid = scheduledJob.runSessionId
    // Older scheduled sessions saved the aggregate MCP grant without a browser grant.
    await bot.call('harness/session/configure', { sessionId: scheduledSid, config: { tools: [{ mcp: aggregate }] } })
    const sent = Date.now()
    const timing = send === channelAndWait
      ? { schedule: '* * * * *', timezone: 'UTC', runs: '1' }
      : { at: new Date(sent + 5000).toISOString() }
    await bot.call('harness/cron/edit', { id: scheduledJob.id, revision: scheduledJob.revision,
      args: { ...timing, prompt: scheduledPrompt } })
    const digest = await wait('scheduled digest', sent, `${marker}-delivered-digest`, 95_000)
    assert.deepEqual(browserCards(digest, 'browser-session'), [])
    assert.deepEqual(proxyCalls.slice(before), [sessionOptions, create, execute], 'Only ordinary browser operations reach the upstream')
    const start = Date.now()
    await send('proxy-share: Open a browser and share it with me.', `${marker}-done-open-for-permission-tests`)
    const shared = await waitForDm('browser share', start, rows => browserCards(rows, 'browser-session').length)
    assert.deepEqual(browserCards(shared, 'browser-session'), [{ type: 'browser-session', version: 1, viewerUrl: proxyViewer }])
    assert.deepEqual(proxyCalls.slice(before), [sessionOptions, create, execute, create, prepare])
    await bot.call('harness/cron/cancel', { id: scheduledJob.id })
    await bot.call('harness/cron/clear', { id: scheduledJob.id })
    scheduledJob = undefined
  }
  // The approval goes to the owner, but its result must resume the channel.
  walletConnected = false
  walletPolls = walletResumed = 0
  const connection = Date.now()
  await Promise.all([
    channelAndWait('connect', `${marker}-done-open-for-permission-tests`),
    waitForDm('connect', connection, () => walletConnected),
  ])
  assert.equal(walletResumed, 1)
  const beforeLogin = proxyCalls.length
  const login = await dmAndWait('proxy-login: I handed it back. Please log me in.', rows => browserCards(rows, 'browser-secure-entry').length)
  assert.deepEqual(browserCards(login, 'browser-secure-entry'), [{
    type: 'browser-secure-entry', version: 1, viewerUrl: proxyViewer, presentation: { purpose: 'login', site: 'example.test' },
  }])
  assert.deepEqual(proxyCalls.slice(beforeLogin), [execute, 'browser_login', prepare])
  const ownerCalls = [...proxyCalls]
  await bot.call('harness/tlon/configure', {
    ...policy, owner: `~${bot.ship}`, trusted: [{ ship: `~${peer.ship}`, tools: [{ mcp: aggregate }] }],
  })
  await channelAndWait('proxy-peer', `${marker}-done-open-for-permission-tests`)
  await dmAndWait('proxy-peer', `${marker}-done-open-for-permission-tests`)
  assert.deepEqual(proxyCalls, ownerCalls, 'The peer cannot reach the browser upstream through the aggregate')
  assert.deepEqual(failures, [])
  console.log('PASS owner channel and DM scheduled browsing without handoffs, private channel takeover, aggregate-only owner browser sharing and manual login fallback, peer isolation, and direct owner cart sharing and handback, checkout confirmation after approval, private secure entry, Link connection, second-hand and non-owner denial, and form revocation')
} finally {
  try {
    if (scheduledJob) {
      const jobs = await bot.call('harness/cron/cancel', { id: scheduledJob.id })
      if (jobs.find(job => job.id === scheduledJob.id)?.clearable) {
        await bot.call('harness/cron/clear', { id: scheduledJob.id })
      }
    }
    if (proxyInstalled) await proxyAction({ action: 'remove-server', id: 'browser' })
    if (previous) {
      await bot.call('harness/tlon/configure', previous.policy)
      await bot.call('harness/defaults/configure', { config: previous.defaults })
      await configure(previous.servers)
    }
  } finally {
    await bot.close()
    server.closeAllConnections()
    if (server.listening) await new Promise((resolve) => server.close(resolve))
  }
}
