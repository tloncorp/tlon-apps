// Capture while OpenClaw owns Steward's projections. Check the same inputs
// against the moon at cutover, even after Harness has replaced those lists.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { canonicalShip } from './people.mjs'
import { approvalSource, maxRules, merge, readSource } from './import-openclaw-approvals.mjs'
import { compare, factsOf, importMemory, listMemories } from './import-openclaw-memory.mjs'
import {
  budgetLabel, capacity, idOf, parseBudgetHolds, parseExport, parseThreadMap, plan, readBudgetHolds,
  run as importSchedules, tasksOf,
} from './import-openclaw-schedules.mjs'

const usage = 'Usage: node acp/openclaw-cutover.mjs capture|preflight|apply|verify|release|rollback-pause|rollback-check --owner ~owner --snapshot FILE [capture only: --from export.json [--budget-holds FILE] [--thread-map FILE]]'
const quiet = () => {}

function inputs(snapshot) {
  const { exported, holds, threads } = snapshot
  const tasks = tasksOf(exported)
  const ids = new Set(exported.jobs.map(job => job.id))
  if (exported.hasMore || exported.offset || exported.nextOffset != null ||
      (exported.total !== undefined && exported.total !== exported.jobs.length) ||
      ids.size !== exported.jobs.length || [...ids].some(id => typeof id !== 'string' || !id)) {
    throw new Error('Expected one complete cron export with distinct job IDs.')
  }
  if (tasks.some(job => typeof job.enabled !== 'boolean')) throw new Error('Missing or invalid task enabled flag.')
  const budgetHolds = parseBudgetHolds(JSON.stringify({ version: 1, holds }))
  if ([...budgetHolds.keys()].some(id => !ids.has(id))) throw new Error('Credit hold missing from the cron export. Recapture both files.')
  const threadMap = threads === undefined ? undefined : parseThreadMap(threads, tasks)
  return { exported, tasks, budgetHolds, threadMap }
}

export async function capture({ client, owner, from, budgetHolds, threadMap, snapshot }) {
  const ship = `~${client.ship}`
  const exported = parseExport(readFileSync(from, 'utf8'))
  const holds = Object.fromEntries(readBudgetHolds({ from, budgetHolds }) ?? [])
  const threads = threadMap && readFileSync(threadMap, 'utf8')
  const options = inputs({ exported, holds, threads })
  const prompts = (await readSource(client, 'steward/v1/prompts/files', "Steward's prompts"))[ship]
  const { settings, blocked, holdings } = await approvalSource(client)
  if (settings?.ownerShip && canonicalShip(settings.ownerShip) !== owner) throw new Error('OpenClaw owner mismatch.')
  const source = {
    version: 1, ship, owner, captured: new Date().toISOString(), exported, holds, threads,
    prompts: prompts ?? {}, settings: settings ?? {}, blocked, channels: [...await holdings()],
  }
  writeFileSync(snapshot, JSON.stringify(source), { flag: 'wx', mode: 0o600 })
  // Catch unsupported jobs before the operator takes OpenClaw offline.
  // Destination, authority and capacity on the actual moon need preflight.
  const now = new Date()
  const schedules = options.tasks.map(job => {
    const row = plan(job, { owner, now, limitTools: true, hold: options.budgetHolds.get(job.id), replacement: options.threadMap?.get(job.id) })
    return taskReport(options, { ...row, job }, row.disabled ? 'disabled' : row.refuse ? 'refused' : 'candidate')
  })
  const hasMemory = typeof prompts?.['MEMORY.md'] === 'string'
  const incomplete = !hasMemory || schedules.some(row => row.blocked) || schedules.filter(row => row.outcome === 'candidate').length > capacity
  return { ship, owner, captured: source.captured, tasks: schedules.length, hasMemory, schedules, blocked: incomplete }
}

export function readSnapshot(path) {
  const text = readFileSync(path, 'utf8')
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('Cannot parse the private cutover snapshot.')
  }
}

