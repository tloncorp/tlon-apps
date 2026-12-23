// ~zod is the bot, the peer (~lux) its owner and the host of TEST_NEST, and the
// guest (~nec) an allowed ship. The owner is heard without a mention in a
// channel it hosts while owner-listen is on and the owner has not turned it
// off there, whatever the channel's rule; a guest is not.
// A local provider records each turn's input, instructions and quiet line, can hold turns,
// answers NO_REPLY to the steps it is told to and rejects the requests for
// others. For a noted step it first writes a status sentence beside a tool
// call, then holds the turn's next request until release() and ends it quietly
// or with a rejection. Restores defaults and policy; test messages remain.
import assert from 'node:assert/strict'
import { text as readText } from 'node:stream/consumers'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, readCookie, base, cookie } from './lib/ship-client.mjs'
import { authorShip } from './lib/author.mjs'

const nest = process.env.TEST_NEST, peerUrl = process.env.PEER_URL, guestUrl = process.env.GUEST_URL
assert.ok(nest && peerUrl && guestUrl && process.env.PEER_COOKIE && process.env.GUEST_COOKIE,
  'Set TEST_NEST, PEER_URL, PEER_COOKIE, GUEST_URL and GUEST_COOKIE')
const name = (auth) => auth.split('=')[0].slice('urbauth-'.length)
const owner = { url: peerUrl, cookie: await readCookie(process.env.PEER_COOKIE) }
const guest = { url: guestUrl, cookie: await readCookie(process.env.GUEST_COOKIE) }
owner.ship = name(owner.cookie); guest.ship = name(guest.cookie)
const client = new Client(), ship = `~${client.ship}`, marker = `heard-${randomUUID().slice(0, 8)}`
assert.equal(new Set([ship, owner.ship, guest.ship]).size, 3, 'The bot, owner and guest are three ships')
assert.equal(nest.split('/')[1], owner.ship, 'The owner hosts TEST_NEST')
const failures = [], inputs = [], references = [], systems = [], hinted = [], held = [], silent = new Set(), rejected = new Set()
const noted = new Map(), said = new Map()
let event = 0, holding = () => false, defaults, policy

// Each turn answers every step its new input names. A held turn waits until
// release() opens it. A turn's public reference repeats earlier posts, heard or
// not, so it is not part of the input.
const words = (content) => typeof content === 'string' ? content : JSON.stringify(content ?? '')
const reference = /^(Recent public channel activity, oldest first\.|Public thread reference\.|\[Recent activity in other Tlon conversations|\[Tlon workspace context|Contact reference:|Workspace rule,)/
// An unmentioned turn's quiet line is user context before its input, in the
// message recalled memory uses when there is one, so it is not part of the input.
const instruction = 'The latest message in this conversation does not mention you. If it is not meant for you and needs nothing from you, reply with exactly NO_REPLY and nothing else.'
const stepsIn = (text) => [...text.matchAll(new RegExp(`${marker}-(\\w+)`, 'g'))].map((m) => m[1])
const server = createServer(async (req, res) => {
  try {
    const body = JSON.parse(await readText(req))
    const last = body.messages.findLastIndex((m) => m.role === 'assistant')
    const added = body.messages.slice(last + 1).filter((m) => m.role === 'user').map((m) => words(m.content))
    hinted.push(added.some((text) => text.includes(instruction)))
    const input = added.map((text) => text.replace(instruction, '')).filter((text) => text.trim() && !reference.test(text)).join('\n')
    const steps = stepsIn(input)
    inputs.push(input)
    references.push(added.filter((text) => reference.test(text)).join('\n'))
    systems.push(words(body.messages.find((m) => m.role === 'system')?.content))
    if (steps.some((step) => holding(step))) await new Promise((resolve) => held.push(resolve))
    const after = body.messages.at(-1)?.role === 'tool' && body.messages.at(-1).tool_call_id?.match(new RegExp(`^${marker}-(\\w+)-call$`))?.[1]
    if (noted.has(after)) {
      await new Promise((resolve) => held.push(resolve))
      if (noted.get(after) === 'reject') {
        res.writeHead(400, { 'content-type': 'application/json' })
        return res.end(JSON.stringify({ error: { message: 'fixture rejected the request' } }))
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'NO_REPLY' } }], usage: { prompt_tokens: 20, completion_tokens: 10 } }))
    }
    const note = steps.find((step) => noted.has(step))
    if (note) {
      const call = { id: `${marker}-${note}-call`, type: 'function', function: { name: 'current_time', arguments: '{}' } }
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: said.get(note), tool_calls: [call] } }], usage: { prompt_tokens: 20, completion_tokens: 10 } }))
    }
    // The quoted /stop carries no step; its answer is named for it.
    if (input.includes(`${owner.ship}: /stop`)) steps.push('quoted')
    if (steps.some((step) => rejected.has(step))) {
      res.writeHead(400, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ error: { message: 'fixture rejected the request' } }))
    }
    const content = steps.some((step) => silent.has(step)) ? 'NO_REPLY'
      : steps.length ? steps.map((step) => `${marker}-${step}-ok`).join(' ') : 'NO_STEP'
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content } }], usage: { prompt_tokens: 20, completion_tokens: 10 } }))
  } catch (error) { failures.push(error); res.writeHead(500); res.end('fixture error') }
})
function release() {
  holding = () => false
  for (const resolve of held.splice(0)) resolve()
}
const requested = (step) => inputs.some((input) => stepsIn(input).includes(step))
// The instructions of the model request for .step's turn.
const instructions = (step) => systems[inputs.findIndex((input) => stepsIn(input).includes(step))]
// Whether the model request for .step's turn carries the quiet line.
const quietFor = (step) => hinted[inputs.findIndex((input) => stepsIn(input).includes(step))]

