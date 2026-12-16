import assert from 'node:assert/strict'
import { Client, base, cookie } from './lib/ship-client.mjs'

// This changes conversation permissions on the local test ship, then restores them.
assert.equal(new URL(base).hostname, '127.0.0.1', 'Use the local test ship')
const client = new Client()
async function hosted(thread, body) {
  const response = await fetch(`${base}/spider/harness/json/${thread}/json.json`, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(20_000),
  })
  assert.equal(response.status, 200)
  return response.json()
}
assert.equal(client.ship, 'nec', 'This test is scoped to ~nec')
await client.start()
let restore
try {
  const initial = await client.call('harness/tlon/permissions')
  const { owner, ...body } = initial
  const addition = ['~bud', '~bus', '~zod', '~nus'].find(ship => ship !== owner && !body.allowedShips.includes(ship))
  assert.ok(addition, 'The fixture needs a ship that is not yet allowed')
  const allowedShips = [...body.allowedShips, addition]
  const saved = await client.call('harness/tlon/permissions', { ...body, allowedShips })
  restore = body
  assert.deepEqual(new Set(saved.allowedShips), new Set(allowedShips))
  await assert.rejects(client.call('harness/tlon/permissions', body), /changed/i)
  const status = await client.call('harness/tlon')
  await assert.rejects(client.call('harness/tlon/configure', {
    ...status.policy, expectedRevision: initial.revision,
  }), /changed/i)
  const result = await hosted('hosted-permissions', {})
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, saved)
  console.log('Native and hosted permissions share revision-checked state: PASS')

  // Messenger's bot settings send the rules the owner did not touch with the
  // ship list they loaded, beside the edited DM and default lists and the
  // group invite list as loaded.
  const fenced = 'chat/~nec/private'
  const channels = [
    { channel: fenced, response: 'mentions', everyone: false },
    { channel: 'chat/~nec/public', response: 'mentions', everyone: true },
  ]
  await client.call('harness/tlon/permissions', { ...body, revision: saved.revision, channels })
  const loaded = await hosted('hosted-chat-config', {})
  assert.equal(loaded.status, 200)
  const settings = { ...loaded.body }
  delete settings.fromDefaults
  assert.ok(!settings.dmAllowlist.includes(addition))
  assert.deepEqual(settings.channelRules[fenced], { mode: 'allowlist', allowedShips: settings.dmAllowlist })
  const ships = [...settings.dmAllowlist, addition]
  const changed = await hosted('hosted-chat-config', {
    ...settings, dmAllowlist: ships, defaultAuthorizedShips: ships,
  })
  assert.equal(changed.status, 200, JSON.stringify(changed.body))
  assert.deepEqual(new Set(changed.body.dmAllowlist), new Set(ships))
  assert.equal(changed.body.channelRules[fenced].mode, 'allowlist')
  assert.deepEqual(new Set(changed.body.channelRules[fenced].allowedShips), new Set(ships))
  const after = await client.call('harness/tlon/permissions')
  assert.ok(after.allowedShips.includes(addition))
  const byChannel = rules => [...rules].sort((a, b) => a.channel.localeCompare(b.channel))
  assert.deepEqual(byChannel(after.channels), byChannel(channels))
  console.log('The app changes the ship list beside an allowlist rule it did not touch: PASS')
} finally {
  try {
    if (restore) {
      const { revision } = await client.call('harness/tlon/permissions')
      await client.call('harness/tlon/permissions', { ...restore, revision })
    }
  }
  finally { await client.close() }
}
