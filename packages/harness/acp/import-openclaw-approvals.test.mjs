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

const policyOf = (policy = {}) => ({ enabled: true, owner, response: 'mentions', allowed: [], channels: [], dmGrants: [], channelGrants: [], trusted: [], ownerListen: true, ownerListenChannels: {}, inviteAllowed: [], ...policy })
// Owner-listen turned off in each of .nests.
const offIn = (...nests) => Object.fromEntries(nests.map((nest) => [nest, false]))
// Settings as %settings holds them on a real ship: channelRules is JSON text.
const settingsOf = ({ channelRules, ...rest } = {}) => ({ ...(channelRules ? { channelRules: JSON.stringify(channelRules) } : {}), ...rest })
const merged = (settings, { policy, blocked = [], held = [lounge, garden, club] } = {}) =>
  merge({ settings: settingsOf(settings), blocked, held: new Set(held), status: { ship: bot, revision: '0v1', policy: policyOf(policy) } })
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

test('an owner-listen opt-out turns it off in the channel as the plugin spelled it after trimming, and writes no rule', () => {
  const result = merged({ ownerListenDisabledChannels: [` CHAT/${owner.toUpperCase()}/garden `] })
  assert.deepEqual(result.policy, policyOf({ ownerListenChannels: offIn(garden) }))
  assert.equal(itemOf(result, garden, 'owner listen off').kind, 'add')
})

test('an opt-out keeps every choice already saved, reports one already off as already there and turns off one chosen on', () => {
  const result = merged({ ownerListenDisabledChannels: [lounge, garden] }, { policy: { ownerListenChannels: { [club]: true, [lounge]: false, [garden]: true } } })
  assert.deepEqual(result.policy.ownerListenChannels, { [club]: true, ...offIn(lounge, garden) })
  assert.deepEqual([lounge, garden].map((nest) => itemOf(result, nest, 'owner listen off').kind), ['already there', 'add'])
})

test('an opt-out turns owner-listen off in a channel that is off or not joined yet and leaves every channel rule as it is', () => {
  const absent = `chat/${owner}/elsewhere`
  const channels = [rule(garden, 'off'), rule(club, 'all')]
  const result = merged({ ownerListenDisabledChannels: [garden, club, absent] }, { policy: { channels } })
  assert.deepEqual(result.policy.channels, channels)
  assert.deepEqual(result.policy.ownerListenChannels, offIn(garden, club, absent))
  assert.ok(result.items.every(({ kind }) => kind === 'add'))
})

test('an opt-out whose channel name the hand cannot read is not carried, and the rest of the import still saves', () => {
  const typed = `chat/${owner}/General`
  const result = merged({ ownerListenDisabledChannels: [typed, garden], dmAllowlist: ['~nec'] })
  assert.deepEqual(result.policy, policyOf({ ownerListenChannels: offIn(garden), dmGrants: ['~nec'] }))
  assert.deepEqual(itemOf(result, typed, 'owner listen off'), { where: typed, what: 'owner listen off', kind: 'not carried', detail: ': not a channel name; channel names are lowercase' })
})

test('ownerListenEnabled false turns owner-listen off, and true or absent never turns it back on', () => {
  const off = merged({ ownerListenEnabled: false })
  assert.deepEqual(off.policy, policyOf({ ownerListen: false }))
  assert.equal(itemOf(off, 'all channels', 'owner listen off').kind, 'add')
  assert.equal(itemOf(merged({ ownerListenEnabled: false }, { policy: { ownerListen: false } }), 'all channels', 'owner listen off').kind, 'already there')
  for (const ownerListenEnabled of [true, undefined]) {
    const kept = merged({ ownerListenEnabled }, { policy: { ownerListen: false } })
    assert.equal(kept.policy.ownerListen, false, String(ownerListenEnabled))
    assert.deepEqual(kept.items, [])
  }
})

test('a channel both open and opted out gets a rule answering everyone at its response and owner-listen off, and an off or everyone channel keeps its rule', () => {
  const both = { channelRules: { [garden]: { mode: 'open' } }, ownerListenDisabledChannels: [garden] }
  assert.deepEqual(merged(both, { policy: { response: 'all' } }).policy.channels, [rule(garden, 'all', true)])
  assert.deepEqual(merged(both, { policy: { channels: [rule(garden, 'all')] } }).policy.channels, [rule(garden, 'all', true)])
  const mentions = merged(both)
  assert.deepEqual([mentions.policy.channels, mentions.policy.ownerListenChannels], [[rule(garden, 'mentions', true)], offIn(garden)])
  assert.equal(itemOf(mentions, garden, 'open').detail, ': rule {response: mentions, everyone: true}')
  for (const policy of [{ channels: [rule(garden, 'off')] }, { response: 'off' }, { channels: [rule(garden, 'mentions', true)] }]) {
    const result = merged(both, { policy })
    assert.deepEqual(result.policy.channels, policyOf(policy).channels)
    assert.notEqual(itemOf(result, garden, 'open').kind, 'add', JSON.stringify(policy))
  }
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
  assert.deepEqual([result.policy.channels, result.policy.ownerListenChannels], [[], offIn(garden)])
  assert.equal(itemOf(result, spelled, 'open').kind, 'not carried')
})

