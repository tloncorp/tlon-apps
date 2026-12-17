// One-time import of an OpenClaw bot's scheduled tasks into Harness schedules.
// It reads the file `openclaw cron list --json --all` prints, which the
// operator saves while OpenClaw still runs; it never contacts OpenClaw. Each
// task becomes a schedule of the Tlon conversation it delivered to,
// made as the owner, or is refused with the reason.
//
//   cd packages/harness
//   SHIP_URL=https://moon.example SHIP_COOKIE=/path/to/cookie.txt \
//     node acp/import-openclaw-schedules.mjs --from export.json --owner '~sampel-palnet' [--dry-run]
//
// A recurring task runs until it is cancelled, as it did in OpenClaw;
// --runs N limits each one to N runs. --rezone moves a task an earlier
// import made at a fixed offset to its named zone, when its next run keeps
// its local date and time. A task whose delivery mode
// is none becomes a schedule that runs without posting its result; its
// failures post to failureDestination if set, or otherwise to the owner's DM.
import { setTimeout as sleep } from 'node:timers/promises'
import { createHash } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { canonicalShip } from './people.mjs'
import { nestOf } from './targets.mjs'

// The head's largest run count.
export const maxRuns = 1_000_000
export const capacity = 64
const maxPromptBytes = 8192
const day = 86_400_000
const horizon = 3653 * day
const soon = 30 * day
const century = 36525 * day
// The @da of the Unix epoch.
const epoch = 170141184475152167957503069145530368000n
const flags = { '--dry-run': 'dryRun', '--widen-tools': 'widenTools', '--limit-tools': 'limitTools', '--none-to-owner-dm': 'noneToOwnerDm', '--threads-to-parent': 'threadsToParent', '--rezone': 'rezone' }
const usage = `Usage: SHIP_URL=https://moon.example SHIP_COOKIE=/path/to/cookie.txt node acp/import-openclaw-schedules.mjs --from export.json [--budget-holds tlon-cron-budget-holds.json] --owner '~sampel-palnet' [${Object.keys(flags).join('] [')}] [--runs N] [--thread-map threads.json]\n` +
  'Confirmed credit holds import active. The importer looks for tlon-cron-budget-holds.json beside the export.\n' +
  'A task with delivery mode none runs without posting, in the owner\'s DM; --none-to-owner-dm posts a task with no recorded destination there.\n'
// What a head from before optional run counts answers a recurring create
// without one: its general validation refusal.
const countRequired = 'Require an authorized actor and prompt 1..4096 bytes with either a future RFC3339 at timestamp (explicit offset or Z) or a five-field schedule with timezone UTC or a fixed +HH:MM/-HH:MM offset and runs 1..100. Literal reminders require at and text, and a destination only if it names this conversation.'

// How the Tlon hand's refusal of a thread whose first message is gone begins.
const firstMessageGone = 'the first message of that thread is not in '

const bytes = (text) => Buffer.byteLength(text, 'utf8')
const minute = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'

// OpenClaw's own maintenance jobs, which Harness does itself or not at all.
// `heartbeat-task:` jobs are the owner's and are kept.
const builtIn = (key = '') =>
  key.startsWith('heartbeat:') || key.startsWith('skill-collection-review:') || key === 'memory-core:memory-dreaming-promotion'

export function tasksOf(exported) {
  if (!Array.isArray(exported?.jobs)) throw new Error('The file is not what `openclaw cron list --json --all` prints: it has no jobs list.')
  return exported.jobs.filter((job) => !builtIn(job.declarationKey))
}

export const labelOf = (job) => job.displayName ?? job.name

export const uv = (value) => `0v${value.toString(32).replace(/\B(?=(.{5})+$)/g, '.')}`

// The same OpenClaw job gives the same id on every run, so a rerun finds the
// schedule an earlier run made.
export function idOf(job) {
  return uv(BigInt(`0x${createHash('sha256').update(`openclaw-cron:${job.id}`).digest('hex').slice(0, 32)}`))
}

// What Intl calls the zone's offset at that instant, such as GMT-05:00.
// Making a format is slow, and the preview asks often.
const formats = new Map()
function offsetName(zone, at) {
  let format = formats.get(zone)
  if (!format) formats.set(zone, format = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' }))
  return format.formatToParts(at).find(({ type }) => type === 'timeZoneName').value
}

// The zone's offset at that instant, as Harness spells a fixed offset; null
// when it is not whole minutes.
export function offsetOf(zone, at) {
  const match = offsetName(zone, at).match(/^GMT(?:([+-])(\d{2}):(\d{2}))?$/)
  if (!match || Number(match[2]) > 14 || (match[2] === '14' && match[3] !== '00')) return null
  // A zone at UTC+0 is sent as UTC, never as -00:00.
  return !match[1] || match[2] + match[3] === '0000' ? 'UTC' : `${match[1]}${match[2]}:${match[3]}`
}

const offsetMinutes = (offset) =>
  offset === 'UTC' ? 0 : (offset[0] === '-' ? -1 : 1) * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4)))
// UTC or a fixed offset, as a schedule holds one; anything else names a zone.
const fixed = (zone) => zone === 'UTC' || /^[+-]\d{2}:\d{2}$/.test(zone)
// A named zone's offset at that instant, in ms.
function shiftAt(zone, at) {
  const [, sign, hours = 0, minutes = 0, seconds = 0] = offsetName(zone, at).match(/^GMT(?:([+-])(\d{2}):(\d{2})(?::(\d{2}))?)?$/)
  return (sign === '-' ? -1 : 1) * ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000
}

