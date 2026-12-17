// One-time import of an OpenClaw bot's approvals into the Tlon hand's policy.
// It reads what the OpenClaw Tlon plugin saved in the moon's %settings, %chat's
// block list and the channels the moon holds, and adds the closest Harness
// grants, channel rules, group inviters and owner-listen setting in one
// revision-checked save.
// It never removes a grant, lowers a channel's response, clears `everyone`,
// or turns owner-listen on, in a channel or everywhere.
//
//   cd packages/harness
//   SHIP_URL=https://moon.example SHIP_COOKIE=/path/to/cookie.txt \
//     node acp/import-openclaw-approvals.mjs [--dry-run]
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { canonicalShip } from './people.mjs'
import { nestOf } from './targets.mjs'

// The hand's limit on channel rules; one more refuses the whole save.
export const maxRules = 256
export const retries = 3
const changed = 'Permissions changed; reload Tlon settings before saving.'
const usage = 'Usage: SHIP_URL=https://moon.example SHIP_COOKIE=/path/to/cookie.txt node acp/import-openclaw-approvals.mjs [--dry-run]\n'
const kinds = ['imported', 'would import', 'already there', 'not carried']

// %settings holds scalars and arrays, so the plugin saves its objects as JSON
// text. A value it cannot read, it ignores, and so does the import.
function decoded(value) {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}
const strings = (value) => Array.isArray(value) ? value.filter((entry) => typeof entry === 'string') : []
function rulesOf(value) {
  const rules = decoded(value)
  if (!rules || typeof rules !== 'object' || Array.isArray(rules) || Object.values(rules).some((rule) => !rule || typeof rule !== 'object')) return {}
  return rules
}

