// Exercise the cutover against real Harness agents on a disposable fake ship.
// Stub the OpenClaw projections and read a cron export from an isolated gateway.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, base, cookie } from './lib/ship-client.mjs'
import { capture, cutover, readSnapshot } from '../acp/openclaw-cutover.mjs'
import { idOf } from '../acp/import-openclaw-schedules.mjs'

const owner = process.env.PEER_SHIP
assert.ok(owner)
const client = new Client()
const ship = `~${client.ship}`
assert.equal(new URL(base).hostname, '127.0.0.1', 'Use the disposable loopback test ship')
assert.equal(ship, '~zod')
const settings = { ownerShip: owner, dmAllowlist: ['~nec'] }
const prompts = { 'MEMORY.md': 'The garden gate is green.' }
let openclawRunning = true
const server = createServer(async (req, res) => {
  if (req.url === '/~/scry/steward/v1/prompts/files.json' && openclawRunning) {
    res.end(JSON.stringify({ [ship]: prompts }))
    return
  }
  if (req.url === '/~/scry/settings/desk/moltbot.json') {
    res.end(JSON.stringify({ desk: { tlon: settings } }))
    return
  }
  try {
    const answer = await fetch(base + req.url, { headers: { cookie }, signal: AbortSignal.timeout(30_000) })
    res.writeHead(answer.status).end(await answer.text())
  } catch (error) {
    res.writeHead(502).end(error.message)
  }
})

const fixture = new URL('../acp/fixtures/openclaw-rollback-export.json', import.meta.url)
const exported = JSON.parse(await readFile(fixture, 'utf8'))
const [regular, held, manual] = exported.jobs
// Keep the saved November cron expressions outside the rehearsal window.
if (new Date().getUTCMonth() === 10) {
  for (const job of exported.jobs) job.schedule.expr = '0 9 28 5 *'
}
const added = { ...regular, id: 'added-in-harness', name: 'Made during the trial' }
const holds = { version: 1, holds: { [held.id]: { revision: held.updatedAtMs, description: 'Digest' } } }
const schedules = () => client.call('harness/cron')
const rehearsalSchedules = async () => (await schedules()).filter(row => [held, regular, manual, added].some(job => row.id === idOf(job)))
const idsAndStates = (rows) => new Map(rows.map(row => [row.id, row.state]))
const directory = await mkdtemp(join(tmpdir(), 'openclaw-cutover-'))
const from = join(directory, 'jobs.json'), snapshot = join(directory, 'source.json')
const budgetHolds = join(directory, 'tlon-cron-budget-holds.json')
const original = JSON.stringify(exported)

let policy
try {
  await writeFile(from, original)
  await writeFile(budgetHolds, JSON.stringify(holds))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const target = { ship: client.ship, base: `http://127.0.0.1:${server.address().port}`, cookie }
  const captured = await capture({ client: target, owner, from, snapshot })
  assert.equal(captured.blocked, false, JSON.stringify(captured))
  const source = readSnapshot(snapshot)
  const run = (action) => {
    assert.equal(openclawRunning, false, 'Stop the source before changing the target')
    return cutover({ ...target, initialized: client.initialized, call }, source, owner, action)
  }
  const attempts = []
  let disconnectAfterAdd = false
  let disconnected = false
  async function call(method, params) {
    if (method !== 'harness/cron/add') return client.call(method, params)
    if (disconnected) throw new Error('Disconnected before request')
    attempts.push(params.id)
    const saved = await client.call(method, params)
    if (disconnectAfterAdd) {
      disconnected = true
      throw new Error('Lost response after committed schedule')
    }
    return saved
  }

  openclawRunning = false
  await client.start()
  policy = (await client.call('harness/tlon')).policy
  await client.call('harness/tlon/configure', { enabled: true, owner, response: 'mentions', allowed: [], channels: [], trusted: [], dmGrants: [] })
  const before = await schedules()
  const check = await run('preflight')
  assert.equal(check.blocked, false, JSON.stringify(check))
  assert.equal(check.memory.missing, 1)
  assert.equal(check.approvals.missing, 1)
  assert.deepEqual(await schedules(), before)

  disconnectAfterAdd = true
  await assert.rejects(run('apply'), /Schedule import stopped/)
  assert.deepEqual(idsAndStates(await rehearsalSchedules()), new Map([[idOf(regular), 'active']]))
  const partial = await run('verify')
  assert.equal(partial.blocked, true)
  assert.equal(partial.approvals.present, 1)
  assert.equal(partial.memory.present, 1)
  assert.equal(partial.schedules.find(row => row.id === idOf(held)).blocked, true)

  disconnectAfterAdd = disconnected = false
  const saved = await run('apply')
  assert.equal(saved.blocked, false, JSON.stringify(saved))
  assert.deepEqual(saved.schedules.map(row => [row.source, row.state]), [
    ['enabled', 'active'], ['credit-held', 'active'], ['disabled', undefined],
  ])
  assert.deepEqual(await run('apply'), saved)
  assert.deepEqual(attempts, [idOf(regular), idOf(held)], 'Recover by reading the first commit and creating only the missing task')

  const sourceBinding = (await rehearsalSchedules()).find(row => row.id === idOf(held)).sourceBinding
  await client.call('harness/cron/add', {
    id: idOf(added), binding: sourceBinding, actor: owner, kind: 'prompt',
    args: { schedule: added.schedule.expr, timezone: 'UTC', prompt: added.payload.message },
  })
  assert.equal((await run('rollback-check')).blocked, true)
  const firstPause = await run('rollback-pause')
  assert.equal(firstPause.blocked, true, 'A new Harness task still needs the operator')
  assert.deepEqual(idsAndStates(await rehearsalSchedules()), new Map([
    [idOf(held), 'paused'], [idOf(regular), 'paused'], [idOf(added), 'active'],
  ]))
  await client.call('harness/cron/pause', { id: idOf(added) })
  const cleared = await run('rollback-check')
  assert.equal(cleared.blocked, false, JSON.stringify(cleared))
  assert.deepEqual(await run('rollback-pause'), cleared)
  assert.equal((await run('apply')).blocked, true, 'Retrying an old apply cannot reactivate paused schedules')

  // Return to the retained source fixture and check both sides of the handoff.
  openclawRunning = true
  assert.equal(await readFile(from, 'utf8'), original)
  assert.deepEqual(JSON.parse(await readFile(budgetHolds, 'utf8')), holds)
  const restarted = JSON.parse(await readFile(from, 'utf8')).jobs
  const harness = idsAndStates(await rehearsalSchedules())
  assert.deepEqual(restarted.filter(row => row.enabled).map(row => row.id), [regular.id])
  for (const job of restarted) assert.ok(!harness.has(idOf(job)) || harness.get(idOf(job)) === 'paused')
  console.log('OpenClaw cutover, interrupted apply and rollback conformance passed')
} finally {
  try {
    if (policy) {
      for (const row of await rehearsalSchedules()) await client.call('harness/cron/cancel', { id: row.id })
      await client.call('harness/tlon/configure', policy)
    }
  } finally {
    await client.close()
    server.close()
    await rm(directory, { recursive: true, force: true })
  }
}