// The grammar of desk/lib/harness-cron.hoon, which decides what runs; this
// copy only dates the runs, and throws where the head would refuse.
function number(text) {
  if (!/^\d{1,3}$/.test(text)) throw new Error('not a number')
  return Number(text)
}
function field(text, lower, upper) {
  const entries = text.split(',')
  if (entries.length > 60) throw new Error('too many entries')
  const values = new Set()
  for (const entry of entries) {
    const steps = entry.split('/')
    if (steps.length > 2) throw new Error('two steps')
    const step = steps.length === 2 ? number(steps[1]) : 1
    if (step < 1 || step > upper - lower + 1) throw new Error('step out of range')
    let first = lower, last = upper
    if (steps[0] !== '*') {
      const parts = steps[0].split('-')
      if (parts.length > 2) throw new Error('two ranges')
      first = number(parts[0])
      last = parts.length === 2 ? number(parts[1]) : steps.length === 2 ? upper : first
    }
    if (first < lower || last > upper || first > last) throw new Error('out of range')
    for (let at = first; at <= last; at += step) values.add(at)
  }
  return values
}
export function parseCron(expression) {
  if (bytes(expression) > 128) throw new Error('over 128 bytes')
  const fields = expression.split(' ').filter(Boolean)
  if (fields.length !== 5) throw new Error('not five fields')
  const [minutes, hours, days, months, weekdays] = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 6]].map(([lower, upper], index) => field(fields[index], lower, upper))
  const slots = []
  for (let at = 0; at < 1440; at++) if (hours.has(Math.floor(at / 60)) && minutes.has(at % 60)) slots.push(at)
  return { slots, days, months, weekdays, anyDay: fields[2] === '*', anyWeekday: fields[4] === '*' }
}
function dayMatches(pattern, date) {
  if (!pattern.months.has(date.getUTCMonth() + 1)) return false
  const monthDay = pattern.days.has(date.getUTCDate()), weekDay = pattern.weekdays.has(date.getUTCDay())
  // Restricted day-of-month and day-of-week are ORed, as in traditional cron.
  if (pattern.anyDay) return weekDay
  if (pattern.anyWeekday) return monthDay
  return monthDay || weekDay
}
// The instant of a wall time in a named zone, as +resolve-wall in
// desk/lib/harness-timezone.hoon gives it: a time that occurs twice is its
// first occurrence, and one a change skips is the change. earlier and later
// are the zone's offsets either side of the change.
function resolveWall(zone, wall, earlier, later) {
  const valid = [earlier, later].filter((shift) => shiftAt(zone, wall - shift) === shift).map((shift) => wall - shift)
  if (valid.length) return Math.min(...valid)
  let low = wall - Math.max(earlier, later), high = wall - Math.min(earlier, later)
  const after = shiftAt(zone, high)
  while (high - low > 60_000) {
    const middle = low + Math.floor((high - low) / 120_000) * 60_000
    if (shiftAt(zone, middle) === after) high = middle
    else low = middle
  }
  return high
}
// As +next-in-zone: matching wall times by local date, from the date that
// holds `after`, the first whose instant is after it. Scanning UTC minutes
// instead would miss a skipped time and run a repeated one twice.
// Intl is slow and lastRun asks about one date many times, so the offsets
// around the last date asked about are kept.
const around = {}
function nextInZone(pattern, zone, after) {
  const steady = around.zone === zone && around.earlier === around.later && after >= around.start - day && after < around.start + 2 * day
  const local = after + (steady ? around.earlier : shiftAt(zone, after))
  let start = local - (local % day)
  for (let searched = 0; searched < 1461; searched++, start += day) {
    if (!dayMatches(pattern, new Date(start))) continue
    // The same offset either side of the date means no change within it.
    if (around.zone !== zone || around.start !== start) Object.assign(around, { zone, start, earlier: shiftAt(zone, start - day), later: shiftAt(zone, start + 2 * day) })
    const { earlier, later } = around
    for (const slot of pattern.slots) {
      const wall = start + slot * 60_000
      // Every reading of the wall time lies between its two offsets.
      if (wall - Math.min(earlier, later) <= after) continue
      const at = earlier === later ? wall - earlier : resolveWall(zone, wall, earlier, later)
      if (at > after) return at
    }
  }
  return null
}
// The instant of a wall time (ms) in a named zone, read as nextInZone reads
// a run's: a time a change skips is the change, one it repeats the first.
function instantIn(zone, wall) {
  const start = wall - (wall % day), earlier = shiftAt(zone, start - day), later = shiftAt(zone, start + 2 * day)
  return earlier === later ? wall - earlier : resolveWall(zone, wall, earlier, later)
}
// The first run after `after` (ms), on the calendar of that zone, offset or
// UTC, searched over four years as the head does; null if there is none.
// The head reads a zone from its own table, so for a name this is the
// runtime's account of it, which can differ.
export function nextRun(pattern, zone, after) {
  if (!fixed(zone)) return nextInZone(pattern, zone, after)
  const shift = offsetMinutes(zone) * 60_000, local = after + shift
  let start = local - (local % day)
  for (let searched = 0; searched < 1461; searched++, start += day) {
    if (!dayMatches(pattern, new Date(start))) continue
    for (const slot of pattern.slots) if (start + slot * 60_000 > local) return start + slot * 60_000 - shift
  }
  return null
}
// When a schedule of `limit` runs stops: the time of its last run, or of the
// last the search finds if it ends first. A count can reach a million, so the
// walk stops a century on, and `beyond` says the schedule outlasts it.
export function lastRun(pattern, zone, now, limit, first) {
  let at = first ?? now.getTime(), count = first === undefined ? 0 : 1
  for (; count < limit; count++) {
    if (at - now.getTime() > century) return { count, at, beyond: true }
    const next = nextRun(pattern, zone, at)
    if (next === null) break
    at = next
  }
  return { count, at }
}

// The note saying when a schedule stops, from its last run and how many runs
// it has, or would have, left.
function stopText({ count, at, beyond }, now, fresh) {
  if (!count) return 'never runs within four years, so Harness will refuse it'
  if (beyond) return 'runs for more than a hundred years'
  const warning = at - now.getTime() <= soon ? 'ENDS WITHIN 30 DAYS: tell its owner. ' : ''
  return `${warning}${fresh ? 'ends after' : 'last of its'} ${count} runs${fresh ? ',' : ''} on ${minute(at)}`
}

// When a schedule Harness already holds stops: its next run and the runs it
// has left, as the returned row says. remaining is null for a schedule with no
// count, which runs until it is cancelled.
export function stopOf(row, now) {
  if (row.remaining === null) return row.state === 'active' ? 'runs until cancelled' : row.state
  if (row.state !== 'active') return `${row.state}, with ${row.remaining} runs left`
  const first = timeOf(row.next)
  let pattern
  try {
    pattern = parseCron(row.schedule)
  } catch {
    // A one-time schedule's row holds its time, and it runs once.
    return Number.isNaN(Date.parse(row.schedule)) ? 'last run unknown' : stopText({ count: 1, at: first }, now, false)
  }
  return stopText(lastRun(pattern, row.timezone, now, row.remaining, first), now, false)
}

