import assert from 'node:assert/strict'
import test from 'node:test'
import { execFile } from 'node:child_process'
import { mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { maxRules, merge, options, retries, run } from './import-openclaw-approvals.mjs'

const bot = '~sampel-sipnup', owner = '~sampel-palnet'
// Channels the bot hosts, the owner hosts and another ship hosts.
const lounge = `chat/${bot}/lounge`, garden = `chat/${owner}/garden`, club = 'chat/~marzod/club'
const changed = 'Permissions changed; reload Tlon settings before saving.'

const policyOf = (policy = {}) => ({ enabled: true, owner, response: 'mentions', allowed: [], channels: [], dmGrants: [], channelGrants: [], trusted: [], ...policy })
// Settings as %settings holds them on a real ship: channelRules is JSON text.
const settingsOf = ({ channelRules, ...rest } = {}) => ({ ...(channelRules ? { channelRules: JSON.stringify(channelRules) } : {}), ...rest })
const merged = (settings, { policy, blocked = [], held = [lounge, garden, club], siblings = false } = {}) =>
  merge({ settings: settingsOf(settings), blocked, held: new Set(held), status: { ship: bot, revision: '0v1', siblingMoonOwners: siblings, policy: policyOf(policy) } })
const ruleOf = (result, nest) => result.policy.channels.find(({ channel }) => channel === nest)
const itemOf = (result, where, what) => result.items.find((item) => item.where === where && item.what === what)
const grantsOf = (result) => Object.fromEntries(result.policy.channelGrants.map(({ channel, ships }) => [channel, ships]))
const rule = (channel, response, everyone = false) => ({ channel, response, everyone })

test('a DM allowlist ship becomes a DM grant and nothing else', () => {
  const result = merged({ dmAllowlist: ['~nec'] })
  assert.deepEqual(result.policy, policyOf({ dmGrants: ['~nec'] }))
  assert.deepEqual(itemOf(result, 'DM', '~nec'), { where: 'DM', what: '~nec', kind: 'add', detail: '' })
})

test('an allowlist channel grants its ships in that channel only, without a rule', () => {
  const result = merged({ channelRules: { [club]: { mode: 'restricted', allowedShips: ['~nec', 'BUS'] } } })
  assert.deepEqual(result.policy, policyOf({ channelGrants: [{ channel: club, ships: ['~nec', '~bus'] }] }))
})

test('an open channel answers everyone at the response it has now', () => {
  const open = { channelRules: { [club]: { mode: 'open', allowedShips: ['~nec'] } } }
  assert.deepEqual(merged(open).policy, policyOf({ channels: [rule(club, 'mentions', true)] }), 'its allowedShips are not granted')
  assert.deepEqual(ruleOf(merged(open, { policy: { channels: [rule(club, 'all')] } }), club), rule(club, 'all', true))
  assert.deepEqual(ruleOf(merged(open, { policy: { response: 'all' } }), club), rule(club, 'all', true))
})

test('an owner-listen opt-out becomes a mention-only rule where the channel has none and the default is mentions', () => {
  const result = merged({ ownerListenDisabledChannels: [` CHAT/${owner.toUpperCase()}/garden `] })
  assert.deepEqual(result.policy, policyOf({ channels: [rule(garden, 'mentions')] }))
  assert.equal(itemOf(result, garden, 'owner listen off').kind, 'add')
})

test('an opt-out never writes over a channel\'s own rule or lowers an inherited all', () => {
  const quiet = { ownerListenDisabledChannels: [garden] }
  for (const own of [rule(garden, 'all'), rule(garden, 'mentions')]) {
    const result = merged(quiet, { policy: { channels: [own] } })
    assert.deepEqual(result.policy.channels, [own])
    assert.equal(itemOf(result, garden, 'owner listen off').kind, 'already there')
  }
  const inherited = merged(quiet, { policy: { response: 'all' } })
  assert.deepEqual(inherited.policy.channels, [])
  assert.equal(itemOf(inherited, garden, 'owner listen off').kind, 'not carried')
})

test('an opt-out over a channel with its own rule says that rule already turns the owner exception off and keeps its response', () => {
  const result = merged({ ownerListenDisabledChannels: [garden] }, { policy: { channels: [rule(garden, 'all')] } })
  const { detail } = itemOf(result, garden, 'owner listen off')
  assert.match(detail, /own rule already turns the owner exception off; its response all is kept$/)
  assert.doesNotMatch(detail, /needs a mention/)
})

test('a channel both open and opted out gets one rule that keeps its response, and an off or everyone channel is left as it is', () => {
  const both = { channelRules: { [garden]: { mode: 'open' } }, ownerListenDisabledChannels: [garden] }
  assert.deepEqual(merged(both, { policy: { response: 'all' } }).policy.channels, [rule(garden, 'all', true)])
  assert.deepEqual(merged(both, { policy: { channels: [rule(garden, 'all')] } }).policy.channels, [rule(garden, 'all', true)])
  const mentions = merged(both)
  assert.deepEqual(mentions.policy.channels, [rule(garden, 'mentions', true)])
  assert.doesNotMatch(mentions.items.map(({ detail }) => detail).join('\n'), /needs a mention here/, 'the opt-out already asked for the narrowing')
  for (const policy of [{ channels: [rule(garden, 'off')] }, { response: 'off' }, { channels: [rule(garden, 'mentions', true)] }]) {
    const result = merged(both, { policy })
    assert.deepEqual(result.policy.channels, policyOf(policy).channels)
    assert.ok(!result.items.some(({ kind }) => kind === 'add'), JSON.stringify(policy))
  }
})

test('an open channel the bot or the owner hosts, with no rule under a default of mentions, says the owner now needs a mention', () => {
  const open = (nest) => merged({ channelRules: { [nest]: { mode: 'open' } } })
  for (const nest of [lounge, garden]) {
    const result = open(nest)
    assert.deepEqual(result.policy.channels, [rule(nest, 'mentions', true)])
    assert.match(itemOf(result, nest, 'open').detail, /the owner now needs a mention here$/)
  }
  assert.doesNotMatch(itemOf(open(club), club, 'open').detail, /needs a mention/)
})

test('with sibling moon owners on, an open channel another ship hosts says the owner may now need a mention there', () => {
  const open = (nest, extra = {}, options = {}) => merged({ channelRules: { [nest]: { mode: 'open' } }, ...extra }, { siblings: true, ...options })
  const maybe = /; if another of the owner's moons hosts it, the owner may now need a mention here$/
  const result = open(club)
  assert.deepEqual(result.policy.channels, [rule(club, 'mentions', true)])
  assert.match(itemOf(result, club, 'open').detail, maybe)
  assert.match(itemOf(open(lounge), lounge, 'open').detail, /; the owner now needs a mention here$/, 'a bot-hosted channel keeps the certain warning')
  assert.doesNotMatch(itemOf(open(club, {}, { siblings: false }), club, 'open').detail, /needs a mention/)
  // The owner rule is already off where the channel has a rule, the default is not mentions, or the owner opted out.
  for (const [extra, options, what] of [[{}, { policy: { channels: [rule(club, 'mentions')] } }, 'open'], [{}, { policy: { response: 'all' } }, 'open'], [{ ownerListenDisabledChannels: [club] }, {}, 'open, owner listen off']]) {
    assert.doesNotMatch(itemOf(open(club, extra, options), club, what).detail, /needs a mention/, JSON.stringify([extra, options]))
  }
})

test('with sibling moon owners on, ownerListenEnabled false says channels the owner\'s other moons host keep the owner rule', () => {
  const sibling = /siblingMoonOwners is on: this adds no rule for a channel one of the owner's other moons hosts/
  const result = merged({ ownerListenEnabled: false }, { siblings: true })
  assert.deepEqual(result.policy.channels, [rule(lounge, 'mentions'), rule(garden, 'mentions')])
  assert.ok(result.notes.some((note) => sibling.test(note)))
  assert.ok(!merged({ ownerListenEnabled: false }).notes.some((note) => sibling.test(note)))
})

test('ownerListenEnabled false gives each held channel the bot or the owner hosts a mention-only rule, only under a default of mentions', () => {
  const off = { ownerListenEnabled: false }
  const result = merged(off, { policy: { channels: [rule(lounge, 'all')] }, held: [lounge, garden, club, `heap/${bot}/pics`] })
  assert.deepEqual(result.policy.channels, [rule(lounge, 'all'), rule(garden, 'mentions'), rule(`heap/${bot}/pics`, 'mentions')])
  assert.ok(result.notes.some((note) => /joins later hears the owner without a mention/.test(note)))
  const all = merged(off, { policy: { response: 'all' } })
  assert.deepEqual(all.policy.channels, [])
  assert.ok(all.notes.some((note) => /no rule is written/.test(note)))
})

test('a rule without allowedShips grants nothing and names the defaults it used; an empty list grants nothing', () => {
  const result = merged({ channelRules: { [club]: { mode: 'allowlist' }, [garden]: { allowedShips: [] } }, defaultAuthorizedShips: ['~nec'] })
  assert.deepEqual(result.policy, policyOf())
  assert.match(itemOf(result, club, 'allowlist').detail, /answered defaultAuthorizedShips here/)
  assert.equal(itemOf(result, garden, 'allowlist').kind, 'already there')
})

test('a channel rule applies only under its exact nest, while an opt-out is canonicalized first', () => {
  const spelled = `CHAT/${owner}/garden`
  const result = merged({ channelRules: { [spelled]: { mode: 'open' } }, ownerListenDisabledChannels: [spelled] })
  assert.deepEqual(result.policy.channels, [rule(garden, 'mentions')])
  assert.equal(itemOf(result, spelled, 'open').kind, 'not carried')
})

test('default and group-invite ships are reported and not carried, apart from the owner', () => {
  const result = merged({ defaultAuthorizedShips: ['~nec', owner], groupInviteAllowlist: ['~bus', owner] })
  assert.deepEqual(result.policy, policyOf())
  assert.equal(itemOf(result, 'defaultAuthorizedShips', '~nec').kind, 'not carried')
  assert.equal(itemOf(result, 'groupInviteAllowlist', '~bus').kind, 'not carried')
  assert.match(itemOf(result, 'groupInviteAllowlist', '~bus').detail, /asks the owner/)
  assert.equal(itemOf(result, 'defaultAuthorizedShips', owner).kind, 'already there')
})

test('a blocked ship, the owner, the bot, a ship allowed everywhere and a name that is no ship get no grant', () => {
  const ships = ['~bus', owner, bot, '~wes', '~ten', 'not-a-ship']
  const result = merged({ dmAllowlist: ships, channelRules: { [club]: { allowedShips: ships } } }, {
    blocked: ['~bus'], policy: { allowed: ['~wes'], trusted: [{ ship: '~ten', tools: [] }] },
  })
  assert.deepEqual([result.policy.dmGrants, result.policy.channelGrants], [[], []])
  for (const where of ['DM', club]) {
    assert.match(itemOf(result, where, '~bus').detail, /blocked/)
    assert.deepEqual(['~bus', owner, bot, '~wes', '~ten', 'not-a-ship'].map((ship) => itemOf(result, where, ship).kind),
      ['not carried', 'already there', 'already there', 'already there', 'already there', 'not carried'])
  }
})

test('a channel rule whose allowedShips is not a list of ship names grants none of its ships, as OpenClaw answered none of them', () => {
  for (const allowedShips of [['~nec', null], ['~nec', 7], [{ ship: '~bus' }, '~nec'], '~nec', { '~nec': true }]) {
    const result = merged({ channelRules: { [club]: { allowedShips } } })
    assert.deepEqual(result.policy, policyOf(), JSON.stringify(allowedShips))
    assert.deepEqual(result.items, [{ where: club, what: 'allowlist', kind: 'not carried', detail: ': its allowedShips is not a list of ship names, so OpenClaw answered no one on it here; none is granted' }])
  }
  // The plugin drops a non-string DM entry as it reads the list, so the rest still count.
  assert.deepEqual(merged({ dmAllowlist: ['~nec', null] }).policy.dmGrants, ['~nec'])
})

test('a non-canonical key, a notebook, a group and a channel the bot does not hold are reported and change nothing', () => {
  const absent = `chat/${owner}/elsewhere`
  const result = merged({ channelRules: {
    [`chat/${owner.slice(1)}/garden`]: { mode: 'open' }, [`notes/${owner}/book`]: { mode: 'open' }, [`${owner}/group`]: { mode: 'open' }, [absent]: { allowedShips: ['~nec'] },
  }, ownerListenDisabledChannels: [absent] })
  assert.deepEqual(result.policy, policyOf())
  assert.match(itemOf(result, `notes/${owner}/book`, 'open').detail, /notebook/)
  assert.match(itemOf(result, `${owner}/group`, 'open').detail, /a group/)
  assert.match(itemOf(result, absent, 'allowlist').detail, /run the import again after it joins/)
  assert.match(itemOf(result, absent, 'owner listen off').detail, /run the import again after it joins/)
})

test('rules are counted against the limit: a change to an existing rule at capacity fits, a new one does not', () => {
  const full = Array.from({ length: maxRules }, (_, index) => rule(`chat/~marzod/room-${index}`, 'mentions'))
  const held = [...full.map(({ channel }) => channel), garden]
  const update = merged({ channelRules: { [full[0].channel]: { mode: 'open' } } }, { policy: { channels: full }, held })
  assert.equal(update.rules, maxRules)
  assert.deepEqual(ruleOf(update, full[0].channel), rule(full[0].channel, 'mentions', true))
  assert.equal(merged({ channelRules: { [garden]: { mode: 'open' } } }, { policy: { channels: full }, held }).rules, maxRules + 1)
})

test('a populated policy comes back unchanged apart from the additions', () => {
  const policy = {
    response: 'mentions', allowed: ['~wes'], trusted: [{ ship: '~ten', tools: [{ clay: '/harness/lib' }, 'web'] }],
    channels: [rule(lounge, 'all')], dmGrants: ['~dev'], channelGrants: [{ channel: lounge, ships: ['~dev'] }, { channel: club, ships: ['~lux'] }],
  }
  const result = merged({ dmAllowlist: ['~nec'], channelRules: { [club]: { allowedShips: ['~nec'] }, [garden]: { mode: 'open' } } }, { policy })
  assert.deepEqual(result.policy, policyOf({
    ...policy,
    channels: [rule(lounge, 'all'), rule(garden, 'mentions', true)], dmGrants: ['~dev', '~nec'],
    channelGrants: [{ channel: lounge, ships: ['~dev'] }, { channel: club, ships: ['~lux', '~nec'] }],
  }))
})

// A ship answering the three scries and the Tlon hand's calls as the desk
// does: configure refuses a stale expectedRevision or owner and, as the desk's
// decoder does, a policy missing a base field; otherwise it replaces the
// policy, keeping per-place grants that are left out.
function fakeShip(t, { policy = {}, bucket = settingsOf({ dmAllowlist: ['~nec'] }), desk = { tlon: bucket }, blocked = [], held = [lounge, garden, club], failing, before } = {}) {
  const state = { policy: policyOf(policy), revision: 1, calls: [], configured: [] }
  const scries = { 'settings/desk/moltbot': { desk }, 'chat/blocked': blocked, 'channels/v4/channels': Object.fromEntries(held.map((nest) => [nest, {}])) }
  t.mock.method(globalThis, 'fetch', async (url) => {
    const path = new URL(url).pathname.replace('/~/scry/', '').replace(/\.json$/, '')
    return path === failing ? new Response('', { status: 500 }) : new Response(JSON.stringify(scries[path]))
  })
  const status = () => ({ ship: bot, revision: `0v${state.revision}`, policy: structuredClone(state.policy) })
  const client = { ship: bot.slice(1), call: async (method, params) => {
    state.calls.push(method)
    if (method === 'harness/tlon') return status()
    assert.equal(method, 'harness/tlon/configure')
    state.configured.push(structuredClone(params))
    before?.(state)
    const { expectedRevision, expectedOwner, ...next } = params
    if (expectedRevision !== undefined && expectedRevision !== `0v${state.revision}`) throw new Error(changed)
    if (['enabled', 'owner', 'response', 'allowed', 'channels', 'trusted'].some((field) => !(field in next))) throw new Error('Invalid owner, trusted ships or tools')
    if (expectedOwner !== undefined && expectedOwner !== state.policy.owner) throw new Error('Owner changed; reload Tlon settings. Use the ownership endpoint to change administrators.')
    state.policy = { ...next, dmGrants: next.dmGrants ?? state.policy.dmGrants, channelGrants: next.channelGrants ?? state.policy.channelGrants }
    state.revision++
    return status()
  } }
  const importing = async (dryRun = false) => {
    const lines = []
    const code = await run({ client, base: 'http://ship', cookie: '', dryRun, print: (line) => lines.push(line) })
    return { code, output: lines.join('\n') }
  }
  return { state, importing, configures: () => state.calls.filter((method) => method === 'harness/tlon/configure').length }
}
// Another save, as the owner's settings screen would make it.
const edit = (state, change) => {
  Object.assign(state.policy, change(state.policy))
  state.revision++
}

test('the import reads the plugin bucket inside %settings\' desk wrapper and saves once, guarded by revision and owner', async (t) => {
  const ship = fakeShip(t)
  const { code, output } = await ship.importing()
  assert.equal(code, 0)
  assert.equal(ship.configures(), 1)
  assert.deepEqual(ship.state.policy.dmGrants, ['~nec'])
  assert.match(output, /^- DM \| ~nec \| imported$/m)
  assert.match(output, /^imported 1, of 1 items\.$/m)
})

test('the save sends every base field as read, the merged collections, expectedRevision and expectedOwner', async (t) => {
  const policy = {
    response: 'mentions', allowed: ['~wes'], trusted: [{ ship: '~ten', tools: [{ clay: '/harness/lib' }, 'web'] }],
    channels: [rule(lounge, 'all')], dmGrants: ['~dev'], channelGrants: [{ channel: lounge, ships: ['~dev'] }, { channel: club, ships: ['~lux'] }],
  }
  const ship = fakeShip(t, { policy, bucket: settingsOf({ dmAllowlist: ['~nec'], channelRules: { [club]: { allowedShips: ['~nec'] }, [garden]: { mode: 'open' } } }) })
  assert.equal((await ship.importing()).code, 0)
  assert.deepEqual(ship.state.configured, [{
    enabled: true, owner, response: 'mentions', allowed: ['~wes'], trusted: [{ ship: '~ten', tools: [{ clay: '/harness/lib' }, 'web'] }],
    channels: [rule(lounge, 'all'), rule(garden, 'mentions', true)], dmGrants: ['~dev', '~nec'],
    channelGrants: [{ channel: lounge, ships: ['~dev'] }, { channel: club, ships: ['~lux', '~nec'] }],
    expectedRevision: '0v1', expectedOwner: owner,
  }])
})

test('without the plugin\'s settings, or after a failed read, nothing is saved', async (t) => {
  // A ship with no moltbot desk in %settings, and one with another bucket only.
  for (const desk of [{}, { other: { dmAllowlist: ['~nec'] } }]) {
    t.mock.restoreAll()
    const empty = fakeShip(t, { desk })
    const { code, output } = await empty.importing()
    assert.equal(code, 0)
    assert.match(output, /nothing to import/)
    assert.deepEqual(empty.state.calls, [])
  }
  for (const failing of ['settings/desk/moltbot', 'chat/blocked', 'channels/v4/channels']) {
    t.mock.restoreAll()
    const ship = fakeShip(t, { failing })
    await assert.rejects(ship.importing(), /HTTP 500; nothing was imported/, failing)
    assert.equal(ship.configures(), 0, failing)
  }
})

test('a dry run writes nothing, and a second run sends no save', async (t) => {
  const settings = settingsOf({ dmAllowlist: ['~nec'], channelRules: { [club]: { allowedShips: ['~bus'] }, [garden]: { mode: 'open' } }, ownerListenDisabledChannels: [lounge] })
  const ship = fakeShip(t, { bucket: settings })
  const dry = await ship.importing(true)
  assert.equal(dry.code, 0)
  assert.deepEqual(ship.state.calls, ['harness/tlon'])
  assert.match(dry.output, /^Dry run: would import 4, of 4 items\.$/m)
  assert.equal((await ship.importing()).code, 0)
  assert.equal(ship.configures(), 1)
  const again = await ship.importing()
  assert.equal(again.code, 0)
  assert.equal(ship.configures(), 1, 'a second run sends no configure call')
  assert.match(again.output, /^already there 4, of 4 items\.$/m)
})

test('a save refused for a changed revision is retried on the new policy, which keeps the intervening edit', async (t) => {
  let edited = false
  const ship = fakeShip(t, { before: (state) => {
    if (!edited) edit(state, ({ dmGrants }) => ({ dmGrants: [...dmGrants, '~bus'] }))
    edited = true
  } })
  const { code, output } = await ship.importing()
  assert.equal(code, 0)
  assert.equal(ship.configures(), 2)
  assert.deepEqual(ship.state.policy.dmGrants, ['~bus', '~nec'])
  assert.match(output, /retry 1 of 3/)
})

test(`after ${retries} retries refused for a changed revision the import stops, having saved nothing`, async (t) => {
  const ship = fakeShip(t, { before: (state) => edit(state, () => ({})) })
  const { code, output } = await ship.importing()
  assert.equal(code, 1)
  assert.equal(ship.configures(), retries + 1)
  assert.deepEqual(ship.state.policy.dmGrants, [])
  assert.match(output, /Refused: Permissions changed.*Nothing was imported\./)
})

test('an owner change or a disabled hand between tries stops the import', async (t) => {
  for (const change of [{ owner: '~bus' }, { enabled: false }]) {
    t.mock.restoreAll()
    const ship = fakeShip(t, { before: (state) => edit(state, () => change) })
    const { code, output } = await ship.importing()
    assert.equal(code, 1, JSON.stringify(change))
    assert.equal(ship.configures(), 1)
    assert.deepEqual(ship.state.policy.dmGrants, [])
    assert.match(output, /during the import the Tlon hand was/)
  }
})

test('a disabled or ownerless hand, or more rules than the hand holds, refuses before any save', async (t) => {
  for (const policy of [{ enabled: false }, { owner: null }]) {
    t.mock.restoreAll()
    const ship = fakeShip(t, { policy })
    assert.equal((await ship.importing()).code, 1)
    assert.equal(ship.configures(), 0)
  }
  t.mock.restoreAll()
  const full = Array.from({ length: maxRules }, (_, index) => rule(`chat/~marzod/room-${index}`, 'mentions'))
  const ship = fakeShip(t, { policy: { channels: full }, bucket: settingsOf({ channelRules: { [garden]: { mode: 'open' } } }) })
  const { code, output } = await ship.importing()
  assert.equal(code, 1)
  assert.equal(ship.configures(), 0)
  assert.match(output, new RegExp(`needs ${maxRules + 1} channel rules`))
})

test('the only option is --dry-run', () => {
  assert.deepEqual(options([]), { dryRun: false })
  assert.deepEqual(options(['--dry-run']), { dryRun: true })
  assert.equal(options(['--owner', owner]), null)
})

test('the script runs when invoked through a symlink', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'harness-import-unit-'))
  t.after(() => rm(directory, { recursive: true }))
  const link = join(directory, 'import-openclaw-approvals.mjs')
  await symlink(fileURLToPath(new URL('./import-openclaw-approvals.mjs', import.meta.url)), link)
  // Without a cookie the entry fails at once, which shows it ran.
  await assert.rejects(promisify(execFile)(process.execPath, [link], { timeout: 5000, env: { PATH: process.env.PATH } }),
    (error) => error.code === 1 && /Set SHIP_COOKIE/.test(error.stderr))
})