// Check the entire scheduler. An operator may have created new tasks in
// Harness during the migration, and a pause can leave a receipt outstanding.
async function rollback(client, tasks, owner, pause) {
  const ids = new Set(tasks.map(idOf))
  if (pause) {
    for (const row of await client.call('harness/cron')) {
      if (ids.has(row.id) && row.actor === owner && row.state === 'active') {
        await client.call('harness/cron/pause', { id: row.id })
      }
    }
  }
  const schedules = []
  for (const row of await client.call('harness/cron')) {
    const hand = await client.call('harness/hand', { status: { binding: row.runSessionId } })
    schedules.push({ id: row.id, fromExport: ids.has(row.id), state: row.state, bindingDisabled: hand?.enabled === false })
  }
  const blocked = schedules.some(row => row.state === 'active' || !row.bindingDisabled)
  return { schedules, blocked }
}

function taskReport(options, row, kind, prior, verify = false) {
  const { job } = row
  const creditHeld = !job.enabled && options.budgetHolds.has(job.id)
  const unverified = row.disabled && job.description?.startsWith(budgetLabel)
  const paused = row.disabled && !unverified
  const ready = kind === 'already there' && prior.state === 'active'
  const planned = !verify && (kind === 'would import' || kind === 'candidate')
  const ok = paused ? !prior : !row.unmapped && (ready || planned)
  return {
    index: options.exported.jobs.indexOf(job), id: idOf(job),
    source: creditHeld ? 'credit-held' : unverified ? 'unverified hold' : paused ? 'disabled' : 'enabled',
    outcome: kind, state: prior?.state, unmappedTools: row.unmapped?.length ?? 0,
    mayActAsOwner: row.import ? (row.import.args.toolLimit?.includes('tlon') ?? true) : false,
    notes: row.notes.length, blocked: !ok,
  }
}

async function inspect(client, source, status, options, verify) {
  const { owner, prompts, settings } = source
  const issues = []
  let memory
  if (typeof prompts['MEMORY.md'] !== 'string') {
    issues.push('No MEMORY.md in the source. Check the original workspace before proceeding.')
  } else {
    const { snapshot, facts } = factsOf(prompts['MEMORY.md'])
    const plan = compare(facts, snapshot, await listMemories(client))
    memory = { facts: facts.length, missing: plan.save.length, present: plan.same.length, changed: plan.changed.length }
    if (plan.refused.length || plan.changed.length) issues.push('Imported memory differs from this snapshot.')
    if (verify && plan.save.length) issues.push('Missing imported memory.')
  }

  const live = await approvalSource(client)
  if (!isDeepStrictEqual(live.settings ?? {}, settings)) issues.push('OpenClaw settings changed after capture.')
  if (!isDeepStrictEqual(new Set(live.blocked), new Set(source.blocked))) issues.push('Messenger block list changed after capture.')
  const held = await live.holdings()
  if (source.channels.some(nest => !held.has(nest))) issues.push('The bot no longer holds every channel it held at capture.')
  const merged = merge({ settings, blocked: live.blocked, held, status })
  const approvals = { pending: merged.dropped, missing: 0, present: 0, omitted: 0 }
  for (const { kind } of merged.items) {
    if (kind === 'add') approvals.missing++
    else if (kind === 'already there') approvals.present++
    else approvals.omitted++
  }
  if (approvals.pending || approvals.omitted || merged.rules > maxRules) issues.push('Review pending or unrepresentable approvals and channel rules.')
  if (verify && approvals.missing) issues.push('Missing grants or rules.')

  const schedules = []
  const code = await importSchedules({
    ...options, dryRun: true,
    // A one-time job can become due while held. Verify its original intent
    // against the active imported row without permitting a late creation.
    ...(verify && status.cutoverHeld && source.captured ? { now: new Date(source.captured) } : {}),
    onTask(row, kind, prior) {
      schedules.push(taskReport(options, row, kind, prior, verify))
    },
  })
  if (code || schedules.length !== options.tasks.length || schedules.some(row => row.blocked)) {
    issues.push('Review the schedule dry run for refusals, changed tasks, unmapped tools or unverified holds.')
  }
  const builtIns = source.exported.jobs.length - options.tasks.length
  return { report: { ship: source.ship, owner, captured: source.captured, memory, approvals, builtIns, schedules, issues, blocked: issues.length > 0 }, merged }
}