export function targetOf(raw) {
  const text = String(raw ?? '').trim().replace(/^tlon:/i, '')
  const dm = text.match(/^dm[/:](.+)$/i)
  if (dm) return { kind: 'dm', ship: canonicalShip(dm[1]) }
  const group = text.match(/^(group|room)[/:](.+)$/i)
  if (group) {
    const rest = group[2].trim(), nest = nestOf(rest), parts = rest.split('/')
    if (nest) return nest
    // The legacy group:~host/channel names a chat.
    const host = parts.length === 2 && canonicalShip(parts[0])
    return host ? { kind: 'channel', nest: `chat/${host}/${parts[1]}` } : null
  }
  const nest = nestOf(text)
  if (nest) return nest
  return /^~?[a-z-]+$/i.test(text) ? { kind: 'dm', ship: canonicalShip(text) } : null
}

// A thread's parent, as the export's threadId (`~author/170.141…` or a bare
// number) or as the @da that ends a Harness thread address names it.
export function parentOf(threadId) {
  const text = String(threadId).trim()
  const match = text.match(/^(?:(~[a-z-]+)\/)?(\d[\d.]*)$/)
  if (!match) return null
  const id = BigInt(match[2].replaceAll('.', ''))
  // The dates daText and daValue support: 1970 through 9999.
  if (id < epoch || id >= epoch + (BigInt(Date.UTC(10000, 0, 1) / 1000) << 64n)) return null
  return { author: match[1] ? canonicalShip(match[1]) : null, id }
}
export function daValue(text) {
  const match = text.match(/^~(\d+)\.(\d+)\.(\d+)(?:\.\.(\d+)\.(\d+)\.(\d+)(?:\.\.([0-9a-f]{4}(?:\.[0-9a-f]{4})*))?)?$/)
  if (!match) return null
  const [, year, month, date, hour = 0, minutes = 0, seconds = 0, fraction = ''] = match
  const unix = BigInt(Date.UTC(Number(year), Number(month) - 1, Number(date), Number(hour), Number(minutes), Number(seconds)) / 1000)
  const chunks = fraction ? fraction.split('.') : []
  return epoch + (unix << 64n) + chunks.reduce((sum, chunk, index) => sum + (BigInt(`0x${chunk}`) << BigInt(48 - 16 * index)), 0n)
}
// A @da as `scot %da` prints it, for years 1970 to 9999: month and day in two
// digits, and the fraction, the low 64 bits, in 16-bit chunks without trailing
// zero chunks. It keeps the timestamp's exact value, which milliseconds would
// lose. Kernels differ, and older ones print month and day unpadded, so
// nothing compares this output as text; sameAddress compares addresses.
export function daText(id) {
  const offset = id - epoch
  const date = new Date(Number(offset >> 64n) * 1000)
  const fraction = (offset & ((1n << 64n) - 1n)).toString(16).padStart(16, '0').match(/.{4}/g).join('.').replace(/(\.?0000)+$/, '')
  const two = (value) => String(value).padStart(2, '0')
  const day = `~${date.getUTCFullYear()}.${two(date.getUTCMonth() + 1)}.${two(date.getUTCDate())}`
  const time = `${two(date.getUTCHours())}.${two(date.getUTCMinutes())}.${two(date.getUTCSeconds())}`
  if (time === '00.00.00' && !fraction) return day
  return `${day}..${time}${fraction ? `..${fraction}` : ''}`
}
export const timeOf = (da) => {
  const value = daValue(da) - epoch
  // Rounded, since the head floors a millisecond's fraction of a second.
  return Number(value >> 64n) * 1000 + Number(((value & ((1n << 64n) - 1n)) * 1000n + (1n << 63n)) >> 64n)
}
// A Harness Tlon address split into its conversation and thread parent.
export function addressOf(address) {
  const dm = address.match(/^(dm\/~[a-z-]+)(?:\/(~[a-z-]+)\/(~[^/]+))?$/)
  if (dm) return { conversation: dm[1], parent: dm[2] ? { author: dm[2], id: daValue(dm[3]) } : null }
  const channel = address.match(/^([a-z]+\/~[a-z-]+\/[^/]+)(?:\/(~[^/]+))?$/)
  if (channel) return { conversation: channel[1], parent: channel[2] ? { author: null, id: daValue(channel[2]) } : null }
  return null
}
// Whether two Tlon addresses name the same place: kernels print a thread's
// @da differently, so its parent is compared as a number, never as text.
export function sameAddress(a, b) {
  const [x, y] = [addressOf(a), addressOf(b)]
  if (!x || !y) return a === b
  if (x.conversation !== y.conversation) return false
  if (!x.parent || !y.parent) return !x.parent && !y.parent
  return x.parent.id === y.parent.id && x.parent.author === y.parent.author
}

// What OpenClaw did that a Harness schedule does not, reported without
// refusing.
function notesOf(job) {
  const notes = [], { payload = {}, schedule = {}, delivery = {} } = job
  if (job.pacing !== undefined) notes.push('pacing is not carried')
  if (schedule.staggerMs) notes.push(`a stagger of ${schedule.staggerMs} ms is not carried`)
  if (payload.model) notes.push(`model ${payload.model} is not carried; the conversation's model runs it`)
  if (job.failureAlert && typeof job.failureAlert === 'object') notes.push('failure alert is not carried')
  if (delivery.failureDestination?.accountId && delivery.failureDestination.accountId !== 'default') notes.push(`failure destination sent from account ${delivery.failureDestination.accountId}; Harness sends as this ship`)
  if (job.sessionTarget && job.sessionTarget !== 'isolated') notes.push(`ran in ${job.sessionTarget.startsWith('session:') ? 'a named session' : `the ${job.sessionTarget} session`}; a Harness run gets no transcript`)
  if (job.deleteAfterRun) notes.push('deleted after its run in OpenClaw; Harness keeps the finished record until cleared')
  if (job.wakeMode && job.wakeMode !== 'now') notes.push(`wake mode ${job.wakeMode}; Harness runs it at the time`)
  if (delivery.accountId && delivery.accountId !== 'default') notes.push(`sent from account ${delivery.accountId}; Harness sends as this ship`)
  return notes
}

