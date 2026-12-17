import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { capture, cutover, readSnapshot } from './openclaw-cutover.mjs'
import { idOf } from './import-openclaw-schedules.mjs'

const owner = '~lux', ship = '~zod'
const held = {
  id: 'task', enabled: false, name: 'Private title', description: '[Paused: credit budget] Digest', updatedAtMs: 42,
  schedule: { kind: 'cron', expr: '0 9 * * *', tz: 'UTC' }, delivery: { mode: 'announce', to: owner },
  payload: { kind: 'agentTurn', message: 'Private instructions' },
}
const manual = { ...held, id: 'manual', description: '' }

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'cutover-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const from = join(directory, 'jobs.json'), snapshot = join(directory, 'source.json')
  const jobs = [held, manual, { id: 'builtin', declarationKey: 'heartbeat:main' }]
  const holds = { task: { revision: 42, description: 'Digest' } }
  writeFileSync(from, JSON.stringify({ jobs, total: jobs.length, hasMore: false }))
  writeFileSync(join(directory, 'tlon-cron-budget-holds.json'), JSON.stringify({ version: 1, holds }))
  const settings = { ownerShip: owner, dmAllowlist: ['~nec'] }
  const prompts = { 'MEMORY.md': 'Private fact', 'SOUL.md': 'Private identity' }
  const scries = {
    'steward/v1/prompts/files': { [ship]: prompts, '~bus': { 'MEMORY.md': 'Other bot' } },
    'settings/desk/moltbot': { desk: { tlon: settings } }, 'chat/blocked': [], 'channels/v4/channels': {},
  }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.method ?? 'GET', 'GET')
    return Response.json(scries[url.slice('https://moon/~/scry/'.length, -5)])
  })
  const calls = []
  const policy = { enabled: true, owner, response: 'mentions', allowed: [], trusted: [], channels: [], dmGrants: [], channelGrants: [] }
  const client = {
    base: 'https://moon', cookie: 'private-cookie', ship: ship.slice(1),
    initialized: { _meta: { 'harness/cron': { capabilities: ['tool-limit'] } } },
    async call(method, params) {
      calls.push(method)
      switch (method) {
        case 'harness/tlon': return { ship, policy }
        case 'harness/memory/list': return { items: [], nextCursor: null }
        case 'harness/tlon/work': return { headConnected: true, records: [], next: null }
        case 'harness/cron': return []
        case 'harness/tlon/schedule-failure': return {}
        case 'harness/tlon/schedule-destination':
          assert.equal(params.open, false)
          return { binding: 'owner', ready: false }
        default: assert.fail(`Unexpected write or method ${method}`)
      }
    },
  }
  return { client, owner, from, snapshot, calls, settings, policy, prompts }
}

test('capture protects its inputs, freezes only this bot and never replaces a snapshot', async t => {
  const f = fixture(t)
  const metadata = await capture(f)
  assert.equal(metadata.tasks, 2)
  assert.equal(metadata.blocked, false)
  assert.equal(metadata.schedules[0].outcome, 'candidate')
  assert.deepEqual(f.calls, [])
  assert.equal(statSync(f.snapshot).mode & 0o777, 0o600)
  const text = readFileSync(f.snapshot, 'utf8')
  assert.doesNotMatch(text, /private-cookie|Other bot/)
  await assert.rejects(capture(f), { code: 'EEXIST' })
  f.prompts['MEMORY.md'] = 'The hand replaced this'
  const source = readSnapshot(f.snapshot)
  assert.equal(source.prompts['MEMORY.md'], 'Private fact')
  const plan = await cutover(f.client, source, owner, 'preflight')
  assert.equal(plan.blocked, false)
  assert.deepEqual(plan.schedules.map(row => [row.id, row.source, row.outcome]), [
    [idOf(held), 'credit-held', 'would import'], [idOf(manual), 'disabled', 'disabled'],
  ])
  assert.doesNotMatch(JSON.stringify(plan), /Private|Digest|~nec|cookie/)
  assert.equal((await cutover(f.client, source, owner, 'verify')).blocked, true)
})

test('capture keeps the source but flags a missing hold file before stopping OpenClaw', async t => {
  const f = fixture(t)
  rmSync(join(f.from, '..', 'tlon-cron-budget-holds.json'))
  const report = await capture(f)
  assert.equal(report.blocked, true)
  assert.equal(report.schedules[0].source, 'unverified hold')
  assert.equal(readSnapshot(f.snapshot).exported.jobs.length, 3)
})

