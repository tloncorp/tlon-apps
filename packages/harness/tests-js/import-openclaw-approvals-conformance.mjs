// The OpenClaw approvals import against fake ships. `~lux` is the bot's owner
// here. The fake ships run no %settings (it comes with %landscape), so a local
// server answers the import's %settings read with the plugin's settings, as
// %settings holds them, and passes its other reads to the ship. A ship the
// settings name is blocked in %chat and two channels are made on the bot's
// ship; the import is dry-run, run and rerun against the Tlon policy. It
// restores the policy and the block; the fixture group stays, on ships kept
// between runs.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, base, cookie } from './lib/ship-client.mjs'
import { run } from '../acp/import-openclaw-approvals.mjs'

const owner = process.env.PEER_SHIP, nest = process.env.TEST_NEST
assert.ok(owner && nest, 'Set PEER_SHIP and TEST_NEST')
const client = new Client()
const bot = `~${client.ship}`
const slug = 'approvals-import', group = `${bot}/${slug}`
const open = `chat/${bot}/${slug}-open`, quiet = `chat/${bot}/${slug}-quiet`
const guest = '~nec', blocked = '~bus', other = '~wes'
let configures = 0, policy, blocking = false
// Counts the saves the import sends, refused ones included.
const counted = { ship: client.ship, call: (method, params) => {
  if (method === 'harness/tlon/configure') configures++
  return client.call(method, params)
} }

const settings = {
  dmAllowlist: [guest, blocked, owner],
  channelRules: JSON.stringify({ [nest]: { mode: 'restricted', allowedShips: [guest, blocked] }, [open]: { mode: 'open' }, [`chat/${bot}/${slug}-missing`]: { allowedShips: [guest] } }),
  ownerListenEnabled: false,
  ownerListenDisabledChannels: [` CHAT/${bot.toUpperCase()}/${slug}-quiet`],
  defaultAuthorizedShips: [other],
  groupInviteAllowlist: [other, owner],
  pendingApprovals: JSON.stringify([{ id: 'a1', type: 'dm', requestingShip: other, timestamp: Date.now() }]),
}

// %settings' answer for the moltbot desk; every other read goes to the ship.
const server = createServer(async (request, response) => {
  if (request.url === '/~/scry/settings/desk/moltbot.json') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ desk: { tlon: settings } }))
    return
  }
  const answer = await fetch(`${base}${request.url}`, { headers: { cookie: request.headers.cookie }, signal: AbortSignal.timeout(15_000) })
  response.writeHead(answer.status, { 'content-type': 'application/json' }).end(await answer.text())
})
let stand

async function scry(path) {
  const response = await fetch(`${base}/~/scry/${path}.json`, { headers: { cookie }, signal: AbortSignal.timeout(15_000) })
  assert.ok(response.ok, `${path}: HTTP ${response.status}`)
  return response.json()
}
async function until(label, check) {
  const end = Date.now() + 90_000
  while (Date.now() < end) {
    if (await check()) return
    await sleep(250)
  }
  throw new Error(`Timed out: ${label}`)
}
const isBlocked = async () => (await scry('chat/blocked')).includes(blocked)
const held = async () => Object.keys(await scry('channels/v4/channels'))
const status = () => client.call('harness/tlon')
async function importing(dryRun = false) {
  configures = 0
  const lines = []
  const code = await run({ client: counted, base: stand, cookie, dryRun, print: (line) => { console.log(line); lines.push(line) } })
  const output = lines.join('\n')
  assert.ok(!output.includes(cookie.split('=')[1]), 'the import never prints the cookie')
  return { code, output }
}
const line = (output, where, what) => output.split('\n').find((text) => text.startsWith(`- ${where} | ${what} |`))