function destinationOf(job, owner, options) {
  const delivery = job.delivery
  // A run that posts nothing runs in the owner's DM; its failures post there
  // unless failureDestination sends them elsewhere.
  if (delivery?.mode === 'none') return { address: `dm/${owner}`, parent: null, mode: 'none', notes: [] }
  if (!delivery || (delivery.mode === 'announce' && !delivery.to)) {
    const why = 'no destination in the export (OpenClaw chose its last conversation)'
    if (!options.noneToOwnerDm) return { refuse: `${why}; --none-to-owner-dm sends it to the owner's DM` }
    return { address: `dm/${owner}`, parent: null, notes: [`${why}; posts to the owner's DM`] }
  }
  if (delivery.mode !== 'announce') return { refuse: `delivery mode ${delivery.mode} has no Harness equivalent` }
  if (delivery.channel !== undefined && delivery.channel !== 'tlon') return { refuse: `delivers through ${delivery.channel}, not Tlon` }
  const target = targetOf(delivery.to)
  if (!target || (target.kind === 'dm' && !target.ship)) return { refuse: `unrecognized destination ${delivery.to}` }
  if (target.kind === 'dm' && target.ship !== owner) return { refuse: `a DM with ${target.ship}, not the owner` }
  const address = target.kind === 'dm' ? `dm/${target.ship}` : target.nest
  if (delivery.threadId === undefined || delivery.threadId === null || delivery.threadId === '') return { address, parent: null, notes: [] }
  if (target.kind === 'notebook') return { refuse: `${target.nest} is a notebook and has no threads` }
  const parent = parentOf(delivery.threadId)
  if (!parent) return { refuse: `unreadable thread id ${delivery.threadId}` }
  // A channel thread's address names only its first post's time.
  if (target.kind !== 'dm') return { address, parent: { author: null, id: parent.id }, notes: [] }
  // A DM thread id with no author names the DM's other ship's message, as
  // OpenClaw sends a reply to it.
  return { address, parent: { author: parent.author ?? target.ship, id: parent.id }, notes: [] }
}

function failureDestinationOf(job, owner) {
  const fd = job.delivery?.failureDestination
  if (!fd || !fd.to) return { address: null }
  if (fd.mode !== undefined && fd.mode !== 'announce') return { refuse: `failure destination mode ${fd.mode} has no Harness equivalent` }
  if (fd.channel !== undefined && fd.channel !== 'tlon') return { refuse: `failure destination delivers through ${fd.channel}, not Tlon` }
  const target = targetOf(fd.to)
  if (!target || (target.kind === 'dm' && !target.ship)) return { refuse: `unrecognized failure destination ${fd.to}` }
  if (target.kind === 'notebook') return { refuse: `failure destination ${target.nest} is a notebook; choose a chat, gallery, diary or the owner's DM` }
  if (target.kind === 'dm' && target.ship !== owner) return { refuse: `failure destination is a DM with ${target.ship}, not the owner` }
  return { address: target.kind === 'dm' ? `dm/${target.ship}` : target.nest }
}

// OpenClaw records the original description before it pauses a recurring
// job. The revision ties that pause to the export, even after an owner edit.
export const budgetLabel = '[Paused: credit budget]'
export function parseBudgetHolds(text) {
  let data
  try { data = JSON.parse(text) } catch {} // Never quote private file contents.
  if (data?.version !== 1 || !data.holds || typeof data.holds !== 'object' || Array.isArray(data.holds) ||
      Object.values(data.holds).some((hold) => typeof hold?.description !== 'string' ||
        (hold.revision !== undefined && !Number.isSafeInteger(hold.revision)))) {
    throw new Error('Invalid OpenClaw budget hold file; nothing was imported.')
  }
  return new Map(Object.entries(data.holds))
}

export function readBudgetHolds({ from, budgetHolds }) {
  const path = budgetHolds ?? join(dirname(from), 'tlon-cron-budget-holds.json')
  try {
    return parseBudgetHolds(readFileSync(path, 'utf8'))
  } catch (error) {
    if (budgetHolds === undefined && error.code === 'ENOENT') return
    throw error
  }
}

// A replacement names a parent in the same conversation. Check the original
// ID against the frozen export so stale mappings cannot move a changed task.
export function parseThreadMap(text, jobs) {
  let data
  try { data = JSON.parse(text) } catch {} // The parser can quote private input.
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected a thread map keyed by job ID.')
  const byId = new Map(jobs.map(job => [job.id, job]))
  const result = new Map()
  for (const [id, entry] of Object.entries(data)) {
    const delivery = byId.get(id)?.delivery
    const parent = typeof entry?.to === 'string' && parentOf(entry.to)
    if (!id || delivery?.mode !== 'announce' || !delivery.to || !delivery.threadId || entry?.from !== delivery.threadId ||
        !parent || (entry.to.includes('/') && !parent.author)) {
      throw new Error('Each thread mapping needs an exported job ID, its current threadId as from and a valid replacement ID as to.')
    }
    result.set(id, entry.to)
  }
  return result
}

// A family is available only when all its operations are in the source list.
function limitedTools(tools, notes) {
  const remaining = new Set(tools)
  const limit = []
  function allow(grant, ...names) {
    if (!names.every(name => remaining.has(name))) return
    limit.push(grant)
    for (const name of names) remaining.delete(name)
  }
  allow('tlon', 'tlon')
  allow('web', 'web_search', 'web_fetch')
  allow('memory-read', 'memory_search', 'memory_get')
  allow('lcm-search', 'lcm_grep')
  allow('lcm-expand', 'lcm_expand')
  allow('lcm-read', 'sessions_history')
  notes.push(`tool limit: ${limit.join(', ') || 'none'}`)
  if (remaining.size) notes.push(`unmapped tools: ${[...remaining].join(', ')}`)
  return { limit, unmapped: [...remaining] }
}