test('a partial export or reused job ID stops capture before any ship read', async t => {
  const f = fixture(t)
  for (const change of [{ hasMore: true }, { offset: 1 }, { total: 4 }, { jobs: [held, held] }]) {
    writeFileSync(f.from, JSON.stringify({ jobs: [held], ...change }))
    await assert.rejects(capture(f), /complete cron export/)
  }
  assert.equal(fetch.mock.calls.length, 0)
})

test('a missing, stale, or unsupported credit hold blocks every write including grants and memory', async t => {
  const f = fixture(t)
  await capture(f)
  for (const change of [
    s => { s.holds = {} },
    s => { s.holds.task.revision++ },
    s => { s.exported.jobs[0].schedule.kind = 'every' },
    s => { s.exported.jobs[0].payload.toolsAllow = ['read'] },
    s => { delete s.prompts['MEMORY.md'] },
    s => { s.settings.dmAllowlist = ['~bus'] },
  ]) {
    const source = readSnapshot(f.snapshot)
    change(source)
    const result = await cutover(f.client, source, owner, 'apply')
    assert.equal(result.blocked, true)
  }
})

test('identity and approval drift cannot apply a different owner’s snapshot', async t => {
  const f = fixture(t)
  f.settings.pendingApprovals = '[{"id":"pending"}]'
  await capture(f)
  const source = readSnapshot(f.snapshot)
  await assert.rejects(cutover(f.client, source, '~bus', 'apply'), /owner/)
  await assert.rejects(cutover(f.client, { ...source, ship: '~bus' }, owner, 'apply'), /ship/)
  assert.deepEqual(f.calls, [])
  const result = await cutover(f.client, source, owner, 'apply')
  assert.equal(result.approvals.pending, 1)
  assert.equal(result.blocked, true)
  f.policy.owner = '~bus'
  await assert.rejects(cutover(f.client, source, owner, 'apply'), /owner mismatch/)
})

test('a forgotten fact prevents schedule activation even when the memory importer exits successfully', async t => {
  const f = fixture(t)
  f.policy.dmGrants = ['~nec']
  await capture(f)
  const call = f.client.call
  f.client.call = async (method, params) => {
    if (method === 'harness/memory/save') throw new Error('Memory changed; read its current revision before saving.')
    return call(method, params)
  }
  await assert.rejects(cutover(f.client, readSnapshot(f.snapshot), owner, 'apply'), /Memory import incomplete/)
})

test('rollback checks both the schedule and its run binding, including jobs outside the snapshot', async t => {
  const f = fixture(t)
  await capture(f)
  const source = readSnapshot(f.snapshot)
  const rows = [{ id: idOf(held), actor: owner, state: 'active', runSessionId: 'one' }, { id: 'new', actor: owner, state: 'active', runSessionId: 'two' }]
  const call = f.client.call
  let enabled = true
  f.client.call = async (method, params) => {
    if (method === 'harness/cron') return rows
    if (method === 'harness/cron/pause') {
      assert.equal(params.id, idOf(held))
      rows[0].state = 'paused'
      return rows[0]
    }
    if (method === 'harness/hand') return { enabled: params.status.binding === 'one' && enabled }
    return call(method, params)
  }
  const check = () => cutover(f.client, source, owner, 'rollback-check')
  assert.equal((await check()).blocked, true)
  assert.equal(rows[0].state, 'active')
  assert.equal((await cutover(f.client, source, owner, 'rollback-pause')).blocked, true)
  assert.deepEqual(rows.map(row => row.state), ['paused', 'active'])
  rows[1].state = 'paused'
  assert.equal((await check()).blocked, true)
  enabled = false
  assert.equal((await check()).blocked, false)
})

test('a live moon rejects preflight, apply and release, and an incomplete import cannot release a held moon', async t => {
  const f = fixture(t)
  await capture(f)
  const source = readSnapshot(f.snapshot)
  const call = f.client.call
  let cutoverHeld = false
  f.client.call = async (method, params) => method === 'harness/tlon'
    ? { ...await call(method, params), isMoon: true, cutoverHeld }
    : call(method, params)
  for (const action of ['preflight', 'apply', 'release']) {
    await assert.rejects(cutover(f.client, source, owner, action), /held Harness/)
  }
  cutoverHeld = true
  const result = await cutover(f.client, source, owner, 'release')
  assert.equal(result.cutoverHeld, true)
  assert.equal(result.blocked, true)
  assert.ok(result.issues.includes('Missing imported memory.'))
})
