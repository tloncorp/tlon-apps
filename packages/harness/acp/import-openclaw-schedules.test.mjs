import assert from 'node:assert/strict'
import test from 'node:test'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import {
  addressOf, capacity, daText, daValue, heldOffset, idOf, keptNext, lastRun, matches, nextRun, offsetOf, options, parentOf, parseBudgetHolds, parseCron, parseExport, parseThreadMap, plan, readBudgetHolds, resolve, run, sameAddress, stopOf, targetOf, tasksOf, timeOf,
} from './import-openclaw-schedules.mjs'

const script = fileURLToPath(new URL('./import-openclaw-schedules.mjs', import.meta.url))
const owner = '~sampel-palnet', other = '~wes', host = '~marzod'
const winter = new Date('2026-01-15T12:00:00Z'), summer = new Date('2026-07-15T12:00:00Z')
const nest = `chat/${host}/garden-club`

// Shaped like a job in `openclaw cron list --json --all`, with invented text.
function job({ payload, schedule, delivery, ...rest } = {}) {
  return {
    id: 'a1b2c3d4-0000-4000-8000-000000000001', agentId: 'main', name: 'weekday-digest', displayName: 'Weekday digest',
    enabled: true, createdAtMs: 1767225600000, updatedAtMs: 1767225600000, configRevision: 'r1', effectiveAgentId: 'main',
    schedule: { kind: 'cron', expr: '0 9 * * 1-5', tz: 'America/New_York', ...schedule },
    sessionTarget: 'isolated', wakeMode: 'now',
    payload: { kind: 'agentTurn', message: 'List the garden tasks due this week, shortest first.', timeoutSeconds: 600, ...payload },
    delivery: delivery === null ? undefined : { mode: 'announce', channel: 'tlon', to: `tlon:${owner}`, accountId: 'default', ...delivery },
    state: { nextRunAtMs: 1767268800000, lastRunStatus: 'ok', consecutiveErrors: 0 }, status: 'ok',
    ...rest,
  }
}
const planned = (overrides, options = {}) => plan(job(overrides), { owner, now: winter, ...options })

test('the export\'s jobs are read, without OpenClaw\'s three built-in kinds', () => {
  const jobs = [
    job({ declarationKey: 'heartbeat:main' }), job({ declarationKey: 'skill-collection-review:main' }),
    job({ declarationKey: 'memory-core:memory-dreaming-promotion' }), job({ declarationKey: 'heartbeat-task:water-plants' }),
    job({ declarationKey: 'garden-digest-v1' }), job(),
  ]
  assert.deepEqual(tasksOf({ jobs, total: 6, hasMore: false }), jobs.slice(3))
  assert.throws(() => tasksOf(jobs), /no jobs list/)
})

test('a task\'s id is a canonical @uv that every run derives alike, and differs between tasks', () => {
  const id = idOf(job())
  assert.match(id, /^0v[1-9a-v][0-9a-v]{0,4}(\.[0-9a-v]{5})*$/)
  assert.equal(idOf(job({ name: 'renamed', schedule: { expr: '0 10 * * *' } })), id, 'only the OpenClaw id decides it')
  assert.notEqual(idOf(job({ id: 'a1b2c3d4-0000-4000-8000-000000000002' })), id)
})

test('offsets on a fixed winter and summer day, whatever the machine\'s zone', () => {
  const zones = {
    'America/New_York': ['-05:00', '-04:00'], 'America/Los_Angeles': ['-08:00', '-07:00'], 'America/Chicago': ['-06:00', '-05:00'],
    'Asia/Kolkata': ['+05:30', '+05:30'], UTC: ['UTC', 'UTC'],
  }
  for (const [zone, [january, july]] of Object.entries(zones)) {
    assert.equal(offsetOf(zone, winter), january, `${zone} in winter`)
    assert.equal(offsetOf(zone, summer), july, `${zone} in summer`)
  }
  assert.equal(offsetOf('Europe/London', winter), 'UTC', 'a zone at UTC+0 is sent as UTC')
  assert.equal(offsetOf('Europe/London', summer), '+01:00')
  assert.equal(offsetOf('Africa/Abidjan', summer), 'UTC')
  assert.equal(offsetOf('Pacific/Kiritimati', winter), '+14:00')
  assert.throws(() => offsetOf('Mars/Olympus', winter), RangeError)
})

test('a cron task becomes a recurring prompt in its named zone, whatever the day of the import, with no run count', () => {
  const result = planned()
  assert.deepEqual(result.import, {
    id: idOf(job()), kind: 'prompt', destination: { address: `dm/${owner}`, parent: null },
    args: { schedule: '0 9 * * 1-5', timezone: 'America/New_York', prompt: 'List the garden tasks due this week, shortest first.' },
  })
  assert.equal(result.stop, 'runs until cancelled')
  assert.deepEqual(result.notes, [], 'no daylight-saving note')
  assert.equal(planned({}, { now: summer }).import.args.timezone, 'America/New_York')
  assert.equal(planned({ schedule: { tz: 'Asia/Kolkata' } }).import.args.timezone, 'Asia/Kolkata')
  const utc = planned({ schedule: { tz: 'UTC' } })
  assert.equal(utc.import.args.timezone, 'UTC')
  assert.deepEqual(utc.notes, [], 'no zone note for UTC')
})

test('an exported offset is sent as Harness spells it, a zero offset as UTC', () => {
  assert.equal(planned({ schedule: { tz: '+00:00' } }).import.args.timezone, 'UTC')
  assert.equal(planned({ schedule: { tz: '+05:30' } }).import.args.timezone, '+05:30')
  assert.equal(planned({ schedule: { tz: '-0400' } }).import.args.timezone, '-04:00')
})

test('--runs limits each recurring task to that many runs, and leaves a one-time task alone', () => {
  assert.equal(planned({}, { runs: 250 }).import.args.runs, '250')
  assert.ok(!('runs' in planned({ schedule: { kind: 'at', at: '2026-02-01T15:30:00.000Z' } }, { runs: 250 }).import.args))
})

test('a cron task with no zone is refused, never taken as UTC', () => {
  assert.deepEqual(planned({ schedule: { tz: undefined } }).refuse, 'no timezone in the export; recreate it by hand')
  assert.match(planned({ schedule: { tz: 'Mars/Olympus' } }).refuse, /unknown timezone Mars\/Olympus/)
})

test('a one-time task becomes a prompt at its time in UTC, if that is in the future and within ten years', () => {
  const at = '2026-02-01T15:30:00.000Z'
  assert.deepEqual(planned({ schedule: { kind: 'at', at, expr: undefined, tz: undefined } }).import.args, { at, prompt: job().payload.message })
  assert.equal(planned({ schedule: { kind: 'at', at: '2026-02-01T10:30:00-05:00', expr: undefined, tz: undefined } }).import.args.at, at)
  assert.match(planned({ schedule: { kind: 'at', at: '2026-01-15T11:59:00.000Z' } }).refuse, /its time, 2026-01-15 11:59 UTC, has passed/)
  assert.match(planned({ schedule: { kind: 'at', at: '2036-02-01T00:00:00.000Z' } }).refuse, /more than ten years away/)
  assert.match(planned({ schedule: { kind: 'at', at: 'tomorrow' } }).refuse, /unreadable time tomorrow/)
})

test('only enabled agent turns on a plain cron or one-time schedule are imported', () => {
  assert.deepEqual(planned({ enabled: false }).disabled, true)
  assert.equal(planned({ schedule: { kind: 'every', everyMs: 3_600_000, anchorMs: 0 } }).refuse, 'Harness has no interval schedules')
  assert.equal(planned({ schedule: { kind: 'on-exit' } }).refuse, 'Harness has no on-exit schedules')
  assert.equal(planned({ schedule: { kind: 'stream' } }).refuse, 'Harness has no stream schedules')
  assert.equal(planned({ payload: { kind: 'systemEvent', message: undefined, text: 'Check the greenhouse.' } }).refuse, 'a systemEvent task, not an agent turn')
  for (const kind of ['command', 'script', 'heartbeat']) assert.equal(planned({ payload: { kind } }).refuse, `a ${kind} task, not an agent turn`)
  assert.match(planned({ trigger: { script: 'exit 0' } }).refuse, /trigger script/)
})

test('a prompt must be 1 to 8,192 bytes', () => {
  assert.equal(planned({ payload: { message: '  ' } }).refuse, 'empty prompt')
  assert.equal(planned({ payload: { message: undefined } }).refuse, 'empty prompt')
  assert.ok(planned({ payload: { message: 'é'.repeat(4096) } }).import)
  assert.match(planned({ payload: { message: `${'é'.repeat(4096)}x` } }).refuse, /prompt of 8193 bytes; Harness takes at most 8192/)
})

test('tool lists: none or every tool imports, OpenClaw\'s default list imports with its size, and any other list needs an explicit choice', () => {
  assert.ok(planned().import, 'no list')
  assert.ok(planned({ payload: { toolsAllow: ['*'] } }).import, 'every tool')
  const defaults = planned({ payload: { toolsAllow: ['a', 'b'], toolsAllowIsDefault: true } })
  assert.ok(defaults.import)
  assert.ok(defaults.notes.includes('had OpenClaw\'s default list of 2 tools'))
  const limited = { payload: { toolsAllow: ['web_search', 'web_fetch', 'tlon'] } }
  assert.match(planned(limited).refuse, /^limited to 3 tools; .*--limit-tools.*--widen-tools/)
  for (const payload of [{ toolsAllow: [] }, { toolsAllow: [], toolsAllowIsDefault: true }]) {
    assert.match(planned({ payload }).refuse, /^limited to 0 tools/, 'an empty list allowed no tools, whatever its marker')
  }
  const widened = planned(limited, { widenTools: true })
  assert.ok(widened.import)
  assert.ok(!('toolsAllow' in widened.import.args), 'the tool list never reaches the head')
  assert.ok(widened.notes.includes('WARNING: was limited to 3 tools and now runs with its conversation\'s tools'))
  assert.ok(planned({ payload: { toolsAllow: [], toolsAllowIsDefault: true } }, { widenTools: true }).notes.includes('WARNING: was limited to 0 tools and now runs with its conversation\'s tools'))
})

test('a task in a hook session, or with outside content, is refused', () => {
  for (const sessionTarget of ['session:hook:webhook:orders', 'session:hook:gmail:inbox', 'Session:Hook:custom']) {
    assert.equal(planned({ sessionTarget, payload: { toolsAllow: ['*'] } }).refuse, 'runs in a hook session, whose prompt OpenClaw treats as untrusted outside content', sessionTarget)
  }
  assert.equal(planned({ payload: { externalContentSource: 'email' } }).refuse, 'its prompt is outside content from email, which OpenClaw treats as untrusted')
  assert.match(planned({ payload: { allowUnsafeExternalContent: true } }).refuse, /^allows unsafe outside content/)
  assert.ok(planned({ payload: { allowUnsafeExternalContent: false } }).import)
  assert.ok(planned({ sessionTarget: 'session:agent:main:tlon:direct:~sampel-palnet' }).import)
})

test('a task that posts nothing is imported silent in the owner\'s DM, with no flag', () => {
  for (const delivery of [{ mode: 'none', to: undefined, channel: undefined }, { mode: 'none', to: `tlon:${nest}`, threadId: `${owner}/170.141.184.507.774.836.402.186.419.052.111.462.400` }]) {
    for (const noneToOwnerDm of [false, true]) {
      const result = planned({ delivery }, { noneToOwnerDm })
      assert.deepEqual(result.import.destination, { address: `dm/${owner}`, parent: null })
      assert.equal(result.import.args.deliveryMode, 'none')
      assert.ok(result.notes.includes('runs without posting; failures go to the owner\'s DM'))
    }
  }
  assert.ok(!('deliveryMode' in planned().import.args), 'a task that posts sends no mode')
  assert.equal(planned({ payload: { kind: 'systemEvent', message: undefined, text: 'Check the greenhouse.' }, delivery: { mode: 'none' } }).refuse, 'a reminder that posts nowhere does nothing')
})

