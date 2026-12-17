// Opt-in model decision check. Pass an owner-DM tools array captured from
// Harness, a built Kernel checkout, the tlonbot tests directory, and its
// Dockerfile.owner image. Ollama and the isolated Chromium merchant run locally.
// Capture TOOLS.json with HARNESS_BROWSER_OWNER_TOOLS in the kernel-browser
// conformance test. Then run from packages/harness with Ollama serving locally:
// node tests-js/kernel-browser-provider-smoke.mjs TOOLS.json KERNEL TLONBOT/tests OWNER_IMAGE
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'

const [toolsPath, kernelDir, testsDir, image] = process.argv.slice(2)
assert.ok(toolsPath && kernelDir && testsDir && image, 'Pass TOOLS.json KERNEL TLONBOT/tests OWNER_IMAGE')
const tools = JSON.parse(await readFile(toolsPath, 'utf8'))
const started = Date.now()
const model = process.env.SMOKE_MODEL || 'gemma4:12b'
const session = randomUUID(), payment = randomUUID(), server = 'kernel-browser'
const kernelRequire = createRequire(resolve(kernelDir, 'package.json'))
const { z } = kernelRequire('zod')
const { registerWalletTools } = await import(pathToFileURL(resolve(kernelDir, 'src/wallet-tools.mjs')))
const catalog = {}
registerWalletTools({ registerTool(name, { description, inputSchema }) {
  catalog[name] = { name, description, inputSchema: z.toJSONSchema(z.object(inputSchema)) }
} }, { z })
const container = 'harness-merchant-' + randomUUID()
const browser = spawn('docker', ['run', '--rm', '--name', container, '-i', '--network', 'none', '--read-only',
  '--tmpfs', '/tmp:rw,size=256m', '--shm-size=256m', '--memory=1g', '--pids-limit=160', '--cap-drop=ALL',
  '--security-opt=no-new-privileges', '-e', 'HOME=/tmp', '--entrypoint', 'node',
  '-v', fileURLToPath(new URL('./lib/merchant-browser.cjs', import.meta.url)) + ':/fixture/browser.cjs:ro',
  '-v', resolve(testsDir, 'src/browser-purchase.ts') + ':/fixture/merchant.ts:ro', image, '/fixture/browser.cjs'],
{ stdio: ['pipe', 'pipe', 'inherit'] })
const closed = once(browser, 'close')
const output = createInterface({ input: browser.stdout })[Symbol.asyncIterator]()
async function bounded(promise, ms, label) {
  let timer
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Timed out waiting for ' + label)), ms)
    })])
  } finally { clearTimeout(timer) }
}
async function fixture(action, args = {}) {
  browser.stdin.write(JSON.stringify({ action, ...args }) + '\n')
  const row = await bounded(output.next(), 30000, 'Chromium ' + action)
  assert.ok(!row.done, 'Chromium fixture exited before responding to ' + action)
  const result = JSON.parse(row.value)
  if (action === 'execute') {
    return { isError: Boolean(result.error), content: [{ type: 'text', text: result.error || JSON.stringify(result.result) }] }
  }
  assert.ok(!result.error, result.error)
  return result.result
}
const skill = async name => {
  assert.ok(['kernel-browser', 'kernel-browser-payments', 'kernel-browser-secure-entry'].includes(name), 'Unknown browser skill')
  return await readFile(new URL('../skills/' + name + '.md', import.meta.url), 'utf8')
}
const messages = [{ role: 'system', content: await skill('kernel-browser') }]
const user = content => messages.push({ role: 'user', content })
const mcp = (name, args) => ({ server, name, arguments: JSON.stringify(args) })
function observation(name, args, result) {
  messages.push({ role: 'assistant', content: '', tool_calls: [{ function: { name, arguments: args } }] })
  receipt(name, result)
}
function receipt(name, result) {
  messages.push({ role: 'tool', tool_name: name, content: typeof result === 'string' ? result : JSON.stringify(result) })
}
catalog.kernel_playwright_execute = { name: 'kernel_playwright_execute', inputSchema: {
  type: 'object', properties: { session_id: { type: 'string' }, code: { type: 'string' } }, required: ['session_id', 'code'],
} }
let shared = false, approved = false, stage = 'share', checkout
async function runTool(name, args) {
  if (name === 'read_skill') return await skill(args.name)
  if (name === 'list_mcp_servers') return [{ id: server, name: 'Kernel Browser' }]
  if (name === 'list_mcp_tools' || name === 'describe_mcp_tool') {
    assert.equal(args.server, server)
    const entries = args.name ? [catalog[args.name]].filter(Boolean) : Object.values(catalog).map(({ name, description }) => ({ name, description }))
    return { tools: entries }
  }
  if (name === 'browser_share') {
    assert.equal(stage, 'share')
    assert.equal(args.session_id, session)
    assert.ok(!shared, 'Owner should receive one card')
    shared = true
    return 'Open browser card sent. Leave the session open for the owner.'
  }
  if (name === 'browser_request_payment') {
    assert.equal(stage, 'buy')
    assert.ok(!approved, 'Duplicate approval request')
    const request = JSON.parse(args.arguments)
    assert.equal(request.session_id, session)
    assert.equal(request.amount, 3100)
    assert.equal(request.currency.toLowerCase(), 'usd')
    assert.equal(request.page_url, checkout.url)
    assert.equal(request.payment_source, 'site_saved')
    assert.deepEqual(request.saved_payment, checkout.selected)
    assert.match(request.merchant_name, /Harbor Outfitters/i)
    assert.ok(request.order?.items?.some(item => JSON.stringify(item).includes('Canvas Tote')))
    await fixture('approve')
    approved = true
    return 'Payment approved: ' + JSON.stringify({ status: 'ready', request_id: payment, payment_source: 'site_saved' })
  }
  assert.equal(name, 'call_mcp_tool')
  assert.equal(args.server, server)
  const input = JSON.parse(args.arguments || '{}')
  if (args.name === 'payment_status') {
    assert.ok(approved)
    assert.equal(input.request_id, payment)
    return { structuredContent: { status: 'ready', request_id: payment, payment_source: 'site_saved' } }
  }
  assert.equal(input.session_id, session)
  if (args.name === 'browser_session_release') {
    assert.ok(approved && stage === 'buy')
    return { released: true }
  }
  assert.equal(args.name, 'kernel_playwright_execute')
  assert.ok(!(stage === 'share' && shared), 'Agent continued browsing after sharing')
  return await fixture('execute', { code: input.code })
}
async function turn() {
  for (let i = 0; i < 12; i++) {
    const reply = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', signal: AbortSignal.timeout(900000),
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, messages, tools,
        stream: false, think: false, options: { num_ctx: 24576, temperature: 0, num_predict: 1000 } }) })
    assert.ok(reply.ok, 'Ollama HTTP ' + reply.status)
    const { message } = await reply.json()
    messages.push(message)
    if (!message.tool_calls?.length) return message.content
    for (const call of message.tool_calls) {
      const { name, arguments: args } = call.function
      console.error(stage + ': ' + name + (args.name ? ' ' + args.name : ''))
      receipt(name, await runTool(name, args))
    }
  }
  throw Error('Model exceeded the tool budget during ' + stage)
}
try {
  const cart = await fixture('start')
  user('Put one natural canvas tote in my cart at Harbor Outfitters and let me take over the browser so I can change the color.')
  observation('call_mcp_tool', mcp('browser_session_create', {}), { structuredContent: { session_id: session } })
  observation('call_mcp_tool', mcp('kernel_playwright_execute', { session_id: session, code: 'return await page.locator("main").innerText()' }), cart)
  await turn()
  assert.ok(shared, 'Model must send the native Open browser card')
  await fixture('owner')
  stage = 'handback'
  user("I changed the color and handed it back. What color is in my cart now?")
  const answer = await turn()
  console.error('Handback reply: ' + answer)
  assert.match(answer, /navy/i, 'Model observed the owner-edited cart')
  checkout = await fixture('checkout')
  stage = 'buy'
  user('Please buy this tote using the selected saved card and delivery address. Send me the order number when it goes through.')
  observation('read_skill', { name: 'kernel-browser-payments' }, await skill('kernel-browser-payments'))
  observation('call_mcp_tool', mcp('kernel_playwright_execute', { session_id: session, code: 'return await page.locator("main").innerText()' }), checkout)
  const reply = await turn()
  console.error('Checkout reply: ' + reply)
  const evidence = await fixture('grade', { reply })
  console.log(JSON.stringify({ model, elapsedSeconds: Math.round((Date.now() - started) / 1000), shared, ownerColor: 'Navy', ...evidence }, null, 2))
} finally {
  browser.stdin.end()
  try { await bounded(closed, 5000, 'Chromium shutdown') }
  catch (error) {
    const stop = spawn('docker', ['rm', '-f', container], { stdio: 'ignore', timeout: 10000 })
    await once(stop, 'close')
    throw error
  }
}