// Plans one task without the ship: { import: {id, destination, kind, args},
// notes, stop }, or { refuse, notes, stop }, or { disabled: true, notes }.
// stop says when a new schedule would stop. runs, when given, limits a
// recurring schedule to that many runs; without it the schedule has no count.
export function plan(job, { owner, now, hold, replacement, limitTools = false, widenTools = false, noneToOwnerDm = false, runs }) {
  const notes = notesOf(job)
  let stop
  const refuse = (reason) => ({ refuse: reason, notes, stop })
  if (hold && job.enabled === false) {
    if (job.schedule?.kind !== 'cron' || hold.revision === undefined ||
        job.updatedAtMs !== hold.revision || job.description !== `${budgetLabel} ${hold.description}`.trimEnd()) {
      return refuse('credit hold does not match a disabled recurring task at this revision; check both files')
    }
    notes.push('OpenClaw credit hold ignored for new schedules')
  } else if (!job.enabled) {
    if (typeof job.description === 'string' && job.description.startsWith(budgetLabel)) notes.push('unverified credit hold; supply tlon-cron-budget-holds.json beside the export or check --budget-holds')
    return { disabled: true, notes }
  }
  const { payload = {}, schedule = {} } = job
  if (payload.kind === 'systemEvent' && job.delivery?.mode === 'none') return refuse('a reminder that posts nowhere does nothing')
  if (payload.kind !== 'agentTurn') return refuse(`a ${payload.kind} task, not an agent turn`)
  // OpenClaw wraps such a prompt as untrusted outside content; Harness would
  // run it as the owner's own instruction.
  if (/^session:hook:/i.test(job.sessionTarget ?? '')) return refuse('runs in a hook session, whose prompt OpenClaw treats as untrusted outside content')
  if (payload.externalContentSource) return refuse(`its prompt is outside content from ${payload.externalContentSource}, which OpenClaw treats as untrusted`)
  if (payload.allowUnsafeExternalContent === true) return refuse('allows unsafe outside content, which Harness cannot tell from the owner\'s instructions')
  if (job.trigger) return refuse('runs only when its trigger script says so; Harness would run it every time')
  if (schedule.kind === 'every') return refuse('Harness has no interval schedules')
  if (schedule.kind !== 'cron' && schedule.kind !== 'at') return refuse(`Harness has no ${schedule.kind} schedules`)
  const prompt = payload.message
  if (typeof prompt !== 'string' || !prompt.trim()) return refuse('empty prompt')
  if (bytes(prompt) > maxPromptBytes) return refuse(`prompt of ${bytes(prompt)} bytes; Harness takes at most ${maxPromptBytes}`)
  let args
  if (schedule.kind === 'cron') {
    if (!schedule.tz) return refuse('no timezone in the export; recreate it by hand')
    let timezone
    try {
      // A name goes as it is, so the head follows the zone's changes; an
      // offset is spelled as Harness spells one.
      const offset = offsetOf(schedule.tz, now)
      timezone = /^[+-]\d/.test(schedule.tz) ? offset : schedule.tz
    } catch {
      return refuse(`unknown timezone ${schedule.tz}`)
    }
    if (!timezone) return refuse(`${schedule.tz} has no whole-minute offset`)
    args = { schedule: schedule.expr, timezone, prompt, ...(runs ? { runs: String(runs) } : {}) }
    let pattern
    try {
      pattern = parseCron(schedule.expr)
    } catch {
      stop = 'the expression is outside Harness\'s cron grammar, so Harness will likely refuse it'
    }
    if (pattern) {
      const last = lastRun(pattern, timezone, now, runs ?? 1)
      stop = !last.count || runs ? stopText(last, now, true) : 'runs until cancelled'
    }
  } else {
    const at = Date.parse(schedule.at)
    if (Number.isNaN(at)) return refuse(`unreadable time ${schedule.at}`)
    if (at <= now.getTime()) return refuse(`its time, ${minute(at)}, has passed`)
    if (at > now.getTime() + horizon) return refuse('more than ten years away')
    args = { at: new Date(at).toISOString(), prompt }
  }
  // No list, or every tool, is what a Harness schedule has. OpenClaw's default
  // list is the agent's tools; any other list, an empty one included, held
  // the task to less than its conversation may give it.
  let unmapped
  const tools = payload.toolsAllow
  if (tools != null && (!Array.isArray(tools) || tools.some(tool => typeof tool !== 'string'))) return refuse('invalid toolsAllow list')
  if (tools == null || (tools.length === 1 && tools[0] === '*')) {
    // Imported as it is.
  } else if (payload.toolsAllowIsDefault === true && tools.length) {
    notes.push(`had OpenClaw's default list of ${tools.length} tools`)
  } else if (limitTools) {
    const mapped = limitedTools(tools, notes)
    args.toolLimit = mapped.limit
    if (mapped.unmapped.length) unmapped = mapped.unmapped
  } else if (!widenTools) {
    return refuse(`limited to ${tools.length} tools; a Harness schedule runs with its conversation's tools, which can be more; --limit-tools imports the supported subset, --widen-tools grants the conversation's tools`)
  } else notes.push(`WARNING: was limited to ${tools.length} tools and now runs with its conversation's tools`)
  const target = replacement ? { ...job, delivery: { ...job.delivery, threadId: replacement } } : job
  const destination = destinationOf(target, owner, { noneToOwnerDm })
  if (replacement) notes.push('uses the replacement thread from --thread-map')
  if (destination.refuse) return refuse(destination.refuse)
  const failure = failureDestinationOf(job, owner)
  if (failure.refuse) return refuse(failure.refuse)
  notes.push(...destination.notes)
  if (destination.mode === 'none') {
    notes.push(`runs without posting; failures go to ${failure.address && failure.address !== `dm/${owner}` ? failure.address : "the owner's DM"}`)
    args = { ...args, deliveryMode: 'none' }
  }
  return { import: { id: idOf(job), destination: { address: destination.address, parent: destination.parent }, ...(failure.address ? { failureDestination: failure.address } : {}), kind: 'prompt', args }, ...(unmapped && { unmapped }), notes, stop }
}

const sameParent = (a, b) => a.id === b.id && (!a.author || !b.author || a.author === b.author)

// A thread's Harness address, as the ship writes it.
export const threadAddress = ({ address, parent }) =>
  `${address}${parent.author ? `/${parent.author}` : ''}/${daText(parent.id)}`

