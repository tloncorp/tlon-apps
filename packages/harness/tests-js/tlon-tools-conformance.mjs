// Real two-ship Messenger + native hand tools, with a local deterministic LLM.
// Restores defaults/policy, cancels fixture schedules. Test messages and their
// delivery evidence remain. No paid providers or Groups code/config changes.
import assert from 'node:assert/strict'
import { text as readText } from 'node:stream/consumers'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, cookie, base } from './lib/ship-client.mjs'

const peerUrl = process.env.PEER_URL, nest = process.env.TEST_NEST
assert.ok(peerUrl && nest && process.env.PEER_COOKIE, 'Set PEER_URL, PEER_COOKIE and TEST_NEST')
const row = (await readFile(process.env.PEER_COOKIE, 'utf8')).split('\n').find((r) => /\turbauth-~/.test(r)).split('\t')
const peerCookie = `${row[5]}=${row[6]}`, peer = row[5].slice('urbauth-'.length)
const ship = cookie.split('=')[0].slice('urbauth-'.length), client = new Client()
const marker = `hand-tools-${randomUUID()}`, channel = marker, failures = [], receipts = [], schedules = []
let event = 0, defaults, policy, mode = 'unbound', sourceSid, scheduledSid, targetId, held, scheduledRequests = 0, unbound, broadened = false, managed, cited, catalog
const slug = `trip-${randomUUID().slice(0, 8)}`, group = `${ship}/${slug}`, chat = `chat/${group}`
const plan = { intro: 'A place for the itinerary.', title: slug, description: 'May trip', channels: [{ kind: 'chat', title: 'Planning', purpose: 'Day by day' }] }
let proposal
const cronTools = ['schedule_once', 'reminder_add', 'cron_add', 'cron_list', 'cron_update', 'cron_remove', 'cron_delete', 'cron_retry'], denials = {}, extra = [], halts = {}, lastSteps = []
// The tools of Clay, skill authoring, peers and the internal workspace, which a Tlon conversation is not offered.
const trimmedTools = ['list_desk_scopes', 'read_desk_file', 'list_desk_files', 'propose_skill', 'rehearse_skill', 'commit_skill', 'discard_skill',
  'list_peer_access', 'check_peer', 'list_peer_tools', 'call_peer_tool', 'ask_peer', 'workspace']