test('a task with no recorded destination is refused unless --none-to-owner-dm, which posts it to the owner\'s DM', () => {
  for (const delivery of [null, { to: undefined }]) {
    assert.match(planned({ delivery }).refuse, /^no destination in the export .*--none-to-owner-dm/)
    const result = planned({ delivery }, { noneToOwnerDm: true })
    assert.deepEqual(result.import.destination, { address: `dm/${owner}`, parent: null })
    assert.ok(!('deliveryMode' in result.import.args))
    assert.ok(result.notes.some((note) => note.endsWith('posts to the owner\'s DM')))
  }
})

test('destinations: the owner\'s DM or a channel, in every spelling the plugin writes or accepts', () => {
  const dm = { kind: 'dm', ship: owner }, channel = { kind: 'channel', nest }
  for (const to of [owner, 'sampel-palnet', `tlon:${owner}`, `dm/${owner}`, `dm:${owner}`, `tlon:dm/${owner}`, ' ~Sampel-Palnet ']) assert.deepEqual(targetOf(to), dm, to)
  for (const to of [nest, `tlon:${nest}`, `group:${nest}`, `room:${nest}`, `room:${host}/garden-club`, `group:${host.slice(1)}/garden-club`, `CHAT/~MARZOD/garden-club`]) assert.deepEqual(targetOf(to), channel, to)
  assert.deepEqual(targetOf(`tlon:heap/${host}/photos`), { kind: 'channel', nest: `heap/${host}/photos` })
  assert.deepEqual(targetOf(`diary/${host}/notes-2026`), { kind: 'channel', nest: `diary/${host}/notes-2026` })
  assert.deepEqual(targetOf(`notes/${host}/book`), { kind: 'notebook', nest: `notes/${host}/book` })
  assert.equal(targetOf('https://example.com/hook'), null)
  assert.deepEqual(planned({ delivery: { to: `tlon:${nest}` } }).import.destination, { address: nest, parent: null })
  assert.deepEqual(planned({ delivery: { to: owner } }).import.destination, { address: `dm/${owner}`, parent: null })
  assert.deepEqual(planned({ delivery: { to: `notes/${host}/book` } }).import.destination, { address: `notes/${host}/book`, parent: null })
  assert.equal(planned({ delivery: { to: `notes/${host}/book`, failureDestination: { mode: 'announce', channel: 'tlon', to: nest } } }).import.failureDestination, nest)
  assert.equal(planned({ delivery: { to: `notes/${host}/book`, failureDestination: { mode: 'announce', to: owner } } }).import.failureDestination, `dm/${owner}`)
})

test('another ship\'s DM, another transport, an unknown target and invalid failure destinations are refused', () => {
  assert.equal(planned({ delivery: { to: `tlon:${other}` } }).refuse, `a DM with ${other}, not the owner`)
  assert.equal(planned({ delivery: { to: `notes/${host}/book`, threadId: '1701411845000000' } }).refuse, `notes/${host}/book is a notebook and has no threads`)
  assert.equal(planned({ delivery: { channel: 'telegram', to: '12345' } }).refuse, 'delivers through telegram, not Tlon')
  assert.equal(planned({ delivery: { mode: 'webhook', to: 'https://example.com/hook' } }).refuse, 'delivery mode webhook has no Harness equivalent')
  assert.equal(planned({ delivery: { to: 'chat/not-a-ship!/x' } }).refuse, 'unrecognized destination chat/not-a-ship!/x')
  assert.match(planned({ delivery: { to: `notes/${host}/book`, failureDestination: { mode: 'announce', to: `notes/${host}/other` } } }).refuse, /is a notebook/)
  assert.match(planned({ delivery: { to: `notes/${host}/book`, failureDestination: { mode: 'webhook', to: 'https://example.com' } } }).refuse, /webhook/)
  assert.match(planned({ delivery: { to: `notes/${host}/book`, failureDestination: { mode: 'announce', to: other } } }).refuse, /not the owner/)
})

test('what Harness does not carry is reported without refusing', () => {
  const result = planned({
    schedule: { staggerMs: 30000 }, payload: { model: 'fixture/model-a' }, sessionTarget: 'session:agent:main:tlon:direct:~sampel-palnet',
    deleteAfterRun: true, wakeMode: 'next-heartbeat', pacing: { minIntervalMs: 1 }, failureAlert: { after: 2, mode: 'announce' },
    delivery: { accountId: 'second', failureDestination: { mode: 'announce', to: owner } },
  })
  assert.ok(result.import)
  assert.equal(result.import.failureDestination, `dm/${owner}`)
  for (const expected of [/stagger of 30000 ms/, /model fixture\/model-a/, /ran in a named session; a Harness run gets no transcript/, /deleted after its run/,
    /wake mode next-heartbeat/, /pacing/, /failure alert/, /account second/]) {
    assert.ok(result.notes.some((note) => expected.test(note)), String(expected))
  }
  assert.ok(!result.notes.some((note) => /failure destination is not carried/.test(note)))
  assert.ok(!planned({ failureAlert: false }).notes.some((note) => /failure alert/.test(note)))
})