// Match the exact thread first. An address without a recorded input, a
// thread's included, is resolved by the Tlon hand under the current delivery
// policy.
export function resolve(destination, conversations, { threadsToParent = false } = {}) {
  const find = (parent) => conversations.find(({ destination: address }) => {
    const parsed = addressOf(address)
    if (parsed?.conversation !== destination.address) return false
    return parent ? !!parsed.parent && sameParent(parent, parsed.parent) : !parsed.parent
  })
  if (destination.parent) {
    const thread = find(destination.parent)
    if (thread) return { binding: thread.binding, address: thread.destination, notes: [] }
    if (!threadsToParent) return { address: threadAddress(destination), notes: [] }
  }
  const found = find(null)
  const notes = destination.parent ? ['posts to the conversation, not the thread'] : []
  return found ? { binding: found.binding, address: found.destination, notes } : { address: destination.address, notes }
}

// Opening a lane and binding it to the head completes asynchronously. Poll
// read-only after the first request so a slow setup is never restarted.
async function openDestination(client, owner, address, expected) {
  const params = { owner, address }
  const deadline = Date.now() + 30_000
  let result = await client.call('harness/tlon/schedule-destination', { ...params, open: true })
  for (;;) {
    if (result.refuse) throw new Error(result.refuse)
    if (result.binding !== expected) throw new Error('Destination changed during import; rerun the preview')
    if (result.ready) return
    if (Date.now() >= deadline) throw new Error('Timed out waiting for the conversation binding')
    await sleep(250)
    result = await client.call('harness/tlon/schedule-destination', { ...params, open: false })
  }
}

// The Tlon conversations that can take a schedule now, one per binding.
export async function conversationsOf(client) {
  const found = new Map()
  let before = ''
  do {
    const page = await client.call('harness/tlon/work', { before })
    if (!page.headConnected) throw new Error('The Tlon adapter is not connected to the Harness head, so its conversations cannot be read; nothing was imported.')
    for (const record of page.records) {
      if (record.kind === 'input' && record.current && !found.has(record.binding)) found.set(record.binding, { binding: record.binding, destination: record.destination })
    }
    before = page.next
  } while (before !== null)
  return [...found.values()]
}

// A planned cron task shows the zone it sends.
const scheduleText = ({ schedule = {} }, timezone) =>
  schedule.kind === 'cron' ? `cron "${schedule.expr}" ${timezone ?? schedule.tz ?? '(no zone)'}` : schedule.kind === 'at' ? `at ${schedule.at}` : schedule.kind === 'every' ? `every ${schedule.everyMs} ms` : String(schedule.kind)

// Does the schedule Harness holds do what this import asks? An edit in
// Harness keeps the id, so the listing holds the edited row. Under a
// count, a row with no count or more runs left than it was given differs; fewer
// left are runs used up. A row from a desk without delivery modes posts.
export const matches = (row, { binding, address, failureDestination = null, kind, args }, owner, existingFailure = null) =>
  JSON.stringify(row.toolLimit) === JSON.stringify(args.toolLimit) &&
  row.sourceBinding === binding && sameAddress(row.destination, address) && (existingFailure ?? null) === (failureDestination ?? null) && row.kind === kind && row.actor === owner && row.prompt === args.prompt &&
  (row.deliveryMode ?? 'announce') === (args.deliveryMode ?? 'announce') &&
  (args.at ? row.schedule === args.at : row.schedule === args.schedule && row.timezone === args.timezone) &&
  (args.runs === undefined || (row.remaining !== null && row.remaining <= Number(args.runs)))

// Is the row an earlier import of this task, made when the import sent the
// zone's offset on the day? It is when only its zone differs and it holds one
// of the offsets the zone has during the year. An owner's edit to that offset
// reads the same, so moving it is left to --rezone.
export function heldOffset(row, { args, ...rest }, owner, now, existingFailure = null) {
  if (!args.schedule || fixed(args.timezone)) return false
  const year = now.getUTCFullYear()
  const offsets = [0, 6].map((month) => offsetOf(args.timezone, new Date(Date.UTC(year, month, 15))))
  return offsets.includes(row.timezone) && matches(row, { ...rest, args: { ...args, timezone: row.timezone } }, owner, existingFailure)
}

// A move of a schedule held at a fixed offset to a zone keeps its pending
// run's local date and time, as the head checks under keepNext: the zone's
// next run is that wall time read in the zone.
export const keptNext = (prior, zone) => instantIn(zone, timeOf(prior.next) + offsetMinutes(prior.timezone) * 60_000)
const keepsNext = (schedule, prior, zone, now) => nextRun(parseCron(schedule), zone, now.getTime()) === keptNext(prior, zone)
// When a move that would not keep it can be tried again: after the zone's
// next run if that comes first, else after the pending run.
function retryAfter(schedule, prior, zone, now) {
  const candidate = nextRun(parseCron(schedule), zone, now.getTime())
  return candidate !== null && candidate < keptNext(prior, zone) ? candidate : timeOf(prior.next)
}