// The policy after the import, from the plugin's settings bucket, the blocked
// ships, the nests the ship holds and the status `harness/tlon` returns. Each
// item is a report line, { where, what, kind, detail }, of kind 'add',
// 'already there' or 'not carried'; notes are lines about the whole import.
export function merge({ settings, blocked, held, status }) {
  const base = status.policy, bot = status.ship, owner = base.owner
  const channels = new Map(base.channels.map(({ channel, response, everyone }) => [channel, { response, everyone }]))
  const dmGrants = [...base.dmGrants]
  const channelGrants = new Map(base.channelGrants.map(({ channel, ships }) => [channel, [...ships]]))
  // A desk from before the setting ignores its fields, so a save would
  // report a change it never made.
  const listens = 'ownerListen' in base
  const unlistened = ': the desk has no owner-listen setting; update it and run the import again'
  const invites = 'inviteAllowed' in base
  const inviteAllowed = invites ? [...base.inviteAllowed] : []
  const heard = { ...base.ownerListenChannels }
  const everywhere = new Set([...base.allowed, ...base.trusted.map(({ ship }) => ship)])
  const blocks = new Set(blocked)
  const items = [], notes = []
  const line = (where, what, kind, detail = '') => items.push({ where, what, kind, detail })
  const response = (nest) => channels.get(nest)?.response ?? base.response

  // The ship to grant, or null after a line saying why it gets nothing.
  function grantee(where, raw) {
    const ship = canonicalShip(raw)
    const reason = !ship ? ['not carried', ': not a ship']
      : ship === owner ? ['already there', ': the owner']
      : ship === bot ? ['already there', ': the bot itself']
      : everywhere.has(ship) ? ['already there', ': answered everywhere from settings']
      : blocks.has(ship) ? ['not carried', ': blocked in Messenger; unblocking it later does not grant it']
      : null
    if (!reason) return ship
    line(where, ship ?? raw, ...reason)
    return null
  }
  // Whether the import may change a channel, with a line when it may not.
  function usable(nest, what) {
    if (!held.has(nest)) line(nest, what, 'not carried', ': the bot has not joined it; run the import again after it joins')
    else if (response(nest) === 'off') line(nest, what, 'not carried', ': replies are off there; left alone')
    else return true
    return false
  }

  for (const raw of strings(settings.dmAllowlist)) {
    const ship = grantee('DM', raw)
    if (!ship) continue
    if (dmGrants.includes(ship)) line('DM', ship, 'already there')
    else {
      dmGrants.push(ship)
      line('DM', ship, 'add')
    }
  }

  for (const [key, rule] of Object.entries(rulesOf(settings.channelRules))) {
    // Only the exact mode `open` answered everyone; any other is an allowlist.
    const what = rule.mode === 'open' ? 'open' : 'allowlist'
    const target = nestOf(key)
    if (!target) line(key, what, 'not carried', /^~?[a-z-]+\/[^/]+$/i.test(key) ? ': a group, not a channel' : ': not a channel')
    else if (target.kind === 'notebook') line(key, what, 'not carried', ': a notebook; Harness has no conversation there')
    // OpenClaw looked rules up by the exact nest, so another spelling never applied.
    else if (target.nest !== key) line(key, what, 'not carried', `: not spelled as the nest ${target.nest}, so OpenClaw never applied it`)
    else if (!usable(key, what)) continue
    else if (what === 'open') {
      if (channels.get(key)?.everyone) line(key, what, 'already there')
      else {
        channels.set(key, { response: response(key), everyone: true })
        line(key, what, 'add', `: rule {response: ${response(key)}, everyone: true}`)
      }
    }
    else if (rule.allowedShips == null) line(key, what, 'not carried', ': no allowedShips, so OpenClaw answered defaultAuthorizedShips here, which are not carried')
    // OpenClaw's check threw on such a value, so it answered no one on it.
    else if (!Array.isArray(rule.allowedShips) || rule.allowedShips.some((entry) => typeof entry !== 'string')) line(key, what, 'not carried', ': its allowedShips is not a list of ship names, so OpenClaw answered no one on it here; none is granted')
    else if (!rule.allowedShips.length) line(key, what, 'already there', ': its list is empty')
    else {
      for (const raw of rule.allowedShips) {
        const ship = grantee(key, raw)
        if (!ship) continue
        const ships = channelGrants.get(key) ?? []
        if (ships.includes(ship)) line(key, ship, 'already there')
        else {
          channelGrants.set(key, [...ships, ship])
          line(key, ship, 'add')
        }
      }
    }
  }

  // The plugin trims the list's entries and lowercases their prefix and host.
  // Turning owner-listen off only removes it, so unlike a grant it is
  // carried for a channel that is off or not joined yet, as OpenClaw kept it.
  for (const raw of strings(settings.ownerListenDisabledChannels)) {
    const target = nestOf(raw.trim())
    if (!target) line(raw, 'owner listen off', 'not carried', ': not a channel')
    else if (target.kind === 'notebook') line(target.nest, 'owner listen off', 'not carried', ': a notebook; Harness has no conversation there')
    // OpenClaw keeps the name as typed; the hand reads a name only as an
    // Urbit knot, and one it cannot read would refuse the whole save.
    else if (!/^[a-z0-9\-.~_]+$/.test(target.nest.split('/')[2])) line(target.nest, 'owner listen off', 'not carried', ': not a channel name; channel names are lowercase')
    else if (!listens) line(target.nest, 'owner listen off', 'not carried', unlistened)
    else if (heard[target.nest] === false) line(target.nest, 'owner listen off', 'already there')
    else {
      heard[target.nest] = false
      line(target.nest, 'owner listen off', 'add')
    }
  }
  if (settings.ownerListenEnabled === false) {
    if (!listens) line('all channels', 'owner listen off', 'not carried', unlistened)
    else line('all channels', 'owner listen off', base.ownerListen === false ? 'already there' : 'add')
  }

  for (const raw of strings(settings.defaultAuthorizedShips)) {
    const ship = grantee('defaultAuthorizedShips', raw)
    if (ship) line('defaultAuthorizedShips', ship, 'not carried', ': OpenClaw answered it in channels without a rule; Harness needs it approved per channel')
  }
  // Not through +grantee: a ship allowed or trusted everywhere still asks
  // the owner when it invites the bot to a group, unless it is on this list.
  // The owner, the bot and a blocked ship are left off it as +grantee would.
  for (const raw of strings(settings.groupInviteAllowlist)) {
    const ship = canonicalShip(raw)
    if (!ship) line('groupInviteAllowlist', raw, 'not carried', ': not a ship')
    else if (ship === owner) line('groupInviteAllowlist', ship, 'already there', ': the owner')
    else if (ship === bot) line('groupInviteAllowlist', ship, 'already there', ': the bot itself')
    else if (blocks.has(ship)) line('groupInviteAllowlist', ship, 'not carried', ': blocked in Messenger; unblocking it later does not grant it')
    else if (!invites) line('groupInviteAllowlist', ship, 'not carried', ': the desk has no group invite list; update the desk and run the import again')
    else if (inviteAllowed.includes(ship)) line('groupInviteAllowlist', ship, 'already there')
    else {
      inviteAllowed.push(ship)
      line('groupInviteAllowlist', ship, 'add')
    }
  }
  const pending = decoded(settings.pendingApprovals)
  const dropped = Array.isArray(pending) ? pending.length : 0
  notes.push(`${dropped} pending approval requests are dropped.`)

  const policy = {
    ...base,
    channels: [...channels].map(([channel, rule]) => ({ channel, ...rule })),
    dmGrants,
    channelGrants: [...channelGrants].map(([channel, ships]) => ({ channel, ships })),
    ...(listens && { ownerListenChannels: heard }),
    ...(invites && { inviteAllowed }),
    ...(listens && settings.ownerListenEnabled === false && { ownerListen: false }),
  }
  return { policy, items, notes, dropped, rules: channels.size }
}