export async function cutover(client, source, owner, action) {
  if (source.version !== 1 || source.owner !== owner || source.ship !== `~${client.ship}`) throw new Error('Wrong snapshot version, ship or owner.')
  const status = await client.call('harness/tlon')
  if (status.ship !== source.ship || status.policy.owner !== owner) throw new Error('Harness ship or owner mismatch.')
  const options = { client, owner, ...inputs(source), limitTools: true, print: quiet }
  if (action === 'rollback-check' || action === 'rollback-pause') {
    return rollback(client, options.tasks, owner, action === 'rollback-pause')
  }
  if (!status.policy.enabled) throw new Error('Harness Tlon hand is disabled.')
  if ((action === 'release' || (status.isMoon && ['preflight', 'apply'].includes(action))) && status.cutoverHeld !== true) {
    throw new Error('Expected a held Harness installation. Check the runtime before proceeding.')
  }
  const { report, merged } = await inspect(client, source, status, options, action === 'verify' || action === 'release')
  report.cutoverHeld = status.cutoverHeld ?? null
  if (action === 'release' && !report.blocked) {
    const response = await fetch(client.base + '/spider/harness/json/hosted-cutover/json.json', {
      method: 'POST', headers: { cookie: client.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ release: true, owner }), redirect: 'error', signal: AbortSignal.timeout(30_000),
    })
    const result = response.ok && await response.json()
    if (result.status !== 200 || result.body?.held !== false || (await client.call('harness/tlon')).cutoverHeld !== false) {
      throw new Error('Cutover release unconfirmed. Check the hand before retrying.')
    }
    report.cutoverHeld = false
  }
  if (action !== 'apply' || report.blocked) return report

  // A change in authority invalidates the plan. Never merge the old approvals
  // over a concurrent edit. Schedules come last because creation enables them.
  if (report.approvals.missing) {
    await client.call('harness/tlon/configure', { ...merged.policy, expectedRevision: status.revision, expectedOwner: owner })
  }
  if (report.memory.missing) {
    const memory = source.prompts['MEMORY.md']
    const code = await importMemory({ client, memory, print: quiet })
    const { facts, snapshot } = factsOf(memory)
    // The standalone importer respects forgotten facts and can succeed
    // without saving them. Check again before activating scheduled work.
    if (code || compare(facts, snapshot, await listMemories(client)).same.length !== facts.length) {
      throw new Error('Memory import incomplete. Verify before retrying.')
    }
  }
  if (await importSchedules(options)) throw new Error('Schedule import stopped. Verify before retrying.')
  return cutover(client, source, owner, 'verify')
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(['owner', 'snapshot', 'from', 'budget-holds', 'thread-map'].map(key => [key, { type: 'string' }])),
  })
  const [action] = positionals
  const { snapshot, from, 'budget-holds': budgetHolds, 'thread-map': threadMap } = values
  const owner = values.owner && canonicalShip(values.owner)
  if (positionals.length !== 1 || !['capture', 'preflight', 'apply', 'verify', 'release', 'rollback-pause', 'rollback-check'].includes(action) ||
      !snapshot || !owner || (action === 'capture' ? !from : from || budgetHolds || threadMap)) throw new Error(usage)
  const { Client } = await import('../tests-js/lib/ship-client.mjs')
  const client = new Client()
  if (action === 'capture') {
    const report = await capture({ client, owner, from, budgetHolds, threadMap, snapshot })
    console.log(JSON.stringify(report, null, 2))
    if (report.blocked) process.exitCode = 1
    return
  }
  const source = readSnapshot(snapshot)
  await client.start()
  try {
    const report = await cutover(client, source, owner, action)
    console.log(JSON.stringify(report, null, 2))
    if (report.blocked) process.exitCode = 1
  } finally {
    await client.close()
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main().catch(error => {
  process.stderr.write(`${error.message}\n`)
  process.exitCode = 1
})