test('default ships are reported and not carried, and group-invite ships other than the owner join the invite list', () => {
  const result = merged({ defaultAuthorizedShips: ['~nec', owner], groupInviteAllowlist: ['~bus', owner] })
  assert.deepEqual(result.policy, policyOf({ inviteAllowed: ['~bus'] }))
  assert.equal(itemOf(result, 'defaultAuthorizedShips', '~nec').kind, 'not carried')
  assert.deepEqual(itemOf(result, 'groupInviteAllowlist', '~bus'), { where: 'groupInviteAllowlist', what: '~bus', kind: 'add', detail: '' })
  assert.deepEqual(itemOf(result, 'groupInviteAllowlist', owner), { where: 'groupInviteAllowlist', what: owner, kind: 'already there', detail: ': the owner' })
  assert.equal(itemOf(result, 'defaultAuthorizedShips', owner).kind, 'already there')
})

test('a group-invite ship already allowed or trusted everywhere is still added, and one already on the invite list is kept', () => {
  const result = merged({ groupInviteAllowlist: ['~wes', '~ten', '~dev'] }, {
    policy: { allowed: ['~wes'], trusted: [{ ship: '~ten', tools: [] }], inviteAllowed: ['~dev', '~lux'] },
  })
  assert.deepEqual(result.policy.inviteAllowed, ['~dev', '~lux', '~wes', '~ten'])
  assert.deepEqual(['~wes', '~ten', '~dev'].map((ship) => itemOf(result, 'groupInviteAllowlist', ship).kind), ['add', 'add', 'already there'])
})

test('a blocked ship and the bot itself are not added to the invite list, even when the blocked ship is allowed', () => {
  const result = merged({ groupInviteAllowlist: ['~bus', '~wes', bot, '~nec'] }, { blocked: ['~bus', '~wes'], policy: { allowed: ['~wes'] } })
  assert.deepEqual(result.policy.inviteAllowed, ['~nec'])
  for (const ship of ['~bus', '~wes']) {
    assert.deepEqual(itemOf(result, 'groupInviteAllowlist', ship), { where: 'groupInviteAllowlist', what: ship, kind: 'not carried', detail: ': blocked in Messenger; unblocking it later does not grant it' })
  }
  assert.deepEqual(itemOf(result, 'groupInviteAllowlist', bot), { where: 'groupInviteAllowlist', what: bot, kind: 'already there', detail: ': the bot itself' })
})

test('a group-invite entry that is no ship is not carried, and the rest still count', () => {
  const result = merged({ groupInviteAllowlist: ['not-a-ship', 7, null, 'NEC'] })
  assert.deepEqual(result.policy, policyOf({ inviteAllowed: ['~nec'] }))
  assert.deepEqual(itemOf(result, 'groupInviteAllowlist', 'not-a-ship'), { where: 'groupInviteAllowlist', what: 'not-a-ship', kind: 'not carried', detail: ': not a ship' })
  assert.equal(result.items.length, 2)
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
  }, ownerListenDisabledChannels: [`notes/${owner}/book`, 'not a nest'] })
  assert.deepEqual(result.policy, policyOf())
  assert.match(itemOf(result, `notes/${owner}/book`, 'open').detail, /notebook/)
  assert.match(itemOf(result, `${owner}/group`, 'open').detail, /a group/)
  assert.match(itemOf(result, absent, 'allowlist').detail, /run the import again after it joins/)
  assert.match(itemOf(result, `notes/${owner}/book`, 'owner listen off').detail, /notebook/)
  assert.equal(itemOf(result, 'not a nest', 'owner listen off').detail, ': not a channel')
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
// policy, keeping per-place grants, the owner-listen fields and the invite list
// when they are left out, and ignoring a field its policy does not have.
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
    const kept = ['dmGrants', 'channelGrants', 'ownerListen', 'ownerListenChannels', 'inviteAllowed']
    state.policy = Object.fromEntries(Object.keys(state.policy).map((field) => [field, kept.includes(field) ? next[field] ?? state.policy[field] : next[field]]))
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
    ownerListen: true, ownerListenChannels: {}, inviteAllowed: [], expectedRevision: '0v1', expectedOwner: owner,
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
  const settings = settingsOf({ dmAllowlist: ['~nec'], channelRules: { [club]: { allowedShips: ['~bus'] }, [garden]: { mode: 'open' } }, ownerListenDisabledChannels: [lounge], ownerListenEnabled: false })
  const ship = fakeShip(t, { bucket: settings })
  const dry = await ship.importing(true)
  assert.equal(dry.code, 0)
  assert.deepEqual(ship.state.calls, ['harness/tlon'])
  assert.match(dry.output, /^Dry run: would import 5, of 5 items\.$/m)
  assert.equal((await ship.importing()).code, 0)
  assert.equal(ship.configures(), 1)
  assert.deepEqual([ship.state.policy.ownerListen, ship.state.policy.ownerListenChannels], [false, offIn(lounge)])
  const again = await ship.importing()
  assert.equal(again.code, 0)
  assert.equal(ship.configures(), 1, 'a second run sends no configure call')
  assert.match(again.output, /^already there 5, of 5 items\.$/m)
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