async function poke(who, app, mark, json) {
  const res = await fetch(`${who.url}/~/channel/${marker}-${who.ship.slice(1)}`, { method: 'PUT', headers: { cookie: who.cookie, 'content-type': 'application/json' },
    body: JSON.stringify([{ id: ++event, action: 'poke', ship: who.ship.slice(1), app, mark, json }]), signal: AbortSignal.timeout(15000) })
  assert.ok(res.ok, `poke as ${who.ship}: ${res.status}`)
}
async function scry(who, path) {
  const res = await fetch(`${who.url}/~/scry/${path}.json`, { headers: { cookie: who.cookie }, signal: AbortSignal.timeout(15000) })
  assert.ok(res.ok, `scry ${path}: ${res.status}`); return res.json()
}
const post = (who, inline, blob = null) => poke(who, 'channels', 'channel-action-1', { channel: { nest, action: { post: { add: {
  content: [{ inline }], author: who.ship, sent: Date.now(), kind: '/chat', meta: null, blob,
} } } } })
const da = () => (((BigInt(Date.now()) * (1n << 64n)) / 1000n) + 170141184475152167957503069145530368000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const dm = (who, text, blob = null) => poke(who, 'chat', 'chat-dm-action-2', { ship, diff: { id: `${who.ship}/${da()}`, delta: { add: { time: null, essay: {
  content: [{ inline: [text] }], author: who.ship, sent: Date.now(), kind: '/chat', meta: null, blob,
} } } } })
const bot = { url: base, cookie }
const computing = async () => (await scry(owner, 'presence/v1/init')).init?.[`/channel/${nest}`]?.computing?.[ship]
const botPosts = async () => Object.entries((await scry(owner, `channels/v5/${nest}/posts/newest/64/post`)).posts)
  .filter(([, p]) => authorShip(p?.essay?.author) === ship).map(([id, p]) => [id, JSON.stringify(p.essay.content)])
// The bot's own %channels copy holds the post, so its Activity row exists.
const onBot = async (step) => Object.values((await scry(bot, `channels/v5/${nest}/posts/newest/64/post`)).posts)
  .some((p) => JSON.stringify(p?.essay?.content).includes(`${marker}-${step} `))
const answered = async (step) => Object.values((await scry(owner, `channels/v5/${nest}/posts/newest/64/post`)).posts)
  .some((p) => authorShip(p?.essay?.author) === ship && JSON.stringify(p.essay.content).includes(`${marker}-${step}-ok`))
const dmAnswered = async (step, who = guest) => Object.values((await scry(who, `chat/v4/dm/${ship}/writs/newest/32/light`)).writs || {})
  .some((p) => authorShip(p?.essay?.author) === ship && JSON.stringify(p.essay.content).includes(`${marker}-${step}-ok`))
// The bot's admitted input for .step, from the events of its conversations.
async function admitted(step) {
  for (const sid of (await client.call('harness/tlon')).sessions) {
    const res = await fetch(`${base}/~/scry/harness/events/${sid}.json`, { headers: { cookie }, signal: AbortSignal.timeout(15000) })
    if (!res.ok) continue
    const found = (await res.json()).findLast((e) => e.type === 'input' && e.source?.kind === 'hand' && JSON.stringify(e.item).includes(`${marker}-${step}`))
    if (found) return { ...found, sid }
  }
}
async function until(label, check, timeout = 60000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (failures.length) throw new AggregateError(failures)
    if (await check()) { console.log(`PASS ${label}`); return }
    await sleep(250)
  }
  throw new Error(`Timed out: ${label}`)
}
// The cursor reads Activity in order. Once .steps are in the bot's own copy of
// the channel, a later mention gets a later Activity row, so when it is
// answered, with nothing pending, every earlier post has been read and every
// turn admitted before it has reached the model.
async function settle(sentinel, steps = []) {
  for (const step of steps) await until(`${step} reached the bot`, () => onBot(step))
  await post(owner, [{ ship }, ` ${marker}-${sentinel}`])
  await until(`${sentinel}: a later mention is answered`, () => answered(sentinel), 120000)
  await until(`${sentinel}: the queue has drained`, async () => {
    const status = await client.call('harness/tlon')
    return !status.catchingUp && status.pending === 0
  })
  await sleep(2000)
}
// A post that was not heard has had no model turn and no answer.
async function unheard(label, steps) {
  for (const step of steps) {
    assert.ok(!requested(step), `${label}: ${step} reached the model`)
    assert.ok(!await answered(step), `${label}: ${step} was answered`)
  }
  console.log(`PASS ${label}`)
}