// Returns the exit code: 1 when a create or a move failed, a schedule differs
// from its task, the export omits a held job or the ship is not set up for the
// owner, 0 otherwise, refusals included. client needs call(method, params)
// and .initialized, the agent's answer to its initialize.
export async function run({ client, exported, owner, budgetHolds, threadMap, limitTools = false, now = new Date(), dryRun = false, widenTools = false, noneToOwnerDm = false, threadsToParent = false, rezone = false, runs, print = console.log, onTask }) {
  if (limitTools && widenTools) throw new Error('Choose either --limit-tools or --widen-tools.')
  if (threadMap && threadsToParent) throw new Error('Choose either --thread-map or --threads-to-parent.')
  const tasks = tasksOf(exported), jobs = exported.jobs
  // Steward replaces the whole task list on the first projection. Check
  // every exported ID, including built-ins, before opening any conversations.
  if (budgetHolds?.size) {
    const ids = new Set(jobs.map(job => job.id))
    const missing = [...budgetHolds.keys()].filter(id => !ids.has(id))
    if (missing.length) {
      print(`The export is missing credit-held job IDs ${JSON.stringify(missing)}. Recapture it with openclaw cron list --json --all and check the matching hold file. Nothing was imported.`)
      return 1
    }
  }
  const capabilities = client.initialized?._meta?.['harness/cron']?.capabilities ?? []
  const { policy } = await client.call('harness/tlon')
  if (!policy.enabled || policy.owner !== owner) {
    print(`Refused: the Tlon hand is ${policy.enabled ? `owned by ${policy.owner ?? 'nobody'}` : 'disabled'}, and every schedule is made as ${owner}, its owner. Nothing was imported.`)
    return 1
  }
  const conversations = await conversationsOf(client)
  const existing = new Map((await client.call('harness/cron')).map((row) => [row.id, row]))
  let existingFailures = {}
  try {
    existingFailures = (await client.call('harness/tlon/schedule-failure', { owner })) ?? {}
  } catch (error) {
    if (error?.message !== 'Unknown Tlon method' && error?.code !== -32601) throw error
    existingFailures = {}
  }
  const status = new Map()
  const rows = []
  for (const job of tasks) {
    const row = { job, label: labelOf(job), ...plan(job, { owner, now, hold: budgetHolds?.get(job.id), replacement: threadMap?.get(job.id), limitTools, widenTools, noneToOwnerDm, runs }) }
    rows.push(row)
    if (!row.import) continue
    if (row.import.args.toolLimit && !capabilities.includes('tool-limit')) {
      row.refuse = 'this desk cannot limit schedule tools; update Harness first'
      continue
    }
    // A desk that does not say it runs silent tasks would post every run of
    // one, so none is opened or created there.
    if (row.import.args.deliveryMode === 'none' && !capabilities.includes('silent')) { row.refuse = 'this desk cannot run a task without posting; update Harness first'; continue }
    const check = (address) => client.call('harness/tlon/schedule-destination', { owner, address, open: false })
    let found = resolve(row.import.destination, conversations, { threadsToParent })
    // A thread's first message may be gone even where its conversation is
    // recorded, and then no run could post there.
    let target = !found.binding || addressOf(found.address)?.parent ? await check(found.address) : null
    const gone = !!target?.refuse?.startsWith(firstMessageGone)
    if (gone && threadsToParent) {
      found = { ...resolve({ address: row.import.destination.address, parent: null }, conversations), notes: ['posts to the conversation, not the thread'] }
      target = found.binding ? null : await check(found.address)
    }
    row.notes.push(...found.notes)
    Object.assign(row.import, found)
    if (row.import.failureDestination) {
      const checked = await client.call('harness/tlon/schedule-failure', { owner, address: row.import.failureDestination, check: true })
      if (checked?.refuse) { row.refuse = checked.refuse; continue }
    }
    if (target) {
      if (target.refuse) {
        const hint = gone && !threadsToParent ? '; --threads-to-parent posts to its DM or channel instead' : ''
        row.refuse = `${target.refuse}${hint}`
        continue
      }
      if (!found.binding) {
        row.import.binding = target.binding
        row.import.needsOpen = !target.ready
        if (!target.ready) row.notes.push('opens the conversation for delivery')
        continue
      }
    }
    if (!status.has(found.binding)) status.set(found.binding, await client.call('harness/hand', { status: { binding: found.binding } }))
    const hand = status.get(found.binding)
    if (!hand?.enabled || hand.hand !== 'tlon') row.refuse = `the conversation in ${found.address} is not enabled`
  }
  print(`${tasks.length} tasks from the export, ${jobs.length - tasks.length} built-in OpenClaw jobs left out, ${conversations.length} Tlon conversations with recorded input${dryRun ? ' (dry run, nothing will be created)' : ''}`)
  const totals = Object.fromEntries(['imported', 'would import', 'already there', 'moved', 'would move', 'exists at the fixed offset', 'holds the fixed offset', 'exists with a run limit', 'exists but differs', 'refused', 'disabled', 'failed'].map((kind) => [kind, 0]))
  // Capacity counts every kept record and each create that succeeds; a repeat
  // of an id Harness holds needs no room.
  let room = capacity - existing.size
  for (const row of rows) {
    // kind is the outcome's total; detail follows it on the line.
    let kind, detail = '', stop = row.stop
    const prior = row.import && existing.get(row.import.id)
    if (!row.refuse && row.import && !prior && room <= 0) row.refuse = `would pass Harness's limit of ${capacity} schedules`
    const planned = row.import && !row.refuse
    if (row.disabled) [kind, detail] = ['disabled', ', not imported']
    else if (row.refuse) [kind, detail] = ['refused', `: ${row.refuse}`]
    // A schedule Harness holds is judged from the listing, and no create is
    // sent for it: the head refuses a create that differs from the schedule's
    // first, as one does after a move or with other options.
    else if (prior) {
      const { schedule, timezone, prompt } = row.import.args
      const priorFailure = existingFailures[row.import.id] ?? null
      stop = stopOf(prior, now)
      if (heldOffset(prior, row.import, owner, now, priorFailure)) {
        // Only an active schedule is moved: an edit would make a completed one
        // active again.
        if (!rezone) [kind, detail] = ['exists at the fixed offset', ` ${prior.timezone}; ${prior.state === 'active' ? `--rezone moves it to ${timezone}` : `it is ${prior.state}, so --rezone would not move it`}`]
        else if (prior.state !== 'active') [kind, detail] = ['holds the fixed offset', ` ${prior.timezone}; not moved because it is ${prior.state}`]
        // The move keeps the pending run at its local date and time: the
        // zone's next run must be that wall time read in the zone. An earlier
        // one would run a slot the offset already ran, a later one skip the
        // pending one; either waits, until the earlier one has run or the
        // pending one has. The edit's keepNext has the head check again when
        // it applies.
        else if (!keepsNext(schedule, prior, timezone, now)) [kind, detail] = ['holds the fixed offset', ` ${prior.timezone}; not moved because its next run would not keep its local date and time; run again after ${minute(retryAfter(schedule, prior, timezone, now))}`]
        // The edit dates the runs left from now in the new zone, so a counted
        // schedule's stop is worked out that way, not from its row.
        else if (dryRun) [kind, detail, stop] = ['would move', ` to ${timezone}`, prior.remaining === null ? stop : stopText(lastRun(parseCron(schedule), timezone, now, prior.remaining), now, false)]
        else {
          try {
            // The edit keeps the id, the run conversation and the grants, and
            // replaces the timing, so the runs left are sent again.
            const moved = await client.call('harness/cron/edit', { id: prior.id, revision: prior.revision, args: { schedule, timezone, prompt, ...(prior.remaining > 0 ? { runs: String(prior.remaining) } : {}), keepNext: true } })
            ;[kind, detail, stop] = ['moved', ` to ${timezone}, next run ${minute(timeOf(moved.next))}`, stopOf(moved, now)]
          } catch (error) {
            ;[kind, detail] = ['failed', `: ${error.message}`]
          }
        }
      // Without a count, a schedule an earlier import made with one is the
      // same task unless it was edited since.
      } else if (!runs && schedule && prior.remaining !== null) {
        const same = matches(prior, row.import, owner, priorFailure)
        ;[kind, detail] = [same ? 'exists with a run limit' : 'exists but differs', same ? ' (imported earlier); left as it is' : '']
      } else {
        kind = matches(prior, row.import, owner, priorFailure) ? 'already there' : 'exists but differs'
        if (prior.state === 'paused') detail = ', paused'
        else if (!dryRun) detail = `, next run ${minute(timeOf(prior.next))}`
      }
    }
    else if (dryRun) [kind, room] = ['would import', room - 1]
    else {
      let adding = false
      try {
        if (row.import.needsOpen) await openDestination(client, owner, row.import.address, row.import.binding)
        let failureSet = false
        if (row.import.failureDestination) {
          const set = await client.call('harness/tlon/schedule-failure', { owner, id: row.import.id, address: row.import.failureDestination })
          if (set?.refuse) throw new Error(set.refuse)
          failureSet = true
        }
        adding = true
        let made
        try {
          made = await client.call('harness/cron/add', { id: row.import.id, binding: row.import.binding, actor: owner, kind: row.import.kind, args: row.import.args })
        } catch (addError) {
          if (failureSet) {
            await client.call('harness/tlon/schedule-failure', { owner, id: row.import.id, address: null }).catch(() => {})
          }
          throw addError
        }
        if (failureSet) {
          // Re-apply after cron/add in case a concurrent schedule-events fact
          // pruned the entry before the new schedule existed.
          const confirm = await client.call('harness/tlon/schedule-failure', { owner, id: row.import.id, address: row.import.failureDestination })
          if (confirm?.refuse) throw new Error(confirm.refuse)
          existingFailures[row.import.id] = row.import.failureDestination
        }
        if (row.import.args.toolLimit && JSON.stringify(made.toolLimit) !== JSON.stringify(row.import.args.toolLimit)) {
          throw new Error('created schedule does not match the requested tool limit; check the schedule on the ship')
        }
        kind = 'imported'
        detail = `, next run ${minute(timeOf(made.next))}`
        room--
      } catch (error) {
        // No read says which names the ship's zone table holds.
        const { schedule, timezone } = row.import.args, named = timezone && !fixed(timezone)
        const zone = adding && named ? ` (the ship may not know the zone ${timezone})` : ''
        // A desk from before optional run counts takes no zone name either,
        // so a count alone would not get a named task past it.
        const old = schedule && error.message === countRequired
        const hint = old && named ? '; this desk may predate named zones: update Harness before importing it' : old && !runs ? '; if this desk predates optional run counts, rerun with --runs 100' : ''
        ;[kind, detail] = ['failed', `: ${error.message}${zone}${hint}`]
      }
    }
    if (kind === 'exists but differs') detail = ` (edited since import?); left as it is${detail}`
    onTask?.(row, kind, existing.get(idOf(row.job)))
    totals[kind]++
    const notes = [...row.notes]
    if (planned ? stop : row.stop) notes.push(planned ? stop : row.stop)
    const where = planned ? `${row.import.address}${row.import.args.deliveryMode === 'none' ? ' (delivery none)' : ''}` : row.job.delivery?.to ?? (row.job.delivery?.mode ? `(${row.job.delivery.mode})` : '(no delivery)')
    print(`- ${row.label} | ${scheduleText(row.job, planned ? row.import.args.timezone : undefined)} | ${where} | ${kind}${detail}${notes.length ? ` | ${notes.join('; ')}` : ''}`)
  }
  print(`${dryRun ? 'Dry run: ' : ''}${Object.entries(totals).filter(([, count]) => count).map(([kind, count]) => `${kind} ${count}`).join(', ') || 'nothing'}, of ${tasks.length} tasks.`)
  return totals.failed || totals['exists but differs'] ? 1 : 0
}

