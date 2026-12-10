// The owner turns owner-listen off and on from its DM with the bot, on three real
// ships: the bot, the peer as its owner and host of TEST_NEST and of a second channel
// in its group, and the guest, unused. With `/owner-listen all off` the owner's
// unmentioned post in TEST_NEST is not heard, while its mention is; with
// `/owner-listen all on` it is heard again; with `/owner-listen <TEST_NEST> off` it is
// not heard in TEST_NEST but is in the second channel. Each command is answered in the
// DM, the saved setting is read back from harness/tlon, and no command starts a turn.
// Last, the owner's mentioned /owner-listen in TEST_NEST gets only a pointer to the DM
// there, before the answer to its next mention, and changes nothing. Restores policy
// and defaults. Leaves the fixture messages and the replies.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { approvalShips } from './lib/approval-ships.mjs'

const marker = `listen-${randomUUID().slice(0, 8)}`
const t = await approvalShips(marker)
const { bot, peer: owner, nest, until, status } = t
const sentText = (label) => `${marker}-${label}`
const group = `${owner.ship}/harness-tests`
const otherName = 'harness-tests-listen'
const other = `chat/${owner.ship}/${otherName}`
// An owner's post in .where, mentioning the bot or not.
const post = (where, text, mention) => t.poke(owner, 'channels', 'channel-action-1', { channel: { nest: where, action: { post: { add: {
  content: [{ inline: [...(mention ? [{ ship: bot.ship }, ' '] : []), text] }], author: owner.ship, sent: Date.now(), kind: '/chat', meta: null, blob: null,
} } } } })
// The owner's command in its DM with the bot, and the bot's reply there.
async function command(text, reply) {
  const start = t.da(Date.now())
  await t.dm(owner, bot, text)
  await until(`the owner's ${text} is answered in its DM`, async () => (await t.dmFromBot(owner, start))
    .some((found) => t.words(found) === reply))
  assert.ok(!await journaled(text), `the owner's ${text} started a turn`)
}
// Whether the bot admitted .text as a turn's input. A model request can quote earlier
// posts, heard or not, in a turn's reference; only a turn's own input is journaled.
async function journaled(text) {
  for (const sid of (await status()).sessions) {
    const events = await t.scry(bot, `harness/events/${sid}`)
    if (events?.some((e) => e.type === 'input' && e.source?.kind === 'hand' && JSON.stringify(e.item).includes(text))) return true
  }
  return false
}
const admitted = (step) => journaled(sentText(step))
// Whether the bot has posted an answer in .where since .start. A settings change can
// end a turn still running, so each step waits for its answer before the next one.
const answeredIn = async (where, start) => Object.entries((await t.scry(bot, `channels/v5/${where}/posts/newest/64/post`))?.posts || {})
  .some(([id, found]) => BigInt(id.replaceAll('.', '')) > start && t.words(found) === `${marker}-answer`)
// An owner's unmentioned post in .where is not heard: its mention after it is, and the
// post itself never is.
async function unheard(label, where, step) {
  const start = t.da(Date.now())
  await post(where, sentText(step), false)
  await post(where, sentText(`mention-${step}`), true)
  await until(`${label}: the owner's later mention is heard`, () => admitted(`mention-${step}`))
  assert.ok(!await admitted(step), `${label}: the unmentioned post was heard`)
  await until(`${label}: the owner's later mention is answered`, () => answeredIn(where, start))
  console.log(`PASS ${label}`)
}
async function heard(label, where, step) {
  const start = t.da(Date.now())
  await post(where, sentText(step), false)
  await until(label, () => admitted(step))
  await until(`${label}: and answered`, () => answeredIn(where, start))
}

try {
  await t.start()
  const hosted = async () => (await t.scry(owner, 'groups/v2/groups'))[group]
  if (!(await hosted())?.channels?.[other]) {
    await t.poke(owner, 'channels', 'channel-action-2', { create: {
      kind: 'chat', name: otherName, group, title: 'Harness owner-listen tests', description: '', meta: null, readers: [], writers: [],
    } })
    await until('the second channel is created', async () => (await hosted())?.channels?.[other])
  }
  const joined = async () => Object.hasOwn(await t.scry(bot, 'channels/v4/channels'), other)
  if (!await joined()) {
    await t.poke(bot, 'channels', 'channel-action-2', { channel: { nest: other, action: { join: group } } })
    await until('the bot joins the second channel', joined)
  }
  await t.client.call('harness/tlon/configure', {
    enabled: true, owner: owner.ship, response: 'mentions', allowed: [], channels: [], trusted: [],
    dmGrants: [], channelGrants: [], ownerListen: true, ownerListenChannels: {},
  })

  await command('/owner-listen all off', 'Global owner-listen is now off.')
  assert.deepEqual([(await status()).policy.ownerListen, (await status()).policy.ownerListenChannels], [false, {}])
  await unheard('with owner-listen all off, the owner\'s unmentioned post is not heard', nest, 'off1')

  await command('/owner-listen all on', 'Global owner-listen is now on.')
  assert.equal((await status()).policy.ownerListen, true)
  await heard('with owner-listen all on, the owner\'s unmentioned post is heard', nest, 'on1')

  await command(`/owner-listen ${nest} off`, `Owner-listen is off in ${nest}.`)
  const quiet = (await status()).policy
  assert.deepEqual([quiet.ownerListen, quiet.ownerListenChannels], [true, { [nest]: false }])
  await heard('with owner-listen off in one channel, the owner is heard in another', other, 'other1')
  await unheard('in the channel turned off the owner\'s unmentioned post is not heard', nest, 'quiet1')

  const inChannel = t.da(Date.now())
  const typed = '/owner-listen all off'
  await post(nest, typed, true)
  await until('the owner\'s /owner-listen in a channel gets a pointer to the DM there', async () => (await t.channelFromBot(inChannel))
    .some((found) => t.words(found) === 'Send /owner-listen in a DM with me.'))
  // One conversation's posts are taken in order: once the owner's next mention is
  // journaled, a turn the command started would be journaled too, and with no such
  // turn the next answer in the channel is that mention's.
  await post(nest, sentText('after-pointer'), true)
  await until('the owner\'s next mention in the channel is admitted', () => admitted('after-pointer'))
  assert.ok(!await journaled(typed), 'the channel\'s /owner-listen started a turn')
  const since = await until('the owner\'s next mention in the channel is answered', async () => {
    const posts = await t.channelFromBot(inChannel)
    return posts.some((found) => t.words(found) === `${marker}-answer`) && posts
  })
  assert.deepEqual(since.sort((a, b) => (BigInt(a.seal.id.replaceAll('.', '')) < BigInt(b.seal.id.replaceAll('.', '')) ? -1 : 1)).map(t.words),
    ['Send /owner-listen in a DM with me.', `${marker}-answer`], 'the bot posted more than the pointer for the channel\'s /owner-listen')
  const unchanged = (await status()).policy
  assert.deepEqual([unchanged.ownerListen, unchanged.ownerListenChannels], [true, { [nest]: false }], 'the channel\'s /owner-listen changed the setting')
} finally {
  await t.stop()
}