test('the date a new task stops: never without a count, and its last run with --runs', () => {
  const limited = (overrides) => planned(overrides, { runs: 100 }).stop
  assert.equal(planned({ schedule: { expr: '0 9 * * *' } }).stop, 'runs until cancelled')
  assert.equal(limited({ schedule: { expr: '0 9 * * *' } }), 'ends after 100 runs, on 2026-04-24 13:00 UTC', 'in daylight time by then')
  assert.equal(limited({ schedule: { expr: '0 */3 * * *', tz: 'UTC' } }), 'ENDS WITHIN 30 DAYS: tell its owner. ends after 100 runs, on 2026-01-28 00:00 UTC')
  assert.equal(planned({ schedule: { expr: '0 0 30 2 *' } }).stop, 'never runs within four years, so Harness will refuse it')
  assert.equal(limited({ schedule: { expr: '0 0 30 2 *' } }), 'never runs within four years, so Harness will refuse it')
  const foreign = planned({ schedule: { expr: '0 9 * * MON' } })
  assert.ok(foreign.import, 'the head, not the import, decides an expression')
  assert.match(foreign.stop, /outside Harness's cron grammar/)
  const leap = lastRun(parseCron('0 12 29 2 *'), 'UTC', winter, 100)
  assert.deepEqual([leap.count, new Date(leap.at).toISOString()], [1, '2028-02-29T12:00:00.000Z'], 'the search ends four years on, as the head\'s does')
  assert.equal(limited({ schedule: { expr: '0 12 29 2 *', tz: 'UTC' } }), 'ends after 1 runs, on 2028-02-29 12:00 UTC')
  assert.equal(planned({ schedule: { expr: '0 0 1 1 *', tz: 'UTC' } }, { runs: 1_000_000 }).stop, 'runs for more than a hundred years')
})

test('the date an existing schedule stops comes from its next run and the runs it has left', () => {
  const row = { state: 'active', schedule: '0 9 * * *', timezone: '-05:00', next: '~2026.1.16..14.00.00', remaining: 31 }
  assert.equal(stopOf(row, winter), 'last of its 31 runs on 2026-02-15 14:00 UTC')
  assert.equal(stopOf({ ...row, remaining: 3 }, winter), 'ENDS WITHIN 30 DAYS: tell its owner. last of its 3 runs on 2026-01-18 14:00 UTC')
  assert.equal(stopOf({ ...row, state: 'complete', remaining: 0 }, winter), 'complete, with 0 runs left')
  assert.equal(stopOf({ state: 'active', schedule: '2026-03-01T15:00:00.000Z', timezone: 'UTC', next: '~2026.3.1..15.00.00', remaining: 1 }, winter), 'last of its 1 runs on 2026-03-01 15:00 UTC')
})

test('a schedule with no count runs until cancelled, and a stopped one has no run count', () => {
  const row = { state: 'active', schedule: '0 9 * * *', timezone: '-05:00', next: '~2026.1.16..14.00.00', remaining: null }
  assert.equal(stopOf(row, winter), 'runs until cancelled')
  assert.equal(stopOf({ ...row, state: 'cancelled' }, winter), 'cancelled')
  assert.equal(stopOf({ ...row, state: 'paused' }, winter), 'paused')
})

test('the cron copy matches the head: steps, ranges, lists, ORed days and weekdays 0 to 6', () => {
  const next = (expression, offset, after) => new Date(nextRun(parseCron(expression), offset, Date.parse(after))).toISOString()
  // 2026-01-15 is a Thursday.
  assert.equal(next('0 23 * * 5', '-06:00', '2026-01-15T12:00:00Z'), '2026-01-17T05:00:00.000Z')
  assert.equal(next('0 9 * * *', '-06:00', '2026-01-15T12:00:00Z'), '2026-01-15T15:00:00.000Z')
  assert.equal(next('30 0 * * *', '+05:30', '2026-01-15T12:00:00Z'), '2026-01-15T19:00:00.000Z')
  assert.equal(next('0 0 20 * 1', 'UTC', '2026-01-15T12:00:00Z'), '2026-01-19T00:00:00.000Z', 'day-of-month or weekday')
  assert.equal(next('5/20 * * * *', 'UTC', '2026-01-15T12:30:00Z'), '2026-01-15T12:45:00.000Z')
  assert.equal(next('0 8-10/2,15 * * *', 'UTC', '2026-01-15T10:00:00Z'), '2026-01-15T15:00:00.000Z')
  assert.equal(next('0 0 * * 0', 'UTC', '2026-01-15T12:00:00Z'), '2026-01-18T00:00:00.000Z')
  for (const bad of ['0 9 * * 7', '0 9 * *', '0 9 * * * *', '60 * * * *', '0 9 * JAN *', '*/0 * * * *', '0 9 L * *', `${'0,'.repeat(61)}0 * * * *`]) {
    assert.throws(() => parseCron(bad), Error, bad)
  }
})

test('a named zone\'s runs follow its changes as the head\'s +next-in-zone does', () => {
  const next = (expression, zone, after) => new Date(nextRun(parseCron(expression), zone, Date.parse(after))).toISOString()
  const york = 'America/New_York', sydney = 'Australia/Sydney'
  // New York in 2027: 02:00 EST becomes 03:00 EDT on March 14, and 02:00 EDT
  // becomes 01:00 EST on November 7.
  assert.equal(next('30 2 * * *', york, '2027-03-14T05:00:00Z'), '2027-03-14T07:00:00.000Z', 'a skipped time runs at the change')
  assert.equal(next('30 2 * * *', york, '2027-03-14T07:00:00Z'), '2027-03-15T06:30:00.000Z')
  assert.equal(next('30 1 * * *', york, '2027-11-07T04:00:00Z'), '2027-11-07T05:30:00.000Z', 'a repeated time runs at its first occurrence')
  assert.equal(next('30 1 * * *', york, '2027-11-07T05:30:00Z'), '2027-11-08T06:30:00.000Z', 'and never at its second')
  assert.equal(next('0 9 * * *', york, '2027-03-12T15:00:00Z'), '2027-03-13T14:00:00.000Z')
  assert.equal(next('0 9 * * *', york, '2027-03-13T15:00:00Z'), '2027-03-14T13:00:00.000Z')
  assert.equal(next('0 9 * * *', york, '2027-11-05T14:00:00Z'), '2027-11-06T13:00:00.000Z')
  assert.equal(next('0 9 * * *', york, '2027-11-06T14:00:00Z'), '2027-11-07T14:00:00.000Z')
  // Sydney in 2027: 03:00 AEDT becomes 02:00 AEST on April 4, and 02:00 AEST
  // becomes 03:00 AEDT on October 3.
  assert.equal(next('30 2 * * *', sydney, '2027-04-03T14:00:00Z'), '2027-04-03T15:30:00.000Z')
  assert.equal(next('30 2 * * *', sydney, '2027-04-03T15:30:00Z'), '2027-04-04T16:30:00.000Z')
  assert.equal(next('30 2 * * *', sydney, '2027-10-02T14:00:00Z'), '2027-10-02T16:00:00.000Z')
  assert.equal(next('30 2 * * *', sydney, '2027-10-02T16:00:00Z'), '2027-10-03T15:30:00.000Z')
  assert.equal(next('0 9 * * *', sydney, '2027-04-02T12:00:00Z'), '2027-04-02T22:00:00.000Z')
  assert.equal(next('0 9 * * *', sydney, '2027-04-02T23:00:00Z'), '2027-04-03T23:00:00.000Z')
  assert.equal(next('0 9 * * *', sydney, '2027-10-01T12:00:00Z'), '2027-10-01T23:00:00.000Z')
  assert.equal(next('0 9 * * *', sydney, '2027-10-01T23:00:00Z'), '2027-10-02T22:00:00.000Z')
  // Offsets that are not whole hours: Kolkata's, and Lord Howe's change of
  // 30 minutes, 02:00 to 02:30 on October 3, 2027.
  assert.equal(next('0 9 * * *', 'Asia/Kolkata', '2027-03-14T00:00:00Z'), '2027-03-14T03:30:00.000Z')
  assert.equal(next('15 2 * * *', 'Australia/Lord_Howe', '2027-10-02T12:00:00Z'), '2027-10-02T15:30:00.000Z')
  // UTC and a fixed offset keep their one calendar.
  assert.equal(next('30 1 * * *', 'UTC', '2027-11-07T04:00:00Z'), '2027-11-08T01:30:00.000Z')
  assert.equal(next('30 1 * * *', '-05:00', '2027-11-07T04:00:00Z'), '2027-11-07T06:30:00.000Z')
  let at = Date.parse('2027-03-12T15:00:00Z')
  const runs = Array.from({ length: 4 }, () => new Date(at = nextRun(parseCron('0 9 * * *'), york, at)).toISOString())
  assert.deepEqual(runs, ['2027-03-13T14:00:00.000Z', '2027-03-14T13:00:00.000Z', '2027-03-15T13:00:00.000Z', '2027-03-16T13:00:00.000Z'])
  const last = lastRun(parseCron('30 1 * * *'), york, new Date('2027-11-06T00:00:00Z'), 3)
  assert.deepEqual([last.count, new Date(last.at).toISOString()], [3, '2027-11-08T06:30:00.000Z'], 'the repeated hour counts once')
})

test('thread ids and Harness addresses name the same parent', () => {
  const ud = '170.141.184.507.774.836.402.186.419.052.111.462.400'
  assert.deepEqual(parentOf(`${owner}/${ud}`), { author: owner, id: 170141184507774836402186419052111462400n })
  assert.deepEqual(parentOf(ud.replaceAll('.', '')), { author: null, id: 170141184507774836402186419052111462400n })
  assert.equal(daValue('~2026.1.15..12.00.00'), 170141184507774836402186419052111462400n)
  assert.equal(new Date(timeOf('~2026.1.15..12.00.00..8000')).toISOString(), '2026-01-15T12:00:00.500Z')
  assert.equal(new Date(timeOf('~2026.1.15')).toISOString(), '2026-01-15T00:00:00.000Z')
  assert.deepEqual(addressOf(`dm/${owner}/${owner}/~2026.1.15..12.00.00`), { conversation: `dm/${owner}`, parent: { author: owner, id: 170141184507774836402186419052111462400n } })
  assert.deepEqual(addressOf(`${nest}/~2026.1.15..12.00.00`), { conversation: nest, parent: { author: null, id: 170141184507774836402186419052111462400n } })
  assert.deepEqual(addressOf(nest), { conversation: nest, parent: null })
  // Every millisecond survives the head's @da fraction, floor(ms * 2^64 / 1000).
  for (let ms = 0; ms < 1000; ms++) {
    const da = (((BigInt(ms) << 64n) / 1000n).toString(16).padStart(16, '0').match(/.{4}/g)).join('.').replace(/(\.0000)+$/, '')
    assert.equal(timeOf(`~2026.1.15..12.00.00${ms ? `..${da}` : ''}`), Date.parse('2026-01-15T12:00:00Z') + ms, String(ms))
  }
  assert.ok(planned({ sessionTarget: 'main' }).notes.includes('ran in the main session; a Harness run gets no transcript'))
})

// Each printed by a ship's `(scot %da …)` on the test ships' kernel.
test('a @da is printed as the ship prints it, its fraction exact', () => {
  const printed = {
    '170141184507774836403498187519575252720': '~2026.01.15..12.00.00..1234.5678.9abc.def0',
    '170141184507774836403498092445033863868': '~2026.01.15..12.00.00..1234.0000.5678.9abc',
    '170141184507774836411409791088966238208': '~2026.01.15..12.00.00..8000',
    '170141184507774836414565990017370423296': '~2026.01.15..12.00.00..abcd.1234',
    '170141184507774836402186419052111462401': '~2026.01.15..12.00.00..0000.0000.0000.0001',
    '170141184507774875066561997547331649536': '~2026.01.15..12.34.56',
    '170141184507774039502842434799481651200': '~2026.01.15',
    '170141184507774039512065806836336427008': '~2026.01.15..00.00.00..8000',
    '170141184507758305260251043868883025920': '~2026.01.05..03.04.05',
    '170141184475152167957503069145530368000': '~1970.01.01',
    '170141189149599558504268239576288460799': '~9999.12.31..23.59.59..ffff.ffff.ffff.ffff',
  }
  for (const [id, text] of Object.entries(printed)) {
    assert.equal(daText(BigInt(id)), text)
    assert.equal(daValue(text), BigInt(id))
  }
})

test('a thread task goes to the existing thread conversation, else to the thread\'s own address, unless --threads-to-parent', () => {
  const ud = '170.141.184.507.774.836.402.186.419.052.111.462.400', da = '~2026.01.15..12.00.00'
  const conversations = [
    { binding: 'b-dm', destination: `dm/${owner}` }, { binding: 'b-channel', destination: nest },
    { binding: 'b-dm-thread', destination: `dm/${owner}/${owner}/${da}` }, { binding: 'b-channel-thread', destination: `${nest}/${da}` },
  ]
  const dmThread = planned({ delivery: { to: `tlon:${owner}`, threadId: `${owner}/${ud}` } }).import.destination
  assert.equal(resolve(dmThread, conversations).binding, 'b-dm-thread')
  const channelThread = planned({ delivery: { to: `tlon:${nest}`, threadId: `${other}/${ud}` } }).import.destination
  assert.deepEqual(channelThread.parent, { author: null, id: 170141184507774836402186419052111462400n }, 'a channel thread address names no author')
  assert.equal(resolve(channelThread, conversations).binding, 'b-channel-thread')
  const later = { ...channelThread, parent: { author: null, id: 170141184507774836402186419052111462401n } }
  assert.deepEqual(resolve(later, conversations), { address: `${nest}/~2026.01.15..12.00.00..0000.0000.0000.0001`, notes: [] })
  assert.deepEqual(resolve(dmThread, conversations.slice(0, 2)), { address: `dm/${owner}/${owner}/${da}`, notes: [] })
  assert.deepEqual(resolve(later, conversations, { threadsToParent: true }), { binding: 'b-channel', address: nest, notes: ['posts to the conversation, not the thread'] })
  assert.deepEqual(resolve(dmThread, conversations.slice(1, 2), { threadsToParent: true }), { address: `dm/${owner}`, notes: ['posts to the conversation, not the thread'] })
  assert.equal(planned({ delivery: { threadId: 'not-an-id' } }).refuse, 'unreadable thread id not-an-id')
})

// A ship with these conversations and schedules; calls records what was sent.
// A stand-in head: it keeps schedules, answers an identical repeat with the
// row it holds, refuses a different one, and lets a test edit a row as
// harness/cron/edit does, keeping the id. Its harness/cron/edit checks the
// revision and, as the head does at its own time .now, refuses a keepNext
// edit whose next run would not be the row's pending run at its local date
// and time; like the head's, it keeps the first create's request, so a
// create after a move is refused.
// calls records what was sent.
// destinations are the Tlon hand's answers by address; an address it opens
// is ready from then on, with no recorded input.
const revisionOf = (row) => createHash('sha256').update(JSON.stringify(row)).digest('hex').slice(0, 16)
function ship({ schedules = [], failures = {}, conversations = [{ binding: 'b-dm', destination: `dm/${owner}` }, { binding: 'b-channel', destination: nest }], destinations = {}, policy = { enabled: true, owner }, headConnected = true, refuse = () => null, refuseEdit = () => null, silent = true, now = winter } = {}) {
  const calls = [], held = new Map(schedules.map((row) => [row.id, { row }])), heldFailures = { ...failures }, opened = new Set()
  let capable = silent
  const answers = { [`dm/${owner}`]: { binding: 'owner-dm' }, ...destinations }
  const addressOfBinding = (binding) =>
    conversations.find((row) => row.binding === binding)?.destination ?? Object.keys(answers).find((address) => answers[address].binding === binding)
  const pages = [conversations.slice(0, 1), conversations.slice(1)]
  const client = { call: async (method, params) => {
    calls.push({ method, params })
    if (method === 'harness/tlon') return { policy }
    if (method === 'harness/tlon/work') {
      const index = params.before === '' ? 0 : 1
      const records = pages[index].flatMap((row, n) => [
        { kind: 'input', current: false, binding: `stale-${n}`, destination: row.destination },
        { kind: 'input', current: true, ...row }, { kind: 'admission', destination: row.destination },
      ])
      return { records, next: index ? null : 'cursor', limit: 16, headConnected }
    }
    if (method === 'harness/tlon/schedule-destination') {
      const answer = answers[params.address] ?? (params.address.startsWith('notes/') ? (answers[params.address] = { binding: `notes-${params.address}` }) : { refuse: 'the bot cannot post there' })
      if (answer.refuse) return { refuse: answer.refuse }
      if (params.open) opened.add(answer.binding)
      return { binding: answer.binding, ready: opened.has(answer.binding) || conversations.some(({ binding }) => binding === answer.binding) }
    }
    if (method === 'harness/tlon/schedule-failure') {
      if (!params.id && !params.check) return { ...heldFailures }
      if (params.address && params.address.startsWith('notes/')) return { refuse: 'delivery.failureDestination cannot be a notes channel' }
      if (params.check) return { ok: true, address: params.address ?? null }
      if (params.address) heldFailures[params.id] = params.address
      else delete heldFailures[params.id]
      return { ok: true, id: params.id, address: params.address ?? null }
    }
    if (method === 'harness/cron') return [...held.values()].map(({ row }) => ({ ...row, revision: revisionOf(row) }))
    if (method === 'harness/cron/edit') {
      const { row } = held.get(params.id), refusal = refuseEdit(params), { args } = params
      if (refusal) throw new Error(refusal)
      if (params.revision !== revisionOf(row)) throw new Error('Schedule changed; list schedules again before editing')
      if (args.keepNext && nextRun(parseCron(args.schedule), args.timezone, now.getTime()) !== keptNext(row, args.timezone)) throw new Error('The next run would not keep its local date and time; edit again later')
      Object.assign(row, { schedule: args.schedule, timezone: args.timezone, prompt: args.prompt, remaining: args.runs ? Number(args.runs) : null, next: '~2026.7.17..13.00.00' })
      return { ...row, revision: revisionOf(row) }
    }
    if (method === 'harness/hand') return { binding: params.status.binding, hand: 'tlon', enabled: true }
    if (method === 'harness/cron/add') {
      const refusal = refuse(params), request = JSON.stringify(params)
      if (refusal) throw new Error(refusal)
      const prior = held.get(params.id)
      if (prior) {
        if (prior.request !== request) throw new Error('Schedule ID already belongs to a different request')
        return { ...prior.row }
      }
      if (held.size >= capacity) throw new Error('Schedule capacity reached; clear settled jobs in Settings')
      const { args } = params
      const row = {
        id: params.id, sourceBinding: params.binding, actor: params.actor, kind: params.kind, prompt: args.prompt,
        destination: addressOfBinding(params.binding),
        ...(args.toolLimit && { toolLimit: args.toolLimit }),
        schedule: args.schedule ?? args.at, timezone: args.timezone ?? 'UTC', next: '~2026.1.15..14.00.00', remaining: args.at ? 1 : args.runs ? Number(args.runs) : null, state: 'active',
        // A desk from before delivery modes ignores the argument and lists none.
        ...(capable ? { deliveryMode: args.deliveryMode ?? 'announce' } : {}),
      }
      held.set(params.id, { row, request })
      return { ...row }
    }
    throw new Error(`unexpected ${method}`)
  } }
  // What initialize answered; a desk that takes a delivery mode says silent.
  const advertise = () => { client.initialized = { _meta: { 'harness/cron': { version: 1, capabilities: ['prompt', 'reminder', 'tool-limit', ...(capable ? ['silent'] : [])] } } } }
  advertise()
  const upgrade = () => { capable = true; advertise() }
  const edit = (id, change) => Object.assign(held.get(id).row, change)
  return { client, calls, edit, upgrade, rows: () => [...held.values()].map(({ row }) => ({ ...row })) }
}
const exported = (jobs) => ({ jobs, total: jobs.length, offset: 0, limit: 200, hasMore: false, nextOffset: null, snapshotRevision: 's1', deliveryPreviews: {} })
async function importing(client, jobs, options = {}) {
  const lines = []
  const code = await run({ client, exported: exported(jobs), owner, now: winter, print: (line) => lines.push(line), ...options })
  return { code, output: lines.join('\n'), lines }
}

test('missing credit-held jobs stop preview and import before any ship calls', async () => {
  const budgetHolds = new Map(['missing-a', 'missing-b'].map(id => [id, { description: 'private' }]))
  for (const dryRun of [true, false]) {
    const head = ship()
    const { code, output } = await importing(head.client, [job()], { budgetHolds, dryRun })
    assert.equal(code, 1)
    assert.match(output, /missing-a.*missing-b/)
    assert.match(output, /openclaw cron list --json --all/)
    assert.doesNotMatch(output, /private/)
    assert.deepEqual(head.calls, [])
  }
})

test('a hold on an exported built-in does not block user schedules', async () => {
  const head = ship()
  const builtin = job({ id: 'heartbeat', declarationKey: 'heartbeat:main' })
  const budgetHolds = new Map([[builtin.id, { description: 'Heartbeat' }]])
  const { code } = await importing(head.client, [builtin, job()], { budgetHolds })
  assert.equal(code, 0)
  assert.equal(head.rows().length, 1)
})

test('a credit hold imports active while manual pauses on either side stay paused', async () => {
  const held = job({ enabled: false, description: '[Paused: credit budget] Garden', delivery: { mode: 'none' } })
  const budgetHolds = parseBudgetHolds(JSON.stringify({ version: 1, holds: { [held.id]: { description: 'Garden', revision: held.updatedAtMs } } }))
  const head = ship()
  const run = (options) => importing(head.client, [held, job({ id: 'manual', enabled: false })], { budgetHolds, ...options })
  assert.match((await run({ dryRun: true })).output, /would import 1/)
  assert.deepEqual(head.rows(), [])
  assert.match((await run()).lines.at(-1), /^imported 1, disabled 1, of 2 tasks\.$/)
  const [row] = head.rows()
  assert.equal(row.state, 'active')
  assert.equal(row.deliveryMode, 'none')
  head.edit(row.id, { state: 'paused' })
  assert.match((await run()).output, /already there, paused/)
  assert.equal(head.rows()[0].state, 'paused')
  assert.deepEqual(head.calls.map(({ method }) => method).filter(m => m.startsWith('harness/cron/')), ['harness/cron/add'])
})

test('credit hold discovery tolerates only a missing implicit file and respects an explicit path', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'schedule-holds-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const from = join(dir, 'export.json')
  const budgetHolds = join(dir, 'holds.json')
  assert.equal(readBudgetHolds({ from }), undefined)
  assert.throws(() => readBudgetHolds({ from, budgetHolds }), { code: 'ENOENT' })
  await writeFile(join(dir, 'tlon-cron-budget-holds.json'), 'bad')
  assert.throws(() => readBudgetHolds({ from }), /Invalid OpenClaw budget hold file/)
  await writeFile(budgetHolds, JSON.stringify({ version: 1, holds: {} }))
  assert.deepEqual(readBudgetHolds({ from, budgetHolds }), new Map())
})