try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); await client.start()
  defaults = await client.call('harness/defaults'); policy = (await client.call('harness/tlon')).policy
  await client.call('harness/defaults/configure', { config: { ...defaults, url: `http://127.0.0.1:${server.address().port}/completions`, model: 'fixture', key: '', headers: [], tools: [] } })
  const elsewhere = { channel: `chat/${owner.ship}/elsewhere`, response: 'all', everyone: false }
  await client.call('harness/tlon/configure', { enabled: true, owner: owner.ship, response: 'mentions', allowed: [guest.ship], channels: [elsewhere], trusted: [], ownerListen: true, ownerListenChannels: {} })

  await post(owner, [`${marker}-owner1 plain owner post`])
  await until('the owner is answered without a mention in a channel it hosts', () => answered('owner1'))
  assert.ok(inputs.some((input) => input.includes(`${owner.ship}: ${marker}-owner1`)), 'the owner\'s post reaches the model with its speaker')
  assert.ok(inputs.every((input, i) => !stepsIn(input).includes('owner1') || !stepsIn(references[i]).includes('owner1')), 'the owner\'s post is not repeated in its own reference')

  // The app's setup request: the receipt rides in the post's blob, and the
  // model gets the setup prompt with its client context.
  const receipt = [{ type: 'tlon-agent-intro-request', version: 1, groupId: `${owner.ship}/harness-tests`, clientLocale: `${marker}-setup1` }]
  const firstDm = [{ ...receipt[0], isFirstGroup: true, clientLocale: `${marker}-setupdm` }]
  await dm(owner, '', JSON.stringify(firstDm))
  await until('the hidden first DM gets a greeting', () => dmAnswered('setupdm', owner))
  assert.ok(inputs.some((input) => input.includes('The owner opens Sato setup') && stepsIn(input).includes('setupdm')), 'the empty DM reaches the model as setup')

  await post(owner, ['Let\'s get set up.'], JSON.stringify(receipt))
  await until('a setup request in the channel is answered', () => answered('setup1'))
  assert.ok(inputs.some((input) => input.includes('The owner opens Sato setup') && stepsIn(input).includes('setup1')), 'the setup request reaches the model as setup, from its receipt')
  await post(owner, [{ ship }, ` ${marker}-after1`])
  await until('the next mention after setup is answered', () => answered('after1'))

  await post(guest, [`${marker}-guest1 plain guest post`])
  await settle('settle1', ['guest1'])
  await unheard('an allowed guest without a mention is not heard', ['guest1'])

  // A quoted /stop is the owner's words, not a command: the running turn ends
  // with its answer, and the quote reaches the model attributed.
  holding = (step) => step === 'held1'
  await post(owner, [`${marker}-held1 a long question`])
  await until('held1 reached the model', () => requested('held1'))
  await post(owner, [{ blockquote: ['/stop'] }])
  await sleep(3000)
  release()
  await until('a quoted /stop does not stop the running turn', () => answered('held1'))
  await until('a quoted /stop reaches the model as attributed text', () => inputs.some((input) => input.includes(`${owner.ship}: /stop`)))
  await until('the quoted /stop is answered', () => answered('quoted'))

  // A burst of unmentioned owner lines never holds the cursor: a DM from the
  // guest is answered while the channel's turn is still held, and lines that
  // found no room are dropped, never answered later.
  const burst = Array.from({ length: 12 }, (_, i) => `b${i + 1}`)
  holding = (step) => burst.includes(step)
  const baseline = new Set((await botPosts()).map(([id]) => id))
  for (const step of burst) await post(owner, [`${marker}-${step} burst line`])
  await until('the burst reached the model', () => burst.some(requested))
  await dm(guest, `${marker}-dm1 a direct message`)
  await until('the guest\'s DM is answered while the channel is held', () => dmAnswered('dm1'), 90000)
  assert.ok(held.length > 0, 'the channel still had a held turn when the DM was answered')
  release()
  await settle('settle2', burst)
  const dropped = burst.filter((step) => !requested(step))
  assert.ok(dropped.length > 0, `some burst lines found no room: all of ${burst} reached the model`)
  await unheard(`burst lines that found no room are never answered (${dropped.join(', ')})`, dropped)
  const accepted = burst.filter(requested)
  for (const step of accepted) await until(`${step} is answered`, () => answered(step))
  // Accepted lines queued behind the held turn start in order, each leaving
  // itself and every line still queued behind it out of its reference.
  const turns = inputs.map((input, i) => ({ own: stepsIn(input), shown: stepsIn(references[i]) }))
    .filter((turn) => turn.own.some((step) => accepted.includes(step)))
  turns.forEach((turn, i) => {
    const waiting = turns.slice(i).flatMap((later) => later.own)
    assert.ok(!turn.shown.some((step) => waiting.includes(step)), `the turn for ${turn.own} repeats a waiting line in its reference: ${turn.shown}`)
  })
  console.log('PASS no burst line is repeated in its own reference or in one taken while it waited')
  // Every bot post since the burst answers accepted lines or the sentinel and
  // nothing else: no refusal notice or other reply to a dropped line.
  const expected = new Set([...accepted, 'settle2'])
  for (const [id, text] of (await botPosts()).filter(([id]) => !baseline.has(id))) {
    const steps = [...text.matchAll(new RegExp(`${marker}-(\\w+)-ok`, 'g'))].map((m) => m[1])
    assert.ok(steps.length > 0 && steps.every((step) => expected.has(step)), `unexpected bot post ${id} after the burst: ${text}`)
  }
  console.log('PASS the burst left no bot post but answers to accepted lines and the sentinel')

  // The owner's unmentioned remark is answered NO_REPLY: its run completes
  // with no publication, its report says no_reply, nothing is posted, and the
  // next message is answered. The same answer to a mention is posted. Only the
  // unmentioned turn's request tells the model it may stay quiet, and both
  // requests have the same system message.
  silent.add('quiet1'); silent.add('quiet2')
  const quietBaseline = new Set((await botPosts()).map(([id]) => id))
  await post(owner, [`${marker}-quiet1 a remark for someone else`])
  let quiet
  await until('quiet1 was admitted as heard without a mention', async () => (quiet = await admitted('quiet1')))
  assert.ok(quiet.source.event.startsWith('unaddressed/owner/'), `quiet1 event id: ${quiet.source.event}`)
  await until('quiet1: its run completed', async () => (await client.call('harness/hand', { status: { binding: quiet.source.binding } }))
    .observations.some((o) => o.inputId === quiet.id && o.phase === 'completed'))
  await assert.rejects(client.call('harness/hand', { effect: { hand: 'tlon', effect: quiet.id } }), /Unknown effect/)
  const quietReport = await client.call('harness/session/runs', { sessionId: quiet.sid, lensId: quiet.id })
  assert.equal(quietReport.status, 'no_reply')
  assert.equal(quietReport.delivery, undefined)
  assert.deepEqual((await botPosts()).filter(([id]) => !quietBaseline.has(id)), [], 'a bot post appeared for quiet1')
  console.log('PASS an unmentioned remark answered NO_REPLY has no publication and nothing is posted')
  await post(owner, [`${marker}-owner3 plain owner post`])
  await until('the next message after a quiet turn is answered', () => answered('owner3'))
  await post(owner, [{ ship }, ` ${marker}-quiet2`])
  await until('NO_REPLY to a mention is posted', async () => (await botPosts())
    .some(([id, text]) => !quietBaseline.has(id) && text.includes('NO_REPLY')))
  assert.equal(quietFor('quiet1'), true, 'the unmentioned turn is told it may stay quiet')
  assert.equal(quietFor('quiet2'), false, 'the mentioned turn is not told it may stay quiet')
  assert.equal(instructions('quiet1'), instructions('quiet2'), 'mention status does not change the system message')
  assert.ok(!instructions('quiet1').includes(instruction), 'the quiet line is not in the system message')
  console.log('PASS only the unmentioned turn is told it may stay quiet')
  const status = 'Before you call tools, write one short sentence, under 80 characters, saying what you are about to do, then continue.'
  assert.ok(instructions('quiet2').includes(status), 'a Tlon conversation turn asks for a status line')
  console.log('PASS a Tlon conversation turn asks for a status line')
  assert.ok(!(await client.call('harness/session/config', { sessionId: quiet.sid })).system.includes(status), 'the status line is not saved')

  // On an unmentioned remark the sentence beside a tool call shows as the
  // bot's status and clears; it is not posted, and neither is the quiet answer
  // or the failure that ends the turn.
  for (const [step, end] of [['note1', 'quiet'], ['note2', 'reject']]) {
    noted.set(step, end); said.set(step, `Checking the clock NOTE_SAID_${step}_${Date.now()}`)
    const noteBaseline = new Set((await botPosts()).map(([id]) => id))
    await post(owner, [`${marker}-${step} a remark for someone else`])
    let note
    await until(`${step} was admitted as heard without a mention`, async () => (note = await admitted(step)))
    assert.ok(note.source.event.startsWith('unaddressed/owner/'), `${step} event id: ${note.source.event}`)
    await until(`${step}: the status sentence shows while the turn's next request is held`, async () => (await computing())?.display.text === said.get(step))
    release()
    const phase = end === 'quiet' ? 'completed' : 'failed'
    await until(`${step}: its run ${phase} with no publication`, async () => (await client.call('harness/hand', { status: { binding: note.source.binding } }))
      .observations.some((o) => o.inputId === note.id && o.phase === phase))
    await assert.rejects(client.call('harness/hand', { effect: { hand: 'tlon', effect: note.id } }), /Unknown effect/)
    await until(`${step}: the status clears`, async () => !await computing())
    assert.deepEqual((await botPosts()).filter(([id]) => !noteBaseline.has(id)), [], `a bot post appeared for ${step}`)
  }
  for (const [, text] of await botPosts()) assert.ok(!text.includes('NOTE_SAID_'), `a status sentence was posted: ${text}`)
  console.log('PASS a status sentence on an unmentioned remark shows, clears and is not posted')

  // A provider error on the owner's unmentioned remark is not posted: the run
  // fails with no publication and the run report keeps the error. The same
  // error on a mention is not posted either: only the owner can fix it, so the
  // owner is told by DM, once per channel per fifteen minutes.
  const rejection = 'The model provider rejected the request format or options.'
  rejected.add('broken1'); rejected.add('broken2'); rejected.add('broken3')
  const brokenBaseline = new Set((await botPosts()).map(([id]) => id))
  await post(owner, [`${marker}-broken1 a remark for someone else`])
  let broken
  await until('broken1 was admitted as heard without a mention', async () => (broken = await admitted('broken1')))
  assert.ok(broken.source.event.startsWith('unaddressed/owner/'), `broken1 event id: ${broken.source.event}`)
  await until('broken1: its run failed', async () => (await client.call('harness/hand', { status: { binding: broken.source.binding } }))
    .observations.some((o) => o.inputId === broken.id && o.phase === 'failed'))
  await assert.rejects(client.call('harness/hand', { effect: { hand: 'tlon', effect: broken.id } }), /Unknown effect/)
  assert.deepEqual((await botPosts()).filter(([id]) => !brokenBaseline.has(id)), [], 'a bot post appeared for broken1')
  const report = await client.call('harness/session/runs', { sessionId: broken.sid, lensId: broken.id })
  assert.equal(report.status, 'error')
  assert.ok(report.error.startsWith(rejection), `broken1 run error: ${report.error}`)
  assert.equal(report.delivery, undefined)
  console.log('PASS a provider error on an unmentioned remark has no publication, is reported and is not posted')
  const told = `⚠️ A request from ${owner.ship} in ${nest} failed. ${rejection} The owner can inspect the session details and check model compatibility.`
  const plain = (content) => content.flatMap((verse) => verse.inline || []).map((item) => typeof item === 'string' ? item : item.ship ?? '').join('')
  const notices = async () => !(await scry(bot, 'chat/dm')).includes(owner.ship) ? []
    : Object.values((await scry(bot, `chat/v4/dm/${owner.ship}/writs/newest/64/light`))?.writs || {}).filter((writ) => authorShip(writ.essay?.author) === ship && plain(writ.essay.content).startsWith(`⚠️ A request from ${owner.ship} in ${nest} failed.`))
  // The window lives in the bot's notice feed, which the runner's reset
  // empties; DMs from an earlier run stay in chat history but hold no window.
  const windows = (await client.call('harness/tlon')).events.filter((e) => e.kind === 'failure-notice' && e.address === nest)
  assert.deepEqual(windows, [], `a failure-notice window may be live for ${nest}; reset Harness state first`)
  const seen = new Set((await notices()).map((writ) => writ.seal.id))
  for (const step of ['broken2', 'broken3']) {
    await post(owner, [{ ship }, ` ${marker}-${step}`])
    let failed
    await until(`${step} was admitted`, async () => (failed = await admitted(step)))
    await until(`${step}: its failure notice was withheld`, async () => (await client.call('harness/hand', { effect: { hand: 'tlon', effect: failed.id } })).status === 'abandoned')
    const effect = await client.call('harness/hand', { effect: { hand: 'tlon', effect: failed.id } })
    assert.equal(effect.resolutions.at(-1).reason, 'The failure notice was withheld from the channel.')
    if (step === 'broken2') await until('the owner is told of a provider error on a mention by DM', async () => (await notices()).some((writ) => !seen.has(writ.seal.id)))
  }
  await sleep(3000)
  const sent = (await notices()).filter((writ) => !seen.has(writ.seal.id))
  assert.deepEqual(sent.map((writ) => writ.essay.content), [[{ inline: [told] }]], 'one literal DM to the owner, for the first failure')
  assert.deepEqual((await botPosts()).filter(([id]) => !brokenBaseline.has(id)), [], 'a bot post appeared for a failed mention')
  console.log('PASS a provider error on a mention is withheld from the channel and the owner is told once')
  // Later turns carry the failed lines in their input; answer them.
  rejected.clear()

  // The one-channel call sets this channel's own rule and nothing else,
  // owner-listen included. The rule does not make the owner need a mention,
  // and the guest keeps its access.
  const before = await client.call('harness/tlon')
  await assert.rejects(client.call('harness/tlon/channel/configure', {
    channel: nest, rule: { response: 'mentions', everyone: false }, expectedRevision: 'stale',
  }), /changed/i)
  await client.call('harness/tlon/channel/configure', {
    channel: nest, rule: { response: 'mentions', everyone: false }, expectedRevision: before.revision,
  })
  const after = (await client.call('harness/tlon')).policy
  const rule = { channel: nest, response: 'mentions', everyone: false }
  assert.deepEqual({ ...after, channels: [] }, { ...before.policy, channels: [] }, 'only channels changed')
  const rules = (list) => new Set(list.map((r) => `${r.channel} ${r.response} ${r.everyone}`))
  assert.deepEqual(rules(after.channels), rules([elsewhere, rule]), 'one channel gained its own rule')
  await post(owner, [`${marker}-owner2 plain owner post`])
  await until('with its own mentions rule the owner is still heard without a mention', () => answered('owner2'))
  await post(guest, [{ ship }, ` ${marker}-guest2`])
  await until('the guest is still answered when it mentions the bot', () => answered('guest2'))
  const ruled = await client.call('harness/tlon')
  await client.call('harness/tlon/channel/configure', { channel: nest, rule: null, expectedRevision: ruled.revision })
  assert.deepEqual({ ...(await client.call('harness/tlon')).policy, channels: [] }, { ...ruled.policy, channels: [] }, 'removing the rule changed only channels')
  await post(owner, [`${marker}-owner4 plain owner post`])
  await until('with the rule removed the owner is still heard without a mention', () => answered('owner4'))

  // Turning owner-listen off in the channel makes the owner need a mention
  // there; turning it back on hears the owner again.
  await client.call('harness/tlon/configure', { ...after, ownerListenChannels: { [nest]: false } })
  const chosenOff = (await client.call('harness/tlon')).policy
  assert.deepEqual([chosenOff.ownerListen, chosenOff.ownerListenChannels], [true, { [nest]: false }])
  await post(owner, [`${marker}-chosenoff1 plain owner post`])
  await settle('settle3', ['chosenoff1'])
  await unheard('with owner-listen off in the channel the owner needs a mention, and a mention is answered', ['chosenoff1'])
  await client.call('harness/tlon/configure', { ...after, ownerListenChannels: { [nest]: true } })
  await post(owner, [`${marker}-chosenon1 plain owner post`])
  await until('with owner-listen on in the channel again, the owner is heard without a mention', () => answered('chosenon1'))

  // With the switch off the owner needs a mention in every channel; the
  // owner's DM is still answered. A save that leaves the keys out keeps them.
  await client.call('harness/tlon/configure', { ...after, ownerListen: false, ownerListenChannels: { [nest]: true } })
  const { ownerListen, ownerListenChannels, ...kept } = after
  await client.call('harness/tlon/configure', kept)
  const switched = (await client.call('harness/tlon')).policy
  assert.deepEqual([switched.ownerListen, switched.ownerListenChannels], [false, { [nest]: true }], 'a save without the keys keeps them')
  await post(owner, [`${marker}-switch1 plain owner post`])
  await settle('settle4', ['switch1'])
  await unheard('with owner-listen off the owner needs a mention', ['switch1'])
  await dm(owner, `${marker}-dm2 a direct message`)
  await until('with owner-listen off the owner\'s DM is answered', () => dmAnswered('dm2', owner))
  // Switching back on hears the owner again, and keeps the owner's choices.
  const choices = { [`chat/${owner.ship}/elsewhere`]: false }
  await client.call('harness/tlon/configure', { ...after, ownerListen: false, ownerListenChannels: choices })
  await client.call('harness/tlon/configure', { ...after, ownerListen: true, ownerListenChannels: undefined })
  assert.deepEqual((await client.call('harness/tlon')).policy.ownerListenChannels, choices, 'switching on keeps the choices')
  await post(owner, [`${marker}-switch2 plain owner post`])
  await until('switched back on, the owner is heard without a mention', () => answered('switch2'))

  // A channel turned off that the owner hosts answers the owner, with or
  // without a mention, and its reply is posted there; the guest stays
  // unanswered even when it mentions the bot.
  const off = { channel: nest, response: 'off', everyone: true }
  await client.call('harness/tlon/configure', { ...after, channels: [elsewhere, off], ownerListen: true, ownerListenChannels: {} })
  await post(owner, [`${marker}-off1 plain owner post`])
  await until('in an off channel the owner hosts the owner is heard without a mention', () => answered('off1'))
  await post(guest, [{ ship }, ` ${marker}-guest3 a mention`])
  await settle('settle5', ['guest3'])
  await unheard('in an off channel the guest is not answered even when it mentions the bot', ['guest3'])
  assert.deepEqual(failures, [])
  console.log(JSON.stringify({ ok: true, dropped }))
} finally {
  release()
  if (defaults) await client.call('harness/defaults/configure', { config: { ...defaults, key: '' } })
  if (policy) await client.call('harness/tlon/configure', policy)
  await client.close(); server.closeAllConnections(); await new Promise((resolve) => server.close(resolve))
}