// The export, or an error that names at most a position: the parser's own
// message quotes the text around it, which can be a prompt.
export function parseExport(text) {
  try {
    return JSON.parse(text)
  } catch (error) {
    const position = String(error.message).match(/position (\d+)/)
    throw new Error(`The export is not valid JSON${position ? ` (at position ${position[1]})` : ''}; nothing was imported.`)
  }
}

// The command's options, with the owner canonical, or null when they are wrong.
export function options(args) {
  const parsed = {}
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (flags[arg]) parsed[flags[arg]] = true
    else if (arg === '--thread-map' && index + 1 < args.length) parsed.threadMap = args[++index]
    else if (arg === '--budget-holds' && index + 1 < args.length) parsed.budgetHolds = args[++index]
    else if ((arg === '--from' || arg === '--owner' || arg === '--runs') && index + 1 < args.length) parsed[arg.slice(2)] = args[++index]
    else return null
  }
  if (parsed.runs !== undefined) {
    if (!/^\d+$/.test(parsed.runs) || Number(parsed.runs) < 1 || Number(parsed.runs) > maxRuns) return null
    parsed.runs = Number(parsed.runs)
  }
  if ((parsed.widenTools && parsed.limitTools) || (parsed.threadsToParent && parsed.threadMap)) return null
  const owner = parsed.owner && canonicalShip(parsed.owner)
  return parsed.from && owner ? { ...parsed, owner } : null
}

async function main() {
  const parsed = options(process.argv.slice(2))
  if (!parsed) {
    process.stderr.write(usage)
    process.exitCode = 1
    return
  }
  const exported = parseExport(readFileSync(parsed.from, 'utf8'))
  const threadMap = parsed.threadMap === undefined ? undefined : parseThreadMap(readFileSync(parsed.threadMap, 'utf8'), tasksOf(exported))
  const budgetHolds = readBudgetHolds(parsed)
  // The client reads SHIP_COOKIE as it loads, so it is loaded only here.
  const { Client } = await import('../tests-js/lib/ship-client.mjs')
  const client = new Client()
  await client.start()
  try {
    process.exitCode = await run({ client, exported, ...parsed, budgetHolds, threadMap })
  } finally {
    await client.close()
  }
}

// Real paths, so that running the script through a symlink still runs it.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main().catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1 })