test('only disabled jobs need a matching credit hold revision and description', async () => {
  const held = job({ enabled: false, description: '[Paused: credit budget]' })
  const hold = { revision: held.updatedAtMs, description: '' }
  const budgetHolds = new Map([[held.id, hold]])
  const head = ship()
  assert.match((await importing(head.client, [held])).output, /disabled, not imported.*--budget-holds/)
  for (const change of [{ updatedAtMs: 1 }, { description: 'manual' }, { schedule: { kind: 'at' } }]) {
    assert.match((await importing(head.client, [{ ...held, ...change }], { budgetHolds })).output, /refused: credit hold/)
  }
  assert.match(plan(held, { owner, now: winter, hold: { description: '' } }).refuse, /credit hold/)
  assert.match((await importing(head.client, [{ ...held, payload: { ...held.payload, toolsAllow: [] } }], { budgetHolds })).output, /limited to 0 tools/)
  assert.deepEqual(head.rows(), [])
  assert.match((await importing(head.client, [{ ...held, enabled: true }], { budgetHolds })).output, /imported 1/)
})

test('invalid budget hold files fail without printing private contents', () => {
  for (const text of ['private', '{}', '{"version":1,"holds":[]}', '{"version":1,"holds":{"private":{"revision":"1"}}}']) {
    assert.throws(() => parseBudgetHolds(text), { message: 'Invalid OpenClaw budget hold file; nothing was imported.' })
  }
})

test('an import creates each planned task in its conversation as the owner, and names every refusal', async () => {
  const jobs = [job(), job({ id: 'j2', name: 'channel', delivery: { to: `tlon:${nest}` } }), job({ id: 'j3', name: 'gone', delivery: { to: `chat/${host}/no-such-channel` } }),
    job({ id: 'j4', name: 'off', enabled: false }), job({ id: 'j5', name: 'beat', declarationKey: 'heartbeat:main' })]
  const { client, calls } = ship()
  const { code, output, lines } = await importing(client, jobs)
  assert.equal(code, 0)
  const adds = calls.filter(({ method }) => method === 'harness/cron/add').map(({ params }) => params)
  assert.deepEqual(adds.map(({ id, binding, actor, kind }) => [id, binding, actor, kind]), [[idOf(jobs[0]), 'b-dm', owner, 'prompt'], [idOf(jobs[1]), 'b-channel', owner, 'prompt']])
  assert.ok(calls.some(({ method, params }) => method === 'harness/tlon/work' && params.before === 'cursor'), 'every page of conversations is read')
  assert.match(lines[0], /^4 tasks from the export, 1 built-in OpenClaw jobs left out, 2 Tlon conversations with recorded input$/)
  assert.match(output, /- Weekday digest \| cron "0 9 \* \* 1-5" America\/New_York \| dm\/~sampel-palnet \| imported, next run 2026-01-15 14:00 UTC \| /)
  assert.match(output, new RegExp(`- Weekday digest \\| .* \\| chat/${host}/no-such-channel \\| refused: the bot cannot post there`))
  assert.match(output, /disabled, not imported/)
  assert.match(lines.at(-1), /^imported 2, refused 1, disabled 1, of 4 tasks\.$/)
  assert.ok(!output.includes(job().payload.message), 'prompts are not printed')
})

test('an owner DM with no input is previewed, opened on apply and reused on retry', async () => {
  const head = ship({ conversations: [] })
  const jobs = [job()]
  const preview = await importing(head.client, jobs, { dryRun: true })
  assert.match(preview.output, /would import/)
  assert.ok(head.calls.every(({ params }) => !params?.open))
  assert.match((await importing(head.client, jobs)).output, /imported 1/)
  assert.match((await importing(head.client, jobs)).output, /already there 1/)
  assert.equal(head.calls.filter(({ params }) => params?.open).length, 1)
})

// A thread no one has spoken in yet, in the owner's DM and in a channel.
const ud = '170.141.184.507.774.836.402.186.419.052.111.462.400'
const dmThread = `dm/${owner}/${owner}/~2026.01.15..12.00.00`, channelThread = `${nest}/~2026.01.15..12.00.00`
const threadJobs = () => [
  job({ id: 't1', displayName: 'dm thread', delivery: { to: `tlon:${owner}`, threadId: `${owner}/${ud}` } }),
  job({ id: 't2', displayName: 'channel thread', delivery: { to: `tlon:${nest}`, threadId: `${other}/${ud}` } }),
]
const checks = (calls) => calls.filter(({ method }) => method === 'harness/tlon/schedule-destination')

test('tool limits preserve empty lists, omit incomplete families and reject malformed input', () => {
  const limited = (toolsAllow, toolsAllowIsDefault) => planned({ payload: { toolsAllow, toolsAllowIsDefault } }, { limitTools: true })
  assert.deepEqual(limited([], true).import.args.toolLimit, [])
  assert.deepEqual(limited(['web_fetch', 'memory_get', 'read']).import.args.toolLimit, [])
  for (const result of [limited(undefined), limited(['*']), limited(['tlon'], true)]) {
    assert.equal(result.import.args.toolLimit, undefined)
  }
  for (const invalid of ['tlon', [1], [null]]) assert.match(limited(invalid).refuse, /invalid toolsAllow/)
  assert.equal(options(['--from', 'x', '--owner', owner, '--widen-tools', '--limit-tools']), null)
})

test('a limited task starts active, requires desk support and preserves subsequent edits', async () => {
  const task = job({ payload: { toolsAllow: ['read', 'tlon', 'web_search', 'web_fetch'] } })
  const apply = (head) => importing(head.client, [task], { limitTools: true })
  const unsupported = ship({ conversations: [] })
  unsupported.client.initialized._meta['harness/cron'].capabilities = []
  assert.match((await apply(unsupported)).output, /cannot limit schedule tools/)
  assert.deepEqual(checks(unsupported.calls), [])
  const head = ship()
  const result = await apply(head)
  assert.match(result.output, /imported, next run.*unmapped tools: read/)
  const [row] = head.rows()
  assert.deepEqual(row.toolLimit, ['tlon', 'web'])
  assert.equal(row.state, 'active')
  assert.match((await apply(head)).output, /already there 1/)
  head.edit(row.id, { toolLimit: [] })
  assert.equal((await apply(head)).code, 1)
  assert.deepEqual(head.rows()[0].toolLimit, [])
})

test('a thread map pins the exported parent and verifies the replacement in the same conversation', async () => {
  const jobs = threadJobs()
  const from = jobs[1].delivery.threadId
  const time = BigInt(ud.replaceAll('.', '')) + (1n << 64n)
  const to = String(time)
  const address = `${nest}/${daText(time)}`
  const parse = data => parseThreadMap(JSON.stringify(data), jobs)
  for (const invalid of [[], null, { missing: { from, to } }, { t2: { from: 'changed', to } }, { t2: { from, to: '123' } }]) {
    assert.throws(() => parse(invalid), /thread map/)
  }
  assert.equal(options(['--from', 'x', '--owner', owner, '--threads-to-parent', '--thread-map', 'y']), null)
  const threadMap = parse({ t2: { from, to } })
  const head = ship({ destinations: { [address]: { binding: 'new-parent' }, [dmThread]: { binding: 'dm-thread' } } })
  const apply = dryRun => importing(head.client, jobs, { dryRun, threadMap })
  assert.match((await apply(true)).output, /would import 2/)
  assert.deepEqual(checks(head.calls).map(({ params }) => [params.address, params.open]), [[dmThread, false], [address, false]])
  assert.equal((await apply(false)).code, 0)
  assert.deepEqual(head.rows().map(row => row.destination), [dmThread, address])
  assert.match((await apply(false)).output, /already there 2/)
  assert.equal(jobs[1].delivery.threadId, from)
  const missing = ship()
  assert.match((await importing(missing.client, [jobs[1]], { threadMap })).output, /refused/)
  assert.deepEqual(missing.rows(), [])
})