test('a retry reads again whether the desk has the group invite list, and follows the policy read', async (t) => {
  let upgraded = false
  const ship = fakeShip(t, { bucket: settingsOf({ dmAllowlist: ['~nec'], groupInviteAllowlist: ['~bus'] }), before: (state) => {
    if (!upgraded) edit(state, () => ({ inviteAllowed: [] }))
    upgraded = true
  } })
  delete ship.state.policy.inviteAllowed
  const { code, output } = await ship.importing()
  assert.equal(code, 0)
  assert.equal(ship.configures(), 2)
  assert.ok(!('inviteAllowed' in ship.state.configured[0]), 'the first save follows the first read')
  assert.deepEqual(ship.state.configured[1].inviteAllowed, ['~bus'])
  assert.deepEqual(ship.state.policy.inviteAllowed, ['~bus'])
  assert.match(output, /retry 1 of 3/)
  assert.match(output, /^- groupInviteAllowlist \| ~bus \| imported$/m)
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

test('against a desk without the owner-listen setting, its opt-outs are not carried or sent and the rest is imported', async (t) => {
  const ship = fakeShip(t, { bucket: settingsOf({ dmAllowlist: ['~nec'], ownerListenDisabledChannels: [garden], ownerListenEnabled: false }) })
  delete ship.state.policy.ownerListen
  delete ship.state.policy.ownerListenChannels
  const { code, output } = await ship.importing()
  assert.equal(code, 0)
  assert.equal(ship.configures(), 1)
  assert.ok(ship.state.configured.every((params) => !('ownerListen' in params) && !('ownerListenChannels' in params)))
  assert.deepEqual(ship.state.policy.dmGrants, ['~nec'])
  assert.match(output, new RegExp(`^- ${garden} \\| owner listen off \\| not carried: the desk has no owner-listen setting`, 'm'))
  assert.match(output, /^- all channels \| owner listen off \| not carried: the desk has no owner-listen setting/m)
  assert.match(output, /^imported 1, not carried 2, of 3 items\.$/m)
})

test('against a desk without the group invite list, its ships are not carried or sent and the rest is imported', async (t) => {
  const ship = fakeShip(t, { bucket: settingsOf({ dmAllowlist: ['~nec'], groupInviteAllowlist: ['~bus', owner] }) })
  delete ship.state.policy.inviteAllowed
  const { code, output } = await ship.importing()
  assert.equal(code, 0)
  assert.equal(ship.configures(), 1)
  assert.ok(ship.state.configured.every((params) => !('inviteAllowed' in params)))
  assert.ok(!('inviteAllowed' in ship.state.policy))
  assert.deepEqual(ship.state.policy.dmGrants, ['~nec'])
  assert.match(output, /^- groupInviteAllowlist \| ~bus \| not carried: the desk has no group invite list; update the desk and run the import again$/m)
  assert.match(output, new RegExp(`^- groupInviteAllowlist \\| ${owner} \\| already there: the owner$`, 'm'))
  assert.match(output, /^imported 1, already there 1, not carried 1, of 3 items\.$/m)
})

test('the group invite list is saved through configure and read back on the next run', async (t) => {
  const ship = fakeShip(t, { bucket: settingsOf({ groupInviteAllowlist: ['~bus'] }) })
  const { code, output } = await ship.importing()
  assert.equal(code, 0)
  assert.deepEqual(ship.state.policy.inviteAllowed, ['~bus'])
  assert.match(output, /^- groupInviteAllowlist \| ~bus \| imported$/m)
  const again = await ship.importing()
  assert.equal(ship.configures(), 1, 'a second run sends no configure call')
  assert.match(again.output, /^already there 1, of 1 items\.$/m)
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