await client.start()
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  stand = `http://127.0.0.1:${server.address().port}`
  policy = (await status()).policy
  // The bot's own channels, one open in OpenClaw and one with owner-listen off.
  if (!(await scry('groups/v2/groups'))[group]) {
    const response = await fetch(`${base}/spider/groups/group-create-thread/group-create-1/group-ui-2.json`, {
      method: 'POST', headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ groupId: group, meta: { title: slug }, guestList: [], channels: [] }), signal: AbortSignal.timeout(30_000),
    })
    assert.ok(response.ok, `create group: HTTP ${response.status}`)
    await until('fixture group created', async () => (await scry('groups/v2/groups'))[group])
  }
  for (const channel of [open, quiet]) {
    if ((await held()).includes(channel)) continue
    await client.pokeAgent('channels', 'channel-action-2', { create: {
      kind: 'chat', name: channel.split('/')[2], group, title: channel.split('/')[2], description: '', meta: null, readers: [], writers: [],
    } })
    await until(`${channel} created`, async () => (await held()).includes(channel))
  }
  assert.ok((await held()).includes(nest), 'the bot holds the owner\'s channel')

  await client.call('harness/tlon/configure', { enabled: true, owner, response: 'mentions', allowed: [], channels: [], trusted: [], dmGrants: [], channelGrants: [], ownerListen: true, ownerListenChannels: {}, inviteAllowed: [] })
  blocking = true
  await client.pokeAgent('chat', 'chat-block-ship', { ship: blocked })
  await until(`${blocked} blocked`, isBlocked)

  console.log('--- dry run')
  const before = await status()
  const dry = await importing(true)
  assert.equal(dry.code, 0)
  for (const [where, what] of [['DM', guest], [nest, guest], [open, 'open'], [quiet, 'owner listen off'], ['all channels', 'owner listen off'], ['groupInviteAllowlist', other]]) assert.match(line(dry.output, where, what), /\| would import/, `${where} ${what}`)
  assert.match(line(dry.output, open, 'open'), /rule \{response: mentions, everyone: true\}$/)
  assert.match(line(dry.output, 'DM', blocked), /\| not carried: blocked/)
  assert.match(line(dry.output, nest, blocked), /\| not carried: blocked/)
  assert.match(line(dry.output, `chat/${bot}/${slug}-missing`, 'allowlist'), /run the import again after it joins/)
  assert.match(line(dry.output, 'defaultAuthorizedShips', other), /\| not carried/)
  assert.match(line(dry.output, 'groupInviteAllowlist', owner), /\| already there: the owner$/)
  assert.match(dry.output, /^1 pending approval requests are dropped\.$/m)
  assert.match(dry.output, /^Dry run: would import 6, already there 2, not carried 4, of 12 items\.$/m)
  const after = await status()
  assert.equal(after.revision, before.revision, '--dry-run saves nothing')

  console.log('--- import')
  const first = await importing()
  assert.equal(first.code, 0)
  assert.equal(configures, 1)
  assert.match(first.output, /^imported 6, already there 2, not carried 4, of 12 items\.$/m)
  const saved = (await status()).policy
  assert.deepEqual(saved.dmGrants, [guest])
  assert.deepEqual(saved.channelGrants, [{ channel: nest, ships: [guest] }])
  assert.deepEqual(saved.channels, [{ channel: open, response: 'mentions', everyone: true }])
  assert.deepEqual([saved.ownerListen, saved.ownerListenChannels], [false, { [quiet]: false }])
  assert.deepEqual(saved.inviteAllowed, [other])
  assert.deepEqual([saved.enabled, saved.owner, saved.response, saved.allowed, saved.trusted], [true, owner, 'mentions', [], []])
  assert.ok(await isBlocked(), 'the import leaves the block as it is')

  console.log('--- second run')
  const revision = (await status()).revision
  const second = await importing()
  assert.equal(second.code, 0)
  assert.equal(configures, 0, 'a second run sends no configure call')
  assert.match(second.output, /^already there 8, not carried 4, of 12 items\.$/m)
  assert.equal((await status()).revision, revision)
  console.log('import-openclaw-approvals conformance passed')
} finally {
  if (blocking) await client.pokeAgent('chat', 'chat-unblock-ship', { ship: blocked })
  if (policy) await client.call('harness/tlon/configure', policy)
  await client.close()
  server.close()
  if (blocking) await until(`${blocked} unblocked`, async () => !(await isBlocked()))
}