test('a thread with no conversation yet is checked without opening, then opened and imported, and a rerun finds it', async () => {
  const head = ship({ conversations: [], destinations: { [dmThread]: { binding: 'b-dm-thread' }, [channelThread]: { binding: 'b-channel-thread' } } })
  const preview = await importing(head.client, threadJobs(), { dryRun: true })
  assert.match(preview.output, new RegExp(`^- dm thread \\| .* \\| ${dmThread} \\| would import \\| .*opens the conversation for delivery`, 'm'))
  assert.match(preview.output, new RegExp(`^- channel thread \\| .* \\| ${channelThread} \\| would import`, 'm'))
  assert.deepEqual(checks(head.calls).map(({ params }) => [params.address, params.open]), [[dmThread, false], [channelThread, false]])
  const sent = head.calls.length
  const applied = await importing(head.client, threadJobs())
  assert.equal(applied.code, 0)
  const calls = head.calls.slice(sent), first = calls.findIndex(({ method }) => method === 'harness/cron/add')
  assert.deepEqual(checks(calls.slice(0, first)).map(({ params }) => [params.address, params.open]), [[dmThread, false], [channelThread, false], [dmThread, true]], 'every thread is checked before any create')
  assert.deepEqual(head.rows().map(({ sourceBinding, destination }) => [sourceBinding, destination]), [['b-dm-thread', dmThread], ['b-channel-thread', channelThread]])
  assert.match(applied.lines.at(-1), /^imported 2, of 2 tasks\.$/)
  const rerun = await importing(head.client, threadJobs())
  assert.equal(rerun.code, 0)
  assert.match(rerun.lines.at(-1), /^already there 2, of 2 tasks\.$/)
})

// OpenClaw sends a reply to a DM thread id with no author as one under the
// DM's other ship's message.
const bareId = '170141184507774836402186419052111462400'
const bareJob = () => job({ id: 'tb', displayName: 'bare dm thread', delivery: { to: `tlon:${owner}`, threadId: bareId } })

test('a thread id outside the dates a ship can name is unreadable', () => {
  assert.equal(parentOf('123'), null)
  assert.equal(parentOf('170141184475152167957503069145530367999'), null, 'just before 1970')
  assert.equal(parentOf('170141189149599558504268239576288460800'), null, 'just past 9999')
  assert.deepEqual(parentOf('170141189149599558504268239576288460799'), { author: null, id: 170141189149599558504268239576288460799n })
  assert.deepEqual(parentOf(`${owner}/${ud}`), { author: owner, id: 170141184507774836402186419052111462400n })
})

test('an export with an unreadable thread id refuses only that task and imports the rest', async () => {
  const jobs = [job({ id: 'ok', displayName: 'dm digest' }), job({ id: 'bad', displayName: 'odd thread', delivery: { to: `tlon:${owner}`, threadId: '123' } })]
  for (const dryRun of [true, false]) {
    const head = ship()
    const { code, output, lines } = await importing(head.client, jobs, { dryRun })
    assert.equal(code, 0)
    assert.match(output, dryRun ? /^- dm digest \| .* \| would import/m : /^- dm digest \| .* \| imported/m)
    assert.match(output, /^- odd thread \| .* \| refused: unreadable thread id 123 \| /m)
    assert.match(lines.at(-1), dryRun ? /^Dry run: would import 1, refused 1, of 2 tasks\.$/ : /^imported 1, refused 1, of 2 tasks\.$/)
    assert.ok(checks(head.calls).every(({ params }) => addressOf(params.address) && !params.address.includes('NaN')), 'no malformed address reaches the ship')
    assert.deepEqual(head.rows().map(({ sourceBinding }) => sourceBinding), dryRun ? [] : ['b-dm'])
  }
})

test('a DM thread id with no author names the same thread as one with the DM\'s other ship as author', () => {
  const bare = planned({ delivery: { to: `tlon:${owner}`, threadId: bareId } })
  const named = planned({ delivery: { to: `tlon:${owner}`, threadId: `${owner}/${ud}` } })
  assert.deepEqual(bare.import.destination, named.import.destination)
  assert.deepEqual(bare.import.destination.parent, { author: owner, id: BigInt(bareId) })
  assert.deepEqual(resolve(bare.import.destination, []), { address: dmThread, notes: [] })
  assert.equal(planned({ delivery: { to: `tlon:${owner}`, threadId: `${other}/${ud}` } }).import.destination.parent.author, other, 'an explicit author is kept')
})

test('a bare DM thread id selects the recorded conversation in that thread, after the ship checks it', async () => {
  const head = ship({
    conversations: [{ binding: 'b-dm', destination: `dm/${owner}` }, { binding: 'b-dm-thread', destination: dmThread }],
    destinations: { [dmThread]: { binding: 'b-dm-thread' } },
  })
  const { code, output } = await importing(head.client, [bareJob()])
  assert.equal(code, 0)
  assert.match(output, new RegExp(`^- bare dm thread \\| .* \\| ${dmThread} \\| imported`, 'm'))
  assert.deepEqual(checks(head.calls).map(({ params }) => [params.address, params.open]), [[dmThread, false]])
  assert.deepEqual(head.rows().map(({ sourceBinding }) => sourceBinding), ['b-dm-thread'])
})

test('a bare DM thread id on a bot with no conversation there is checked, then opened, like one with its author', async () => {
  const head = ship({ conversations: [], destinations: { [dmThread]: { binding: 'b-dm-thread' } } })
  const preview = await importing(head.client, [bareJob()], { dryRun: true })
  assert.match(preview.output, new RegExp(`^- bare dm thread \\| .* \\| ${dmThread} \\| would import \\| .*opens the conversation for delivery`, 'm'))
  assert.deepEqual(checks(head.calls).map(({ params }) => [params.address, params.open]), [[dmThread, false]])
  const applied = await importing(head.client, [bareJob()])
  assert.equal(applied.code, 0)
  assert.ok(checks(head.calls).some(({ params }) => params.address === dmThread && params.open), 'the thread is opened')
  assert.deepEqual(head.rows().map(({ sourceBinding, destination }) => [sourceBinding, destination]), [['b-dm-thread', dmThread]])
})

test('a bare DM thread id whose first message the ship lacks is refused with the reason, and --threads-to-parent posts it to the DM', async () => {
  const gone = `the first message of that thread is not in the DM with ${owner}; it may have been deleted`
  const refused = await importing(ship({ destinations: { [dmThread]: { refuse: gone } } }).client, [bareJob()])
  assert.match(refused.output, new RegExp(`^- bare dm thread \\| .* \\| refused: ${gone}; --threads-to-parent posts to its DM or channel instead`, 'm'))
  for (const conversations of [[{ binding: 'b-dm', destination: `dm/${owner}` }], [{ binding: 'b-dm', destination: `dm/${owner}` }, { binding: 'b-dm-thread', destination: dmThread }]]) {
    const head = ship({ conversations, destinations: { [dmThread]: { refuse: gone } } })
    const flat = await importing(head.client, [bareJob()], { threadsToParent: true })
    assert.equal(flat.code, 0)
    assert.match(flat.output, new RegExp(`^- bare dm thread \\| .* \\| dm/${owner} \\| imported, .*posts to the conversation, not the thread`, 'm'))
    assert.deepEqual(head.rows().map(({ sourceBinding }) => sourceBinding), ['b-dm'])
  }
})

test('a thread whose first message is gone is refused with the hint, even with a conversation there, and the rest go on; --threads-to-parent posts it to its DM or channel', async () => {
  const gone = `the first message of that thread is not in the DM with ${owner}; it may have been deleted`
  const lost = `the first message of that thread is not in ${nest}; it may have been deleted`
  const head = ship({
    conversations: [{ binding: 'b-dm', destination: `dm/${owner}` }, { binding: 'b-channel', destination: nest }, { binding: 'b-dm-thread', destination: dmThread }],
    destinations: { [dmThread]: { refuse: gone }, [channelThread]: { refuse: lost } },
  })
  for (const dryRun of [true, false]) {
    const { code, output } = await importing(head.client, [...threadJobs(), job()], { dryRun })
    assert.equal(code, 0)
    assert.match(output, new RegExp(`^- dm thread \\| .* \\| refused: ${gone}; --threads-to-parent posts to its DM or channel instead`, 'm'))
    assert.match(output, new RegExp(`^- channel thread \\| .* \\| refused: ${lost}; --threads-to-parent posts to its DM or channel instead`, 'm'))
    assert.match(output, dryRun ? /^- Weekday digest \| .* \| would import/m : /^- Weekday digest \| .* \| imported/m)
  }
  assert.ok(checks(head.calls).every(({ params }) => !params.open), 'nothing is opened')
  assert.deepEqual(head.rows().map(({ sourceBinding }) => sourceBinding), ['b-dm'])
  const sent = head.calls.length
  const flat = await importing(head.client, threadJobs(), { threadsToParent: true })
  assert.equal(flat.code, 0)
  assert.match(flat.output, new RegExp(`^- dm thread \\| .* \\| dm/${owner} \\| imported, .*posts to the conversation, not the thread`, 'm'), 'the thread\'s conversation gives way to the DM')
  assert.match(flat.output, new RegExp(`^- channel thread \\| .* \\| ${nest} \\| imported, .*posts to the conversation, not the thread`, 'm'))
  assert.deepEqual(checks(head.calls.slice(sent)).map(({ params }) => [params.address, params.open]), [[dmThread, false]], 'the thread is checked, its DM is not opened again')
  assert.deepEqual(head.rows().map(({ sourceBinding, destination }) => [sourceBinding, destination]).slice(1), [['b-dm', `dm/${owner}`], ['b-channel', nest]])
})

test('with --threads-to-parent, a thread refused for another reason stays refused', async () => {
  const off = `the bot's replies are off in ${nest}; turn them on in its Tlon settings`
  const head = ship({
    conversations: [{ binding: 'b-channel', destination: nest }, { binding: 'b-channel-thread', destination: channelThread }],
    destinations: { [channelThread]: { refuse: off } },
  })
  const { output } = await importing(head.client, threadJobs().slice(1), { threadsToParent: true, dryRun: true })
  assert.match(output, new RegExp(`^- channel thread \\| .* \\| refused: ${off} \\| `, 'm'))
})

test('an address names the same thread however a kernel prints its date', () => {
  const unpadded = `dm/${owner}/${owner}/~2026.1.15..12.00.00`
  assert.ok(sameAddress(unpadded, dmThread) && sameAddress(dmThread, unpadded))
  assert.ok(sameAddress(`${nest}/~2026.1.5..03.04.05..8000`, `${nest}/~2026.01.05..03.04.05..8000`))
  assert.ok(!sameAddress(`${nest}/~2026.1.15..12.00.00`, `${nest}/~2026.1.15..12.00.01`))
  assert.ok(!sameAddress(`dm/${owner}/${other}/~2026.1.15..12.00.00`, dmThread), 'a DM thread names its first message\'s author')
  assert.ok(!sameAddress(nest, channelThread) && !sameAddress(`dm/${owner}`, nest))
  const args = { schedule: '0 9 * * 1-5', timezone: '-05:00', prompt: 'p' }
  const row = { sourceBinding: 'b', kind: 'prompt', actor: owner, prompt: 'p', schedule: args.schedule, timezone: args.timezone, remaining: null }
  assert.ok(matches({ ...row, destination: unpadded }, { binding: 'b', address: dmThread, kind: 'prompt', args }, owner))
  assert.ok(matches({ ...row, destination: dmThread }, { binding: 'b', address: unpadded, kind: 'prompt', args }, owner))
})