export async function readSource({ base, cookie }, path, what) {
  const response = await fetch(`${base}/~/scry/${path}.json`, { headers: { cookie }, signal: AbortSignal.timeout(30_000), redirect: 'error' })
  if (!response.ok) throw new Error(`Reading ${what} failed: HTTP ${response.status}; nothing was imported.`)
  return response.json()
}

export async function approvalSource(auth) {
  const holdings = async () => new Set(Object.keys(await readSource(auth, 'channels/v4/channels', 'the channels the ship holds')))
  const settings = (await readSource(auth, 'settings/desk/moltbot', 'the OpenClaw settings')).desk.tlon
  const blocked = await readSource(auth, 'chat/blocked', "%chat's block list")
  return { settings, blocked, holdings }
}

// Returns the exit code: 1 when a read failed, the hand is not set up, the
// rules would pass the limit or the save was refused; 0 otherwise. client
// needs ship and call(method, params); base and cookie are for the scries.
export async function run({ client, base, cookie, dryRun = false, print = console.log }) {
  const ship = `~${client.ship}`
  const { settings, blocked, holdings } = await approvalSource({ base, cookie })
  let held = await holdings()
  if (!settings) {
    print(`${ship} holds no OpenClaw Tlon settings (desk moltbot, bucket tlon), so there is nothing to import.`)
    return 0
  }
  let status = await client.call('harness/tlon')
  const owner = status.policy.owner
  if (!status.policy.enabled || !owner) {
    print(`Refused: the Tlon hand is ${status.policy.enabled ? 'without an owner' : 'disabled'}. Set it up with its owner first. Nothing was imported.`)
    return 1
  }
  print(`OpenClaw approvals on ${ship}, whose owner is ${owner}, with ${held.size} channels held${dryRun ? ' (dry run, nothing will be saved)' : ''}`)
  function report({ items, notes }, added) {
    const totals = Object.fromEntries(kinds.map((kind) => [kind, 0]))
    for (const { where, what, kind, detail } of items) {
      const shown = kind === 'add' ? added : kind
      totals[shown]++
      print(`- ${where} | ${what} | ${shown}${detail}`)
    }
    for (const note of notes) print(note)
    print(`${dryRun ? 'Dry run: ' : ''}${Object.entries(totals).filter(([, count]) => count).map(([kind, count]) => `${kind} ${count}`).join(', ') || 'nothing'}, of ${items.length} items.`)
  }
  for (let attempt = 0; ; attempt++) {
    const merged = merge({ settings, blocked, held, status })
    if (merged.rules > maxRules) {
      report(merged, 'would import')
      print(`Refused: the import needs ${merged.rules} channel rules, and Harness holds at most ${maxRules}. Nothing was imported.`)
      return 1
    }
    if (dryRun || !merged.items.some(({ kind }) => kind === 'add')) {
      report(merged, 'would import')
      return 0
    }
    try {
      await client.call('harness/tlon/configure', { ...merged.policy, expectedRevision: status.revision, expectedOwner: owner })
    } catch (error) {
      if (error.message !== changed || attempt === retries) {
        report(merged, 'would import')
        print(`Refused: ${error.message}${error.message === changed ? ` It changed again on each of ${retries} retries.` : ''} Nothing was imported.`)
        return 1
      }
      status = await client.call('harness/tlon')
      held = await holdings()
      if (!status.policy.enabled || status.policy.owner !== owner) {
        print(`Refused: during the import the Tlon hand was ${status.policy.enabled ? `given the owner ${status.policy.owner ?? 'nobody'}` : 'disabled'}. Nothing was imported.`)
        return 1
      }
      print(`The Tlon permissions changed during the import; read them again (retry ${attempt + 1} of ${retries}).`)
      continue
    }
    report(merged, 'imported')
    return 0
  }
}

// The command's options, or null when they are wrong.
export function options(args) {
  return args.every((arg) => arg === '--dry-run') ? { dryRun: args.length > 0 } : null
}

async function main() {
  const parsed = options(process.argv.slice(2))
  if (!parsed) {
    process.stderr.write(usage)
    process.exitCode = 1
    return
  }
  // The client reads SHIP_COOKIE as it loads, so it is loaded only here.
  const { Client, base, cookie } = await import('../tests-js/lib/ship-client.mjs')
  const client = new Client()
  await client.start()
  try {
    process.exitCode = await run({ client, base, cookie, ...parsed })
  } finally {
    await client.close()
  }
}

// Real paths, so that running the script through a symlink still runs it.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main().catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1 })