const call = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } })
const answer = (res, content, calls = []) => res.end(JSON.stringify({ choices: [{ finish_reason: calls.length ? 'tool_calls' : 'stop', message: {
  role: 'assistant', content, ...(calls.length ? { tool_calls: calls } : {}),
} }], usage: { prompt_tokens: 20, completion_tokens: 10 } }))
const server = createServer(async (req, res) => {
  try {
    const raw = await readText(req)
    const body = JSON.parse(raw), lastUser = body.messages.findLastIndex((m) => m.role === 'user')
    const current = body.messages.slice(lastUser + 1).filter((m) => m.role === 'tool')
    receipts.push(...current)
    res.writeHead(200, { 'content-type': 'application/json' })
    if (mode === 'unbound') {
      if (!current.length) return answer(res, '', [call('unbound-read', 'tlon_read_history', {}), call('unbound-write', 'tlon_react', { message_id: 'forged', emoji: '👍' }), call('unbound-cron', 'cron_add', { schedule: '* * * * *', timezone: 'UTC', prompt: 'forged', runs: '1' })])
      for (const result of current) assert.match(result.content, /not granted/)
      return answer(res, 'UNBOUND_DENIED')
    }
    const scheduled = body.messages.some((m) => m.role === 'system' && /Scheduled work\nThis is a bounded run/.test(m.content))
    if (scheduled) {
      scheduledRequests++
      assert.ok(body.tools.some((t) => t.function.name === 'current_time'))
      assert.ok(!body.messages.some((m) => m.content?.includes('PRIVATE_SCHEDULING_CONTEXT')))
      assert.ok(!body.tools.some((t) => ['cron_add', 'run_subagent'].includes(t.function.name)))
      if (mode === 'cron-revoke') { held = res; return }
      if (mode === 'cron-channel') return answer(res, `${marker}-channel-scheduled-ok`)
      if (!current.length) {
        if (!broadened) {
          assert.ok(!body.messages.some((m) => m.role === 'system' && m.content.includes('Before you call tools, write one short sentence')), 'a scheduled run is not asked for a status line')
          const cfg = await client.call('harness/session/config', { sessionId: scheduledSid })
          await client.call('harness/session/configure', { sessionId: scheduledSid, config: { ...cfg, key: '', tools: [...cfg.tools, 'cron', 'subagents'] } })
          broadened = true
        }
        return answer(res, '', [call('forged-cron', 'cron_add', { schedule: '* * * * *', timezone: 'UTC', prompt: 'recursive', runs: '100' }), call('forged-child', 'run_subagent', { prompt: 'recursive' })])
      }
      for (const result of current) assert.match(result.content, /not granted/)
      return answer(res, `${marker}-scheduled-ok`)
    }
    if (mode.startsWith('manage')) {
      const steps = ['cron_add', 'cron_list', 'cron_update', 'cron_remove'], last = current.length && JSON.parse(current.at(-1).content)
      if (current.length === 1) { assert.equal(last.state, 'active'); extra.push(last.id); managed = last }
      if (current.length === 2) assert.ok(last.some((j) => j.id === managed.id))
      if (current.length === 3) { assert.equal(last.prompt, `${marker}-${mode}-changed`); managed = last }
      if (current.length === 4) { assert.equal(last.state, 'cancelled'); return answer(res, `${marker}-${mode}-ok`) }
      const timing = { schedule: '0 9 1 1 *', timezone: 'UTC' }
      const args = [{ ...timing, prompt: `${marker}-${mode}`, runs: '3' }, {},
        { id: managed?.id, revision: managed?.revision, args: { ...timing, prompt: `${marker}-${mode}-changed`, runs: '2' } }, { id: managed?.id }][current.length]
      return answer(res, '', [call(`${steps[current.length]}-${mode}`, steps[current.length], args)])
    }
    if (mode.startsWith('deny')) {
      const ownerOnly = (tools) => tools.map((t) => t.function.name).filter((name) => name === 'tlon')
      if (body.messages.some((m) => m.role === 'system' && m.content.includes('You are a subagent'))) {
        denials[mode].child = ownerOnly(body.tools)
        return answer(res, 'CHILD_OK')
      }
      if (!current.length) {
        const names = body.tools.map((t) => t.function.name)
        denials[mode] = { offered: names.filter((name) => cronTools.includes(name)), ownerOnly: ownerOnly(body.tools), subagent: names.includes('run_subagent') }
        return answer(res, '', [
          call(`forged-${mode}`, 'cron_add', { schedule: '0 9 1 1 *', timezone: 'UTC', prompt: `${marker}-${mode}`, runs: '1' }),
          call(`forged-tlon-${mode}`, 'tlon', { action: 'send_dm', ship: '~bud', text: `${marker}-${mode}-MUST_NOT_SEND` }),
          // Only the trusted tier may start a subagent, and only in its DM: a
          // channel's shared session holds the owner's Defaults, which here
          // grant no subagents.
          ...(mode === 'deny-trusted-dm' ? [call(`child-${mode}`, 'run_subagent', { prompt: 'Report.' })] : []),
        ])
      }
      const result = (id) => current.find((m) => m.tool_call_id === id).content
      denials[mode].result = result(`forged-${mode}`)
      denials[mode].tlon = result(`forged-tlon-${mode}`)
      const job = /^\{/.test(denials[mode].result) && JSON.parse(denials[mode].result)
      if (job?.id) extra.push(job.id)
      return answer(res, `${marker}-${mode}-ok`)
    }
    if (mode.startsWith('cron')) {
      if (!current.length) return answer(res, '', [call(`add-${mode}`, 'cron_add', {
        schedule: '* * * * *', timezone: 'UTC', prompt: `${marker}-scheduled`, runs: mode === 'cron-revoke' ? '2' : '1',
      })])
      const job = JSON.parse(current[0].content)
      assert.equal(job.state, 'active'); assert.equal(job.timezone, 'UTC')
      if (!schedules.includes(job.id)) schedules.push(job.id)
      return answer(res, `${marker}-${mode}-recorded`)
    }
    if (mode.startsWith('halt')) {
      halts[mode] = (halts[mode] ?? 0) + 1
      if (mode === 'halt-fails') return answer(res, '', [1, 2, 3, 4].map((n) => call(`${mode}-${n}`, 'no_such_tool', {})))
      assert.ok(current.every((m) => !/^(error|rejected)/.test(m.content)), 'current_time must succeed')
      // The last step's request forbids tools and ends with the note. This model
      // calls one anyway, so the call is refused and the turn halts.
      if (body.tool_choice === 'none') lastSteps.push({ at: halts[mode], tools: body.tools.length, note: body.messages.at(-1) })
      return answer(res, '', [call(`${mode}-${halts[mode]}`, 'current_time', {})])
    }
    if (mode === 'workspace-plan') {
      if (!current.length) return answer(res, '', [call(mode, 'tlon_workspace_plan', plan)])
      assert.match(current[0].content, /^Posted /)
      return answer(res, [
        `## ${slug}`, '**Visit** [Lisbon](https://example.com/trip)',
        `ref:/1/group/${group}`, `/1/chan/${chat}`, `ref:/1/chan/notes/${group}/note/42`,
        'https://example.com/itinerary', '![Map](https://example.com/map.png)',
      ].join('\n\n'))
    }
    if (mode === 'workspace-create') {
      const steps = [
        call('brief', 'tlon_workspace_create', { proposal_id: proposal }),
        call('group', 'tlon', { action: 'create_group', name: slug, title: slug, owner: peer }),
        call('chat', 'tlon', { action: 'create_channel', group, name: slug, title: plan.channels[0].title }),
        call('settle', 'tlon_workspace_create', { proposal_id: proposal, group }),
      ]
      if (current.length) assert.match(current.at(-1).content, [/^Approved:/, /^accepted:/, /^accepted:/, /^Created /][current.length - 1])
      return current.length < steps.length ? answer(res, '', [steps[current.length]]) : answer(res, `${slug}-created`)
    }
    if (mode === 'catalog') {
      if (current.length) { catalog.results = current.map((m) => m.content); return answer(res, `${marker}-catalog-ok`) }
      catalog = { names: body.tools.map((t) => t.function.name), bytes: JSON.stringify(body.tools).length }
      return answer(res, '', [call('catalog-clay', 'read_desk_file', { path: '/harness/sys/kelvin' }), call('catalog-peer', 'ask_peer', { ship: '~bud', prompt: 'Hello' })])
    }
    if (mode === 'cite') {
      if (current.length) {
        cited = JSON.parse(current[0].content)
        return answer(res, `${marker}-cite-ok\n\n${cited.citation}`)
      }
      assert.ok(body.tools.some((t) => t.function.name === 'tlon'), 'the owner is offered tlon')
      const turn = body.messages[lastUser], said = typeof turn.content === 'string' ? turn.content : JSON.stringify(turn.content)
      const citation = said.match(/\[citation: [^\]]+\]/)?.[0]
      assert.ok(citation, `the turn text shows the cite: ${said}`)
      return answer(res, '', [call('cite-resolve', 'tlon', { action: 'resolve_citation', citation })])
    }
    if (!current.length) return answer(res, '', [call(`history-${mode}`, 'tlon_read_history', { channel: 'chat/~zod/forged', ship: '~zod' })])
    if (current.length === 1) {
      const history = JSON.parse(current[0].content)
      assert.ok(history.length <= 20)
      const target = history.findLast((m) => m.author === peer && m.text.includes(`${marker}-${mode.split('-')[0]}-react`))
      assert.ok(target, 'history must be from the bound chat, ignoring forged destination arguments')
      targetId = target.message_id
      return answer(res, '', [call(`reaction-${mode}`, mode.endsWith('unreact') ? 'tlon_unreact' : 'tlon_react', { message_id: targetId, emoji: '👍', ship: '~zod', channel: 'chat/~zod/forged' })])
    }
    assert.match(current.at(-1).content, /^accepted:/)
    return answer(res, `${marker}-${mode}-ok`)
  } catch (error) { failures.push(error); answer(res, 'FIXTURE_ERROR') }
})
async function scry(path, remote = false) {
  const res = await fetch(`${remote ? peerUrl : base}/~/scry/${path}.json`, {
    headers: { cookie: remote ? peerCookie : cookie }, signal: AbortSignal.timeout(15000),
  })
  assert.ok(res.ok, `scry ${path}: ${res.status}`); return res.json()
}
async function send(text, inChannel = false, content = [{ inline: [...(inChannel ? [{ ship }] : []), text] }], blob = null) {
  const da = (((BigInt(Date.now()) * (1n << 64n)) / 1000n) + 170141184475152167957503069145530368000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const essay = { content, author: peer, sent: Date.now(), kind: '/chat', meta: null, blob }
  const res = await fetch(`${peerUrl}/~/channel/${channel}`, { method: 'PUT', headers: { cookie: peerCookie, 'content-type': 'application/json' },
    body: JSON.stringify([{ id: ++event, action: 'poke', ship: peer.slice(1), app: inChannel ? 'channels' : 'chat',
      mark: inChannel ? 'channel-action-1' : 'chat-dm-action-2', json: inChannel ? { channel: { nest, action: { post: { add: essay } } } }
        : { ship, diff: { id: `${peer}/${da}`, delta: { add: { time: null, essay } } } },
    }]), signal: AbortSignal.timeout(15000) })
  assert.ok(res.ok)
}
async function until(label, check, timeout = 30000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (failures.length) throw new AggregateError(failures)
    const result = await check()
    if (result) { console.log(`PASS ${label}`); return result }
    await sleep(250)
  }
  throw new Error(`Timed out: ${label}`)
}
const page = (inChannel, remote = false) => scry(inChannel ? `channels/v4/${nest}/posts/newest/20/outline` : `chat/v4/dm/${remote ? ship : peer}/writs/newest/20/light`, remote)
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); await client.start()
  defaults = await client.call('harness/defaults'); policy = (await client.call('harness/tlon')).policy
  const config = { url: `http://127.0.0.1:${server.address().port}/completions`, model: 'fixture', key: '', headers: [], system: 'Fixture', 'max-context': 80000, tools: [] }
  ;({ sessionId: unbound } = await client.call('session/new', { name: 'Unbound hand tool fixture' }))
  await client.call('harness/session/configure', { sessionId: unbound, config: { ...config, tools: ['tlon-read', 'tlon-write', 'cron'] } })
  await client.call('session/prompt', { sessionId: unbound, prompt: [{ type: 'text', text: 'Unbound fixture' }] })
  assert.deepEqual(failures, []); console.log('PASS unbound sessions cannot borrow Tlon authority')
  await client.call('harness/defaults/configure', { config })
  await client.call('harness/tlon/configure', { enabled: true, owner: peer, response: 'mentions', allowed: [], channels: [], trusted: [] })
  for (const next of ['dm-react', 'dm-unreact', 'channel-react', 'channel-unreact']) {
    mode = next; const inChannel = next.startsWith('channel')
    await send(`${marker}-${mode}`, inChannel)
    await until(`${mode} reply delivered`, async () => JSON.stringify(await page(inChannel, true)).includes(`${marker}-${mode}-ok`))
    await until(`${mode} Messenger state agrees with receipt`, async () => {
      const result = await page(inChannel), target = Object.values(result.writs || result.posts).find((m) => m.essay?.author === peer && JSON.stringify(m.essay.content).includes(`${marker}-${mode.split('-')[0]}-react`))
      return target && (mode.endsWith('unreact') ? !target.seal.reacts?.[ship] : !!target.seal.reacts?.[ship])
    })
  }
  // The owner's DM message is only a cite of a channel post, written as
  // Messenger writes it, with a plain decimal id. The model sees it as
  // [citation: ...] in its turn and passes that text to resolve_citation.
  mode = 'cite'
  const [citedId] = Object.entries((await page(true)).posts).find(([, p]) => p.essay?.author === peer && JSON.stringify(p.essay.content).includes(`${marker}-channel-react`))
  const where = `/msg/${citedId.replaceAll('.', '')}`
  await send('', false, [{ block: { cite: { chan: { nest, where } } } }])
  const answerPost = await until('reference-only message resolved and answered', async () =>
    Object.values((await page(false, true)).writs).find((p) => p.essay?.content[0]?.inline?.[0] === `${marker}-cite-ok`))
  assert.deepEqual(answerPost.essay.content[1], { block: { cite: { chan: { nest, where } } } })
  assert.ok(cited.text.includes(`${marker}-channel-react`), cited.text); assert.equal(cited.author, peer)
  assert.equal(cited.channel, nest); assert.equal(cited.citation, `/1/chan/${nest}${where}`); assert.equal(cited.parent, null)
  console.log('PASS a reference-only message resolves and the reply cites the same post')
  mode = 'workspace-plan'
  assert.ok(!(await scry('groups/v2/groups'))[group])
  await send(`Plan ${slug}`)
  const ownerDM = async () => Object.values((await page(false, true)).writs)
  const reply = await until('rich answer delivered to the owner', async () => (await ownerDM()).find((p) => p.essay?.content.some((v) => v.block?.header?.content.includes(slug))))
  const story = reply.essay.content
  assert.ok(story.some((v) => v.inline?.some((i) => i.bold)))
  assert.ok(story.some((v) => v.inline?.some((i) => i.link?.href === 'https://example.com/trip')))
  assert.deepEqual(story.filter((v) => v.block?.cite).map((v) => v.block.cite), [
    { group }, { chan: { nest: chat, where: '/' } }, { chan: { nest: `notes/${group}`, where: '/note/42' } },
  ])
  assert.ok(story.some((v) => v.block?.link?.url === 'https://example.com/itinerary'))
  assert.ok(story.some((v) => v.block?.image?.src === 'https://example.com/map.png'))
  const card = (await ownerDM()).find((p) => p.essay?.blob?.includes(slug))
  const { updateComponents: surface } = JSON.parse(card.essay.blob)[0].messages.find((m) => m.updateComponents)
  proposal = surface.surfaceId
  const create = surface.components.find((c) => c.id === 'create')
  const text = create.action.event.context.text
  const receipt = [{ type: 'tlon-a2ui-selection', version: 1, sourcePostId: card.seal.id, surfaceId: proposal, componentId: create.id, values: [text] }]
  mode = 'workspace-create'
  try {
    await send(text, false, undefined, JSON.stringify(receipt))
    await until('workspace created', async () => JSON.stringify(await ownerDM()).includes(`${slug}-created`))
    const posts = await until('opening chat post persisted', async () => {
      const rows = Object.values((await scry(`channels/v5/${chat}/posts/newest/10/post`)).posts)
      return rows.length && rows
    })
    assert.equal(posts.length, 1)
    assert.deepEqual(posts[0].essay.content, story, 'the first workspace post preserves the DM Story')
    assert.equal(posts[0].essay.blob, null)
  } finally {
    if ((await scry('groups/v2/groups'))[group]) await client.pokeAgent('groups', 'group-action-4', { group: { flag: group, 'a-group': { delete: null } } })
  }
  // The owner's DM turn is offered none of those tools, and a call to one by name is refused.
  mode = 'catalog'; await send(`${marker}-catalog`)
  await until('catalog turn answered', async () => JSON.stringify(await page(false, true)).includes(`${marker}-catalog-ok`))
  assert.deepEqual(catalog.names.filter((name) => trimmedTools.includes(name)), [], 'a Tlon conversation is offered none of the trimmed tools')
  for (const name of ['tlon', 'curl', 'write_skill', 'run_subagent', 'harness_admin', 'cron_add']) assert.ok(catalog.names.includes(name), `the owner's DM is offered ${name}`)
  assert.equal(catalog.results.length, 2); for (const result of catalog.results) assert.match(result, /not granted/)
  console.log(`PASS the owner's DM is offered ${catalog.names.length} tools (${catalog.bytes} bytes of definitions), none of the trimmed ones, and refuses them by name`)
  // A turn the loop guard stops, after four refused calls or after 48 steps of
  // successful calls and a last step whose call is refused, has its failure
  // publication posted in the DM. No tool posts here, so that text is the only
  // bot post after the prompt.
  const halted = 'I stopped before finishing this. You can ask me to try again in a new message.'
  for (const [next, requests] of [['halt-fails', 1], ['halt-steps', 49]]) {
    mode = next; await send(`${marker}-${mode}`)
    // The bot posts with its profile, so its author is an object.
    const replies = async () => {
      const writs = Object.values((await page(false, true)).writs), prompt = writs.find((m) => m.essay.author === peer && JSON.stringify(m.essay.content).includes(`${marker}-${mode}`))
      return writs.filter((m) => prompt && (m.essay.author.ship ?? m.essay.author) === ship && m.essay.sent > prompt.essay.sent)
        .map((m) => m.essay.content.flatMap((v) => v.inline ?? []).filter((i) => typeof i === 'string').join(''))
    }
    await until(`${mode} halted turn posted a reply`, async () => (await replies()).length, 120000)
    await sleep(2500)
    assert.deepEqual(await replies(), [halted], `${mode}: the failure publication's text, posted once`)
    assert.equal(halts[mode], requests, `${mode}: provider requests before the halt`)
    console.log(`PASS ${mode} halted after ${requests} requests and posted the failure text`)
  }
  assert.equal(lastSteps.length, 1, 'one request at the step limit')
  assert.equal(lastSteps[0].at, 49); assert.ok(lastSteps[0].tools > 0, 'the last step keeps its tools')
  assert.equal(lastSteps[0].note.role, 'user'); assert.match(lastSteps[0].note.content, /^You have reached the step limit for this turn/)
  console.log('PASS the 49th request forbade tools, kept them and ended with the note')
  // Only the bot's owner schedules work: it creates, lists, changes and
  // cancels in a DM and a channel mention, and its jobs run and deliver.
  for (const next of ['manage-dm', 'manage-channel']) {
    mode = next; managed = undefined; const inChannel = next.endsWith('channel')
    await send(`${marker}-${mode}`, inChannel)
    await until(`${mode} owner created, listed, changed and cancelled a schedule`, async () => JSON.stringify(await page(inChannel, true)).includes(`${marker}-${mode}-ok`))
  }
  // The job fires at the next minute. Too close to it, and it runs before the fixture
  // knows its conversation, and has finished by the time the test tries to clear it.
  const nextMinute = async () => { const second = (Date.now() % 60000) / 1000; if (second > 45) await sleep((61 - second) * 1000) }
  await nextMinute()
  mode = 'cron'; await send(`${marker}-cron PRIVATE_SCHEDULING_CONTEXT`)
  await until('schedule creation acknowledged', () => schedules.length === 1)
  const first = (await client.call('harness/cron')).find((j) => j.id === schedules[0]); sourceSid = first.sessionId; scheduledSid = first.runSessionId
  await assert.rejects(client.call('harness/cron/clear', { id: first.id }), /completed or cancelled/)
  await until('scheduled input completed and publication delivered', async () => {
    const job = (await client.call('harness/cron')).find((j) => j.id === schedules[0])
    return job?.state === 'complete' && job.remaining === 0 && job.execution === 'completed' && job.delivery === 'delivered'
  }, 95000)
  assert.ok(JSON.stringify(await page(false, true)).includes(`${marker}-scheduled-ok`))
  const finished = (await client.call('harness/cron')).find((j) => j.id === first.id)
  assert.equal(finished.clearable, true)
  const before = await client.call('harness/session/snapshot', { sessionId: first.runSessionId })
  const cleared = await client.call('harness/cron/clear', { id: first.id })
  assert.ok(!cleared.some((j) => j.id === first.id))
  // Clearing strips the run's grants, which counts as a revision; nothing else changes.
  const after = await client.call('harness/session/snapshot', { sessionId: first.runSessionId })
  assert.deepEqual({ ...after, revision: before.revision }, before)
  assert.deepEqual((await client.call('harness/session/config', { sessionId: first.runSessionId })).tools, [])
  const evidence = await client.call('harness/hand', { effect: { hand: 'tlon', effect: finished.lastInput } })
  assert.equal(evidence.status, 'delivered')
  const binding = await client.call('harness/hand', { status: { binding: first.runSessionId } })
  assert.equal(binding.enabled, false)
  await client.call('session/prompt', { sessionId: first.runSessionId, prompt: [{ type: 'text', text: 'Check that clearing the schedule did not broaden its tool authority.' }] })
  assert.ok(!(await client.call('harness/cron')).some((j) => j.runSessionId === first.runSessionId))
  console.log('PASS clearing finished schedule preserves transcript and delivery evidence, and disables its binding')
  // The owner schedules from a channel mention; the run posts in that channel.
  await nextMinute(); mode = 'cron-channel'; await send(`${marker}-cron-channel`, true)
  await until('channel schedule acknowledged', () => schedules.length === 2)
  await until('channel schedule ran and posted in the channel', async () => JSON.stringify(await page(true, true)).includes(`${marker}-channel-scheduled-ok`), 95000)
  const revoking = schedules.length
  mode = 'cron-revoke'; await send(`${marker}-cron-revoke PRIVATE_SCHEDULING_CONTEXT`)
  await until('second schedule acknowledged', () => schedules.length === revoking + 1)
  await until('scheduled inference is in flight', () => held, 95000)
  await client.call('harness/tlon/configure', { enabled: true, owner: '~bud', response: 'mentions', allowed: [], channels: [], trusted: [] })
  answer(held, `${marker}-MUST_NOT_PUBLISH`); held = null
  await until('source revocation pauses schedule', async () => (await client.call('harness/cron')).find((j) => j.id === schedules[revoking])?.state === 'paused')
  await sleep(2500)
  assert.ok(!JSON.stringify(await page(false, true)).includes(`${marker}-MUST_NOT_PUBLISH`))
  // A trusted ship granted tlon, cron and admin schedules exactly as an
  // allowed ship does: it is not offered the tools, and a forged call is
  // refused. tlon is the owner's alone, in its subagents too.
  for (const [tier, trust] of [['trusted', { allowed: [], trusted: [{ ship: peer, tools: ['tlon', 'cron', 'admin', 'subagents'] }] }], ['allowed', { allowed: [peer], trusted: [] }]]) {
    await client.call('harness/tlon/configure', { enabled: true, owner: '~bud', response: 'mentions', channels: [], ...trust })
    for (const surface of ['dm', 'channel']) {
      mode = `deny-${tier}-${surface}`; const inChannel = surface === 'channel'
      await send(`${marker}-${mode}`, inChannel)
      await until(`${mode} reply delivered`, async () => JSON.stringify(await page(inChannel, true)).includes(`${marker}-${mode}-ok`))
    }
  }
  const jobs = await client.call('harness/cron')
  for (const [name, seen] of Object.entries(denials)) console.log(`${name}: offered [${[...seen.offered, ...seen.ownerOnly].join(', ')}]; forged cron_add returned ${seen.result}; forged tlon returned ${seen.tlon}; subagent offered [${seen.child ?? 'no subagent'}]`)
  for (const [name, seen] of Object.entries(denials)) {
    assert.deepEqual(seen.offered, [], `${name}: scheduling tools offered to a non-owner`)
    assert.match(seen.result, /not granted/, `${name}: the refusal must say the tool is not granted`)
    assert.ok(!jobs.some((j) => j.prompt === `${marker}-${name}`), `${name}: a non-owner created a schedule`)
    assert.deepEqual(seen.ownerOnly, [], `${name}: tlon offered to a non-owner`)
    assert.match(seen.tlon, /tool is not granted for this session/, `${name}: a non-owner's tlon call must be refused`)
    if (name === 'deny-trusted-dm') assert.deepEqual(seen.child, [], `${name}: tlon offered to a non-owner's subagent`)
    if (name === 'deny-trusted-channel') assert.equal(seen.subagent, false, `${name}: a guest's grant reached past the shared channel's owner Defaults`)
  }
  console.log('PASS non-owners are not offered scheduling or tlon, and their forged calls are refused')
  assert.deepEqual(failures, [])
  console.log(JSON.stringify({ ok: true, ownerOnlyScheduling: true, dmAndChannelReactions: true, boundedHistory: true, forgedDestinationsIgnored: true, cronPublished: true, noPrivateTranscriptInheritance: true, editedScheduleCeiling: broadened, recursiveSchedulingDenied: true, sourceRevocationFenced: true, scheduledRequests }))
} finally {
  if (held) answer(held, 'cancelled fixture')
  for (const id of [...schedules, ...extra]) await client.call('harness/cron/cancel', { id }).catch(() => {})
  if (unbound) await client.call('session/delete', { sessionId: unbound }).catch(() => {})
  if (defaults) await client.call('harness/defaults/configure', { config: { ...defaults, key: '' } })
  if (policy) await client.call('harness/tlon/configure', policy)
  await client.close(); server.closeAllConnections(); await new Promise((resolve) => server.close(resolve))
}