test('a rerun over a schedule whose ship prints its thread\'s date unpadded finds it already there', async () => {
  const head = ship({ conversations: [], destinations: { [dmThread]: { binding: 'b-dm-thread' } } })
  assert.equal((await importing(head.client, threadJobs().slice(0, 1))).code, 0)
  const [made] = head.rows()
  head.edit(made.id, { destination: `dm/${owner}/${owner}/~2026.1.15..12.00.00` })
  const rerun = await importing(head.client, threadJobs().slice(0, 1))
  assert.equal(rerun.code, 0)
  assert.match(rerun.lines.at(-1), /^already there 1, of 1 tasks\.$/)
})

test('a dry run sends no create and says what is already there', async () => {
  const head = ship()
  await importing(head.client, [job()])
  const before = head.rows(), sent = head.calls.length
  const dry = await importing(head.client, [job(), job({ id: 'j2' })], { dryRun: true })
  assert.equal(dry.code, 0)
  assert.ok(!head.calls.slice(sent).some(({ method }) => method === 'harness/cron/add'))
  assert.deepEqual(head.rows(), before)
  assert.match(dry.output, /\| already there \| /)
  assert.match(dry.output, /\| would import/)
  assert.match(dry.lines.at(-1), /^Dry run: would import 1, already there 1, of 2 tasks\.$/)
})
test('a rerun finds its schedules in the listing, sends no create, and reports them as already there', async () => {
  const head = ship(), jobs = [job(), job({ id: 'j2', delivery: { to: nest } })]
  assert.equal((await importing(head.client, jobs)).code, 0)
  const made = head.rows()
  assert.equal(made.length, 2)
  const { code, output, lines } = await importing(head.client, jobs)
  assert.equal(code, 0)
  assert.deepEqual(head.rows(), made, 'the rerun creates and changes nothing')
  assert.equal(head.calls.filter(({ method }) => method === 'harness/cron/add').length, 2, 'only the first run creates')
  assert.match(output, /already there, next run 2026-01-15 14:00 UTC \| .*runs until cancelled$/m)
  assert.match(lines.at(-1), /^already there 2, of 2 tasks\.$/)
})

test('a schedule edited since its import is reported as differing, left alone, and exits 1', async () => {
  const head = ship()
  await importing(head.client, [job()])
  const [row] = head.rows()
  for (const change of [{ schedule: '0 17 * * 1-5' }, { prompt: 'Edited by the owner.' }, { timezone: '-06:00' }, { destination: nest, sourceBinding: 'b-channel' }]) {
    head.edit(row.id, { ...row, ...change })
    const edited = head.rows()
    for (const dryRun of [false, true]) {
      const { code, output } = await importing(head.client, [job()], { dryRun })
      assert.equal(code, 1, JSON.stringify(change))
      assert.match(output, /\| exists but differs \(edited since import\?\); left as it is/)
      assert.doesNotMatch(output, /already there/)
      assert.match(output, /\bexists but differs 1, of 1 tasks\.$/m)
    }
    assert.deepEqual(head.rows(), edited, 'nothing is changed')
  }
})

test('an existing schedule\'s line gives its own stop date, not a fresh hundred runs', async () => {
  const head = ship()
  await importing(head.client, [job({ schedule: { expr: '0 9 * * *' } })], { runs: 100 })
  const [row] = head.rows()
  head.edit(row.id, { next: '~2026.1.16..14.00.00', remaining: 3 })
  for (const dryRun of [false, true]) {
    const { output } = await importing(head.client, [job({ schedule: { expr: '0 9 * * *' } })], { dryRun, runs: 100 })
    assert.match(output, /already there.*[|;] ENDS WITHIN 30 DAYS: tell its owner\. last of its 3 runs on 2026-01-18 14:00 UTC$/m)
    assert.doesNotMatch(output, /hundredth/)
  }
})
test('tasks past the 64-schedule limit are refused by name; a repeated id needs no room', async () => {
  const jobs = ['first', 'second', 'kept'].map((name) => job({ id: name, displayName: name }))
  const held = Array.from({ length: capacity - 2 }, (_, index) => ({ id: `0v${index + 1}` }))
  const head = ship({ schedules: held })
  await importing(head.client, [jobs[2]])
  const { output } = await importing(head.client, jobs)
  assert.equal(head.rows().length, capacity)
  assert.match(output, /^- first .*\| imported/m)
  assert.match(output, /^- second .*\| refused: would pass Harness's limit of 64 schedules/m)
  assert.match(output, /^- kept .*\| already there/m)
})

test('capacity counts only the creates that succeed', async () => {
  const jobs = ['broken', 'good'].map((name) => job({ id: name, displayName: name }))
  const head = ship({ schedules: Array.from({ length: capacity - 1 }, (_, index) => ({ id: `0v${index + 1}` })), refuse: ({ id }) => id === idOf(jobs[0]) ? 'Invalid schedule request' : null })
  const { code, output } = await importing(head.client, jobs)
  assert.equal(code, 1)
  assert.match(output, /^- broken .*\| failed: Invalid schedule request/m)
  assert.match(output, /^- good .*\| imported/m)
})
test('a create the head refuses is reported, the rest go on, and the exit code is 1', async () => {
  const jobs = [job({ id: 'j1' }), job({ id: 'j2' })]
  const { client } = ship({ refuse: ({ id }) => id === idOf(jobs[0]) ? 'Schedule ID already belongs to a different request' : null })
  const { code, output } = await importing(client, jobs)
  assert.equal(code, 1)
  assert.match(output, /failed: Schedule ID already belongs to a different request/)
  assert.match(output, /imported, next run/)
})

test('nothing is imported when the hand is not the owner\'s or the adapter is disconnected', async () => {
  for (const policy of [{ enabled: true, owner: other }, { enabled: false, owner }, { enabled: true, owner: null }]) {
    const { client, calls } = ship({ policy })
    const { code, output } = await importing(client, [job()])
    assert.equal(code, 1)
    assert.match(output, /^Refused: the Tlon hand is .*Nothing was imported\.$/)
    assert.ok(!calls.some(({ method }) => method === 'harness/cron/add'))
  }
  await assert.rejects(importing(ship({ headConnected: false }).client, [job()]), /not connected to the Harness head/)
})

test('a rerun without --runs over a task imported earlier with a count says so, sends nothing for it, and is not a failure', async () => {
  const head = ship(), jobs = [job(), job({ id: 'j2', delivery: { to: nest }, schedule: { kind: 'at', at: '2026-02-01T15:30:00.000Z' } })]
  await importing(head.client, jobs, { runs: 100 })
  const made = head.rows(), sent = head.calls.filter(({ method }) => method === 'harness/cron/add').length
  for (const dryRun of [false, true]) {
    const { code, output } = await importing(head.client, jobs, { dryRun })
    assert.equal(code, 0)
    assert.match(output, /^- Weekday digest .*\| exists with a run limit \(imported earlier\); left as it is \| .*last of its 100 runs on 2026-06-03 13:00 UTC$/m)
    assert.match(output, new RegExp(`chat/${host}/garden-club \\| already there`), 'a one-time task has no count to differ by')
  }
  assert.equal(head.calls.filter(({ method }) => method === 'harness/cron/add').length, sent, 'no create is sent')
  assert.deepEqual(head.rows(), made)
})

test('a rerun without --runs over a task imported with a count and edited since sends nothing and differs, as its dry run says', async () => {
  const head = ship()
  await importing(head.client, [job()], { runs: 100 })
  const [row] = head.rows()
  head.edit(row.id, { prompt: 'Edited by the owner.' })
  const edited = head.rows(), sent = head.calls.filter(({ method }) => method === 'harness/cron/add').length
  for (const dryRun of [false, true]) {
    const { code, output } = await importing(head.client, [job()], { dryRun })
    assert.equal(code, 1, `dry run ${dryRun}`)
    assert.match(output, /^- Weekday digest .*\| exists but differs \(edited since import\?\); left as it is \| .*last of its 100 runs on 2026-06-03 13:00 UTC$/m)
    assert.match(output, /\bexists but differs 1, of 1 tasks\.$/m)
  }
  assert.equal(head.calls.filter(({ method }) => method === 'harness/cron/add').length, sent, 'no create is sent')
  assert.deepEqual(head.rows(), edited, 'nothing is changed')
})

test('under --runs, a schedule edited to no count or to more runs differs, and one with runs used up is already there', async () => {
  const head = ship()
  await importing(head.client, [job()], { runs: 100 })
  const [row] = head.rows()
  for (const remaining of [null, 250]) {
    head.edit(row.id, { remaining })
    for (const dryRun of [false, true]) {
      const { code, output } = await importing(head.client, [job()], { dryRun, runs: 100 })
      assert.equal(code, 1, `remaining ${remaining}`)
      assert.match(output, /\| exists but differs \(edited since import\?\); left as it is/)
      assert.doesNotMatch(output, /already there/)
    }
    assert.equal(head.rows()[0].remaining, remaining, 'nothing is changed')
  }
  head.edit(row.id, { remaining: 40 })
  for (const dryRun of [false, true]) {
    const { code, output } = await importing(head.client, [job()], { dryRun, runs: 100 })
    assert.equal(code, 0)
    assert.match(output, /\| already there/)
  }
})

// A schedule an earlier import made, when it sent the zone's offset on the day,
// with the next run it holds on the morning of `winter`.
const earlier = (overrides, row) => ({
  id: idOf(job(overrides)), sourceBinding: 'b-dm', destination: `dm/${owner}`, kind: 'prompt', actor: owner, prompt: job().payload.message,
  schedule: '0 9 * * 1-5', timezone: '-05:00', next: '~2026.1.15..14.00.00', remaining: null, state: 'active', ...row,
})
const sentTo = (calls, method) => calls.filter((call) => call.method === method).map(({ params }) => params)

test('a rerun over a task an earlier import made at one of its zone\'s offsets says so, changes nothing and exits 0', async () => {
  const london = { id: 'j3', schedule: { tz: 'Europe/London' } }
  const schedules = [earlier({ id: 'j1' }, { timezone: '-05:00' }), earlier({ id: 'j2' }, { timezone: '-04:00' }), earlier(london, { timezone: 'UTC' })]
  const head = ship({ schedules }), before = head.rows()
  // Each offset is read from a day in the other season too.
  for (const now of [winter, summer]) {
    for (const dryRun of [false, true]) {
      const { code, output, lines } = await importing(head.client, [job({ id: 'j1' }), job({ id: 'j2' }), job(london)], { now, dryRun })
      assert.equal(code, 0)
      assert.match(output, /\| exists at the fixed offset -05:00; --rezone moves it to America\/New_York \| runs until cancelled$/m)
      assert.match(output, /\| exists at the fixed offset -04:00; --rezone moves it to America\/New_York \| /)
      assert.match(output, /\| exists at the fixed offset UTC; --rezone moves it to Europe\/London \| /)
      assert.match(lines.at(-1), /^(Dry run: )?exists at the fixed offset 3, of 3 tasks\.$/)
    }
  }
  assert.deepEqual(sentTo(head.calls, 'harness/cron/add'), [])
  assert.deepEqual(sentTo(head.calls, 'harness/cron/edit'), [])
  assert.deepEqual(head.rows(), before)
})

test('--rezone moves an active one to its zone, keeping its runs left, and leaves a stopped one', async () => {
  const schedules = [
    earlier({ id: 'j1' }), earlier({ id: 'j2' }, { timezone: '-04:00', next: '~2026.1.15..13.00.00', remaining: 40 }), earlier({ id: 'j3' }, { state: 'complete', remaining: 0 }),
    earlier({ id: 'j4' }, { state: 'cancelled' }), earlier({ id: 'j5' }, { state: 'paused', remaining: 5 }),
  ]
  const jobs = ['j1', 'j2', 'j3', 'j4', 'j5'].map((id) => job({ id, displayName: id }))
  const head = ship({ schedules }), before = head.rows()
  const plain = await importing(head.client, jobs, { dryRun: true })
  assert.match(plain.output, /^- j1 .*\| exists at the fixed offset -05:00; --rezone moves it to America\/New_York \| /m)
  for (const [id, state] of [['j3', 'complete'], ['j4', 'cancelled'], ['j5', 'paused']]) {
    assert.match(plain.output, new RegExp(`^- ${id} .*\\| exists at the fixed offset -05:00; it is ${state}, so --rezone would not move it \\| `, 'm'))
  }
  const dry = await importing(head.client, jobs, { dryRun: true, rezone: true })
  assert.equal(dry.code, 0)
  assert.match(dry.output, /^- j1 .*\| would move to America\/New_York \| /m)
  assert.deepEqual(head.rows(), before, 'a dry run moves nothing')
  assert.deepEqual(sentTo(head.calls, 'harness/cron/edit'), [])
  const listed = new Map((await head.client.call('harness/cron')).map((row) => [row.id, row]))
  const { code, output, lines } = await importing(head.client, jobs, { rezone: true })
  assert.equal(code, 0)
  const { schedule, prompt } = planned({ id: 'j1' }).import.args
  assert.deepEqual(sentTo(head.calls, 'harness/cron/edit'), [
    { id: idOf(jobs[0]), revision: listed.get(idOf(jobs[0])).revision, args: { schedule, timezone: 'America/New_York', prompt, keepNext: true } },
    { id: idOf(jobs[1]), revision: listed.get(idOf(jobs[1])).revision, args: { schedule, timezone: 'America/New_York', prompt, runs: '40', keepNext: true } },
  ])
  assert.match(output, /^- j1 .*\| moved to America\/New_York, next run 2026-07-17 13:00 UTC \| runs until cancelled$/m)
  assert.match(output, /^- j2 .*\| moved to America\/New_York, next run 2026-07-17 13:00 UTC \| last of its 40 runs on /m)
  assert.match(output, /^- j3 .*\| holds the fixed offset -05:00; not moved because it is complete \| /m)
  assert.match(output, /^- j4 .*\| holds the fixed offset -05:00; not moved because it is cancelled \| /m)
  assert.match(output, /^- j5 .*\| holds the fixed offset -05:00; not moved because it is paused \| /m)
  assert.match(lines.at(-1), /^moved 2, holds the fixed offset 3, of 5 tasks\.$/)
  assert.deepEqual(head.rows().slice(2), before.slice(2), 'a stopped schedule is not edited')
  for (const rezone of [false, true]) {
    const again = await importing(head.client, jobs.slice(0, 2), { rezone })
    assert.equal(again.code, 0)
    assert.match(again.lines.at(-1), /^already there 1, exists with a run limit 1, of 2 tasks\.$/, 'the counted one was imported with a count')
  }
  assert.deepEqual(sentTo(head.calls, 'harness/cron/add'), [], 'a moved schedule is never created again, which the head would refuse')
  assert.equal(sentTo(head.calls, 'harness/cron/edit').length, 2)
})

test('a dry run of a move dates a counted schedule\'s runs left from now in the new zone', async () => {
  // Thursday, July 1, 2027, before 09:00 in New York.
  const now = new Date('2027-07-01T12:30:00Z'), weekly = { schedule: { expr: '0 9 * * 4' } }
  const head = ship({ schedules: [earlier(weekly, { schedule: '0 9 * * 4', next: '~2027.7.1..14.00.00', remaining: 6 })] })
  const { code, output } = await importing(head.client, [job(weekly)], { now, dryRun: true, rezone: true })
  assert.equal(code, 0)
  assert.match(output, /\| would move to America\/New_York \| last of its 6 runs on 2027-08-05 13:00 UTC$/m)
  assert.doesNotMatch(output, /ENDS WITHIN 30 DAYS/)
  const unlimited = ship({ schedules: [earlier(weekly, { schedule: '0 9 * * 4', next: '~2027.7.1..14.00.00' })] })
  assert.match((await importing(unlimited.client, [job(weekly)], { now, dryRun: true, rezone: true })).output, /\| would move to America\/New_York \| runs until cancelled$/m)
})

// A daily 09:00 schedule an earlier import made at -05:00, which runs at
// 14:00Z in July; New York's 09:00 is 13:00Z then.
const daily = { schedule: { expr: '0 9 * * *' } }
const atOffset = (row) => earlier(daily, { schedule: '0 9 * * *', next: '~2027.7.1..14.00.00', ...row })

test('--rezone does not move a schedule whose next run would not keep its local time, and says when to run again', async () => {
  // After 09:00 in New York and before 09:00 at -05:00: the zone's next
  // 09:00 is tomorrow's, which would skip today's run, so it waits for it.
  const now = new Date('2027-07-01T13:30:00Z')
  const head = ship({ schedules: [atOffset()], now }), before = head.rows()
  for (const dryRun of [true, false]) {
    const { code, output, lines } = await importing(head.client, [job(daily)], { now, dryRun, rezone: true })
    assert.equal(code, 0)
    assert.match(output, /\| holds the fixed offset -05:00; not moved because its next run would not keep its local date and time; run again after 2027-07-01 14:00 UTC \| /)
    assert.match(lines.at(-1), /^(Dry run: )?holds the fixed offset 1, of 1 tasks\.$/)
  }
  assert.deepEqual(sentTo(head.calls, 'harness/cron/edit'), [])
  assert.deepEqual(head.rows(), before)
})

test('--rezone moves a schedule before its zone\'s run time, with keepNext and its runs left', async () => {
  const now = new Date('2027-07-01T12:30:00Z')
  const head = ship({ schedules: [atOffset({ remaining: 3 })], now })
  const listed = (await head.client.call('harness/cron'))[0]
  const { code, output } = await importing(head.client, [job(daily)], { now, rezone: true })
  assert.equal(code, 0)
  assert.match(output, /\| moved to America\/New_York, next run /)
  assert.deepEqual(sentTo(head.calls, 'harness/cron/edit'), [
    { id: idOf(job(daily)), revision: listed.revision, args: { schedule: '0 9 * * *', timezone: 'America/New_York', prompt: job().payload.message, runs: '3', keepNext: true } },
  ])
})

test('a move the head refuses because its run came first is reported as failed and exits 1', async () => {
  // Checked at 12:30Z, applied by the head at 13:30Z.
  const head = ship({ schedules: [atOffset()], now: new Date('2027-07-01T13:30:00Z') }), before = head.rows()
  const { code, output } = await importing(head.client, [job(daily)], { now: new Date('2027-07-01T12:30:00Z'), rezone: true })
  assert.equal(code, 1)
  assert.match(output, /\| failed: The next run would not keep its local date and time; edit again later \| /)
  assert.equal(sentTo(head.calls, 'harness/cron/edit').length, 1)
  assert.deepEqual(head.rows(), before)
})

// A daily 09:00 schedule at +11:00 that has run on July 2 at 09:00 on its
// clock, 22:00Z on July 1; Sydney, at +10:00, runs its 09:00 at 23:00Z.
const sydney = { schedule: { expr: '0 9 * * *', tz: 'Australia/Sydney' } }
const ranAhead = earlier(sydney, { schedule: '0 9 * * *', timezone: '+11:00', next: '~2027.7.2..22.00.00' })

test('--rezone does not move a schedule whose zone would run its last slot again, and waits for the zone\'s run', async () => {
  // Sydney's next 09:00 is July 2's, which the schedule has run.
  const now = new Date('2027-07-01T22:30:00Z')
  const head = ship({ schedules: [ranAhead], now }), before = head.rows()
  for (const dryRun of [true, false]) {
    const { code, output } = await importing(head.client, [job(sydney)], { now, dryRun, rezone: true })
    assert.equal(code, 0)
    assert.match(output, /\| holds the fixed offset \+11:00; not moved because its next run would not keep its local date and time; run again after 2027-07-01 23:00 UTC \| /)
  }
  assert.deepEqual(sentTo(head.calls, 'harness/cron/edit'), [])
  assert.deepEqual(head.rows(), before)
  const later = new Date('2027-07-01T23:30:00Z')
  const moving = ship({ schedules: [ranAhead], now: later })
  const { code, output } = await importing(moving.client, [job(sydney)], { now: later, rezone: true })
  assert.equal(code, 0)
  assert.match(output, /\| moved to Australia\/Sydney, next run /)
  assert.equal(sentTo(moving.calls, 'harness/cron/edit').length, 1)
})

test('a move the head refuses is reported with its message and exits 1', async () => {
  const head = ship({ schedules: [earlier({ id: 'j1' })], refuseEdit: () => 'Work or delivery is still pending; edit after it settles' }), before = head.rows()
  const { code, output } = await importing(head.client, [job({ id: 'j1' })], { rezone: true })
  assert.equal(code, 1)
  assert.match(output, /\| failed: Work or delivery is still pending; edit after it settles \| /)
  assert.deepEqual(head.rows(), before)
})

test('a row at an offset its zone never has, or that differs otherwise, differs and is not moved', async () => {
  for (const row of [{ timezone: '-06:00' }, { prompt: 'Edited by the owner.' }, { schedule: '0 17 * * 1-5' }]) {
    assert.equal(heldOffset(earlier({}, row), { ...planned().import, binding: 'b-dm', address: `dm/${owner}` }, owner, winter), false, JSON.stringify(row))
    const head = ship({ schedules: [earlier({}, row)] })
    for (const dryRun of [false, true]) {
      const { code, output } = await importing(head.client, [job()], { dryRun, rezone: true })
      assert.equal(code, 1)
      assert.match(output, /\| exists but differs \(edited since import\?\); left as it is/)
    }
    assert.deepEqual(sentTo(head.calls, 'harness/cron/edit'), [])
  }
  assert.equal(heldOffset(earlier({}, {}), { ...planned().import, binding: 'b-dm', address: `dm/${owner}` }, owner, winter), true)
})

test('under --runs, a held offset with no count differs and is not moved', async () => {
  const counted = { ...planned({}, { runs: 100 }).import, binding: 'b-dm', address: `dm/${owner}` }
  assert.equal(heldOffset(earlier({}, { remaining: null }), counted, owner, winter), false)
  const head = ship({ schedules: [earlier({}, { remaining: null })] })
  for (const dryRun of [false, true]) {
    const { code, output } = await importing(head.client, [job()], { dryRun, runs: 100, rezone: true })
    assert.equal(code, 1)
    assert.match(output, /\| exists but differs \(edited since import\?\); left as it is/)
  }
  assert.deepEqual(sentTo(head.calls, 'harness/cron/edit'), [])
})

test('a desk that refuses a recurring create without a count gets a hint to rerun with --runs, or to update for a named zone', async () => {
  const old = 'Require an authorized actor and prompt 1..4096 bytes with either a future RFC3339 at timestamp (explicit offset or Z) or a five-field schedule with timezone UTC or a fixed +HH:MM/-HH:MM offset and runs 1..100. Literal reminders require at and text, and a destination only if it names this conversation.'
  // That desk also takes only UTC or a fixed offset.
  const refuse = ({ args }) => args.schedule && (!args.runs || !/^(UTC|[+-]\d{2}:\d{2})$/.test(args.timezone)) ? old : null
  for (const tz of ['UTC', '-05:00']) {
    const { code, output } = await importing(ship({ refuse }).client, [job({ schedule: { tz } })])
    assert.equal(code, 1)
    assert.ok(output.includes(`failed: ${old}; if this desk predates optional run counts, rerun with --runs 100 | `), tz)
    const retried = await importing(ship({ refuse }).client, [job({ schedule: { tz } })], { runs: 100 })
    assert.equal(retried.code, 0, tz)
    assert.match(retried.output, /\| imported, /)
  }
  for (const runs of [undefined, 100]) {
    const { code, output } = await importing(ship({ refuse }).client, [job()], { runs })
    assert.equal(code, 1)
    assert.ok(output.includes(`failed: ${old} (the ship may not know the zone America/New_York); this desk may predate named zones: update Harness before importing it | `), String(runs))
    assert.doesNotMatch(output, /rerun with --runs/)
  }
  assert.doesNotMatch((await importing(ship({ refuse: () => 'Invalid schedule request' }).client, [job()])).output, /rerun with --runs|predate named zones/)
})

test('a cron create the ship refuses keeps its message, with a hint when it named a zone', async () => {
  const refuse = () => 'Invalid schedule request'
  const named = await importing(ship({ refuse }).client, [job()])
  assert.equal(named.code, 1)
  assert.match(named.output, /\| failed: Invalid schedule request \(the ship may not know the zone America\/New_York\) \| /)
  for (const tz of ['UTC', '+05:30']) {
    assert.match((await importing(ship({ refuse }).client, [job({ schedule: { tz } })])).output, /\| failed: Invalid schedule request \| /, tz)
  }
})

test('a planned cron task\'s line shows the zone it sends', async () => {
  const { output } = await importing(ship().client, [job(), job({ id: 'j2', schedule: { tz: '+00:00' } })], { dryRun: true })
  assert.match(output, /cron "0 9 \* \* 1-5" America\/New_York \| dm\/~sampel-palnet \| would import \| runs until cancelled$/m)
  assert.match(output, /cron "0 9 \* \* 1-5" UTC \| /)
})

test('a task that posts nothing is created silent, shown so, and matched on a rerun', async () => {
  const head = ship(), jobs = [job({ delivery: { mode: 'none', to: undefined, channel: undefined } })]
  const { code, output } = await importing(head.client, jobs)
  assert.equal(code, 0)
  const [add] = head.calls.filter(({ method }) => method === 'harness/cron/add').map(({ params }) => params)
  assert.deepEqual([add.binding, add.args.deliveryMode], ['b-dm', 'none'])
  assert.match(output, /\| dm\/~sampel-palnet \(delivery none\) \| imported, next run .*runs without posting; failures go to the owner's DM/)
  assert.equal(head.rows()[0].deliveryMode, 'none')
  const again = await importing(head.client, jobs)
  assert.equal(again.code, 0)
  assert.match(again.lines.at(-1), /^already there 1, of 1 tasks\.$/)
  head.edit(head.rows()[0].id, { deliveryMode: 'announce' })
  assert.match((await importing(head.client, jobs, { dryRun: true })).output, /exists but differs/, 'a schedule that posts is not the silent task')
})

test('a desk that does not take a delivery mode gets no silent task, nothing opened or created for it, until it does', async () => {
  const head = ship({ silent: false, conversations: [{ binding: 'b-channel', destination: nest }] })
  const jobs = [job({ delivery: { mode: 'none' } }), job({ id: 'j2', delivery: { to: nest } })]
  const { code, output } = await importing(head.client, jobs)
  assert.equal(code, 0, 'a refusal is not a failure')
  assert.match(output, /\| refused: this desk cannot run a task without posting; update Harness first/)
  assert.match(output, /imported, next run/, 'a task that posts is still imported')
  const sent = (calls) => [calls.filter(({ params }) => params?.open).length, calls.filter(({ method, params }) => method === 'harness/cron/add' && params.args.deliveryMode === 'none').length]
  assert.deepEqual(sent(head.calls), [0, 0], 'no open and no create for the silent task')
  assert.deepEqual(head.rows().map(({ id }) => id), [idOf(jobs[1])])
  head.upgrade()
  const before = head.calls.length
  const retry = await importing(head.client, jobs)
  assert.equal(retry.code, 0)
  assert.deepEqual(sent(head.calls.slice(before)), [1, 1])
  const silent = head.rows().filter(({ id }) => id === idOf(jobs[0]))
  assert.deepEqual(silent.map(({ state, deliveryMode }) => [state, deliveryMode]), [['active', 'none']])
})

// A silent task runs in the owner's DM, so a thread its export names is
// not used: not looked up, checked, opened or refused.
test('a task that posts nothing ignores its thread id and runs in the owner\'s DM', async () => {
  const gone = `the first message of that thread is not in the DM with ${owner}; it may have been deleted`
  const threaded = (threadId) => job({ id: `s-${threadId}`, displayName: `silent ${threadId}`, delivery: { mode: 'none', to: `tlon:${owner}`, threadId } })
  const jobs = [threaded(`${owner}/${ud}`), threaded('123')]
  const head = ship({
    conversations: [{ binding: 'b-dm', destination: `dm/${owner}` }, { binding: 'b-dm-thread', destination: dmThread }],
    destinations: { [dmThread]: { refuse: gone } },
  })
  const { code, output } = await importing(head.client, jobs)
  assert.equal(code, 0)
  assert.match(output, /^imported 2, of 2 tasks\.$/m)
  assert.deepEqual(head.rows().map(({ sourceBinding, destination, deliveryMode }) => [sourceBinding, destination, deliveryMode]), [['b-dm', `dm/${owner}`, 'none'], ['b-dm', `dm/${owner}`, 'none']])
  assert.deepEqual(checks(head.calls), [], 'no thread is checked')
  const old = ship({ silent: false, conversations: [{ binding: 'b-dm-thread', destination: dmThread }], destinations: { [dmThread]: { refuse: gone } } })
  const refused = await importing(old.client, jobs.slice(0, 1))
  assert.match(refused.output, /\| refused: this desk cannot run a task without posting; update Harness first/)
  assert.deepEqual(checks(old.calls), [], 'the capability refusal comes before any check or open')
})

test('a notebook task with a failureDestination imports, carries its failure destination, and reruns idempotently', async () => {
  const target = ship()
  const book = `notes/${host}/briefings`
  const task = job({
    id: 'onboarding-note',
    name: 'Daily briefing',
    delivery: {
      mode: 'announce',
      channel: 'tlon',
      to: book,
      failureDestination: { mode: 'announce', channel: 'tlon', to: nest },
    },
  })
  const first = await importing(target.client, [task])
  assert.equal(first.code, 0)
  assert.match(first.output, /\| notes\/~marzod\/briefings \| imported, /)
  const failureSets = target.calls.filter(({ method, params }) => method === 'harness/tlon/schedule-failure' && params.id)
  assert.equal(failureSets.length, 2, 'sets failureDestination before cron/add and re-applies after cron/add')
  assert.deepEqual(failureSets[0].params, { owner, id: idOf(task), address: nest })
  assert.deepEqual(failureSets[1].params, { owner, id: idOf(task), address: nest })
  const firstSetIdx = target.calls.indexOf(failureSets[0])
  const addIdx = target.calls.findIndex(({ method }) => method === 'harness/cron/add')
  const secondSetIdx = target.calls.indexOf(failureSets[1])
  assert.ok(firstSetIdx < addIdx && addIdx < secondSetIdx)
  const second = await importing(target.client, [task])
  assert.equal(second.code, 0)
  assert.match(second.output, /\| already there, /)
})

test('a silent task with a separate failureDestination reports that failure destination in its note', () => {
  const result = planned({
    delivery: {
      mode: 'none',
      failureDestination: { mode: 'announce', channel: 'tlon', to: nest },
    },
  })
  assert.equal(result.import.args.deliveryMode, 'none')
  assert.equal(result.import.failureDestination, nest)
  assert.ok(result.notes.includes(`runs without posting; failures go to ${nest}`))
  assert.ok(!result.notes.some((note) => note.includes("owner's DM")))
})

test('a failure-destination setter error prevents activating the cron job, and non-method-not-found lookup errors propagate', async () => {
  const book = `notes/${host}/briefings`
  const task = job({
    id: 'atomic-note',
    name: 'Atomic briefing',
    delivery: {
      mode: 'announce',
      channel: 'tlon',
      to: book,
      failureDestination: { mode: 'announce', channel: 'tlon', to: nest },
    },
  })
  const base = ship()
  const failingSetter = {
    call: async (method, params) => {
      if (method === 'harness/tlon/schedule-failure' && params.id) return { refuse: 'failure setter refused' }
      return base.client.call(method, params)
    },
  }
  const failed = await importing(failingSetter, [task])
  assert.equal(failed.code, 1)
  assert.match(failed.output, /failed: failure setter refused/)
  assert.equal(base.calls.some(({ method }) => method === 'harness/cron/add'), false)

  const failingLookup = {
    call: async (method, params) => {
      if (method === 'harness/tlon/schedule-failure' && !params.id && !params.check) throw new Error('Harness head disconnected')
      return base.client.call(method, params)
    },
  }
  await assert.rejects(() => importing(failingLookup, [task]), /Harness head disconnected/)
})

test('a malformed export names at most a position, never its text', () => {
  const text = '{"jobs":[{"payload":{"message":Invented secret prompt}}]}'
  assert.throws(() => parseExport(text), (error) => /^The export is not valid JSON( \(at position \d+\))?; nothing was imported\.$/.test(error.message) && !error.message.includes('Invented'))
  assert.deepEqual(parseExport('{"jobs":[]}'), { jobs: [] })
})

test('the command\'s options take a canonical owner and refuse anything else', () => {
  assert.deepEqual(options(['--from', 'export.json', '--owner', 'Sampel-Palnet', '--dry-run']), { from: 'export.json', owner, dryRun: true })
  assert.deepEqual(options(['--owner', owner, '--from', 'x', '--widen-tools', '--none-to-owner-dm', '--threads-to-parent', '--rezone']),
    { owner, from: 'x', widenTools: true, noneToOwnerDm: true, threadsToParent: true, rezone: true })
  assert.deepEqual(options(['--from', 'x', '--owner', owner, '--runs', '250']), { from: 'x', owner, runs: 250 })
  assert.equal(options(['--from', 'x', '--owner', owner, '--runs', '1000000']).runs, 1_000_000)
  for (const args of [[], ['--from', 'x'], ['--from', 'x', '--owner', 'not-a-ship'], ['--from', 'x', '--owner', owner, '--force'], ['--from=x', '--owner', owner],
    ...['0', '1000001', 'ten', '2.5', '-3', ''].map((runs) => ['--from', 'x', '--owner', owner, '--runs', runs]), ['--from', 'x', '--owner', owner, '--runs']]) {
    assert.equal(options(args), null, args.join(' '))
  }
})

test('the command refuses unknown options and runs through a symlink', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'harness-schedules-unit-'))
  t.after(() => rm(directory, { recursive: true }))
  const link = join(directory, 'import-openclaw-schedules.mjs'), file = join(directory, 'export.json')
  await symlink(script, link)
  await writeFile(file, JSON.stringify(exported([job()])))
  const execute = (...args) => promisify(execFile)(process.execPath, [link, ...args], { timeout: 5000, env: { PATH: process.env.PATH } })
  for (const args of [[], ['--from', file], ['--from', file, '--owner', owner, '--force'], ['--from', file, '--owner', 'not a ship'], ['--from', file, '--owner']]) {
    await assert.rejects(execute(...args), (error) => error.code === 1 && error.stderr.startsWith('Usage: ') && error.stderr.includes("--owner '~sampel-palnet'"), args.join(' '))
  }
  await writeFile(join(directory, 'bad.json'), '{"jobs":[{"payload":{"message":Invented secret prompt}}]}')
  await assert.rejects(execute('--from', join(directory, 'bad.json'), '--owner', owner),
    (error) => error.code === 1 && /^The export is not valid JSON/.test(error.stderr) && !error.stderr.includes('Invented'))
  // Without a cookie the import fails once the options pass, which shows it ran.
  await assert.rejects(execute('--from', file, '--owner', owner, '--dry-run', '--widen-tools', '--none-to-owner-dm', '--threads-to-parent', '--rezone'),
    (error) => error.code === 1 && /Set SHIP_COOKIE/.test(error.stderr))
})
