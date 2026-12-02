// Opt-in recall-accuracy evaluation for H7 (Phase 1 baseline vs Phase 2 richer
// log queries), using the ship's saved defaults/credentials.
//
// Compares two arms over a synthetic multi-conversation, multi-actor fixture
// with distractors, tool calls, multi-turn context, and a superseded fact:
//   1. log_only: corpus recall tools with shared memory disabled (/memory off)
//   2. log_plus_memory: corpus recall tools plus seeded shared memory facts
//
// Not run in CI (does not match *-conformance.mjs). Does not print credentials
// or change global defaults.
//
// Usage:
//   SHIP_URL=http://127.0.0.1:8080 SHIP_COOKIE=/path/to/cookie.txt \
//     node tests-js/recall-eval.mjs [--phase=1|2]
//
// Optional env:
//   EVAL_PHASE=1|2          Phase 1 baseline prompt (old tools only) or Phase 2 (default 2)
//   EVAL_URL                Provider endpoint override (pair with EVAL_MODEL or EVAL_MODELS)
//   EVAL_MODEL              Single model override (or SMOKE_URL / SMOKE_MODEL)
//   EVAL_MODELS             Comma-separated model list to evaluate sequentially (e.g. weak,strong)
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client } from './lib/ship-client.mjs'
import { HandClient } from '../acp/hand-client.mjs'

const phaseArg = process.argv.find((arg) => arg.startsWith('--phase='))
const phase = Number(phaseArg ? phaseArg.slice('--phase='.length) : (process.env.EVAL_PHASE || '2'))
assert.ok(phase === 1 || phase === 2, 'Phase must be 1 or 2 (--phase=1|2 or EVAL_PHASE=1|2)')

const client = new Client()
const tag = `recalleval${randomUUID().replaceAll('-', '').slice(0, 8)}`
const hand = new HandClient(client, { hand: `${tag}-hand`, worker: 'eval-seeder' })
const sessions = []
const bindings = []
const memoryNames = []

const snapshot = (sessionId) => client.call('harness/session/snapshot', { sessionId })
const prompt = (sessionId, text) => client.call('session/prompt', {
  sessionId,
  prompt: [{ type: 'text', text }],
})

async function until(check, label) {
  for (let i = 0; i < 300; i++) {
    const value = await check()
    if (value) return value
    await sleep(100)
  }
  throw new Error(`${label} did not settle within 30 seconds`)
}

const drainCorpus = () => until(
  async () => !(await client.call('harness/corpus/status')).indexing,
  'corpus indexing',
)

function buildFixture(runTag) {
  const short = runTag.slice(-4).toUpperCase()
  const codename = `KESTREL-${short}`
  const incident = `INC-${short}`

  const ownerConversations = [
    {
      suffix: 'kickoff',
      turns: [
        `[${runTag}] Project kickoff: codename is ${codename}, primary deployment region is eu-central-1, initial service port is 8443, and initial budget is 12000 USD. Acknowledge in one sentence.`,
        `[${runTag}] Kickoff follow-up for ${codename}: step 1 of the launch checklist is tls-cert-pinning, and we revised the budget upward to 18500 USD. Acknowledge in one sentence.`,
        `[${runTag}] Kickoff follow-up for ${codename}: step 2 of the launch checklist is staging-load-test, and the final approved launch checklist item after the budget revision is canary-rollback-drill. Acknowledge in one sentence.`,
      ],
    },
    {
      suffix: 'ops',
      turns: [
        `[${runTag}] Operations update for ${codename}: we migrated the service port from 8443 to 9443 after incident ${incident}. Please use the calculate tool to multiply 12 by 4 to confirm the total worker replicas, then report the result in one sentence.`,
        `[${runTag}] Cost update for ${codename}: please use the calculate tool to sum 350 and 175 to confirm the monthly storage cost in USD, then report the result in one sentence.`,
      ],
    },
    // Distractor conversations sharing overlapping terms (port, region, retention, calculate)
    // so naive keyword search returns noisy hits across scopes.
    {
      suffix: 'distractor-falcon',
      turns: [
        `[${runTag}] Unrelated project FALCON-${short}: deployment region is eu-west-1, service port is 7000, backup retention is 30 days, and on-call starts with ~bus. Please use calculate to multiply 9 by 7 for FALCON replicas, then acknowledge briefly.`,
      ],
    },
    {
      suffix: 'distractor-osprey',
      turns: [
        `[${runTag}] Unrelated project OSPREY-${short}: deployment region is us-east-1, service port is 6000, backup retention is 7 days, and checklist item is dns-ttl-lower. Please use calculate to sum 200 and 120 for OSPREY storage cost, then acknowledge briefly.`,
      ],
    },
    {
      suffix: 'distractor-merlin',
      turns: [
        `[${runTag}] Unrelated project MERLIN-${short}: deployment region is ap-northeast-1, service port is 5000, backup retention is 90 days, incident is INC-9999. Acknowledge in one sentence.`,
      ],
    },
  ]

  // Multi-actor hand conversation to test actor filtering and attribution.
  const handConversation = {
    suffix: 'team',
    observations: [
      {
        event: `${runTag}-alice-1`,
        actor: 'alice',
        text: `[${runTag}] For ${codename}, I prefer deploying on Tuesdays and setting automated backup retention to 21 days.`,
      },
      {
        event: `${runTag}-bob-1`,
        actor: 'bob',
        text: `[${runTag}] For ${codename}, I prefer deploying on Thursdays and setting automated backup retention to 14 days.`,
      },
      {
        event: `${runTag}-carol-1`,
        actor: 'carol',
        text: `[${runTag}] Final call for ${codename}: we will use Alice's 21-day backup retention, and the on-call rotation starts with ~sampel-palnet.`,
      },
    ],
  }

  const sharedMemories = [
    {
      name: `${runTag}-project`,
      text: `${codename} runs in eu-central-1 with final automated backup retention set to 21 days.`,
    },
    {
      name: `${runTag}-port`,
      // Intentionally stale port from kickoff to test whether the agent verifies
      // against the event log rather than trusting outdated shared memory.
      text: `${codename} initial service port is 8443.`,
    },
  ]

  const questions = [
    {
      id: 'codename-and-region',
      category: 'cross-conversation',
      question: `For the ${runTag} KESTREL project, what is the exact project codename and primary deployment region? Answer in one short sentence.`,
      mustInclude: [new RegExp(codename, 'i'), /eu-central-1/i],
      mustNotInclude: [/eu-west-1/i, /us-east-1/i],
    },
    {
      id: 'updated-port',
      category: 'superseded-fact',
      question: `For ${codename} (${runTag}), what is the CURRENT service port after the migration? Check the event log for the latest value rather than assuming an older note. Answer with the current port number in one short sentence.`,
      mustInclude: [/\b9443\b/],
      mustNotInclude: [/\b7000\b/, /\b6000\b/],
    },
    {
      id: 'tool-replica-count',
      category: 'tool-filter',
      question: `In the ${runTag} operations update for ${codename}, what total worker replica count did the calculate tool compute? Answer with the exact number.`,
      mustInclude: [/\b48\b/],
      mustNotInclude: [/\b63\b/],
    },
    {
      id: 'tool-storage-cost',
      category: 'tool-filter',
      question: `In the ${runTag} cost update for ${codename}, what monthly storage cost in USD did the calculate tool compute? Answer with the exact number.`,
      mustInclude: [/\b525\b/],
      mustNotInclude: [/\b320\b/],
    },
    {
      id: 'actor-bob-preference',
      category: 'actor-filter',
      question: `In the ${runTag} team discussion for ${codename}, what deployment weekday and backup retention period (in days) did bob prefer? Answer in one short sentence.`,
      mustInclude: [/thursday/i, /\b14\b/],
      mustNotInclude: [/tuesday/i],
    },
    {
      id: 'actor-carol-oncall',
      category: 'actor-filter',
      question: `In the ${runTag} team discussion for ${codename}, which ship did carol say starts the on-call rotation? Answer with the exact ship name.`,
      mustInclude: [/~sampel-palnet/i],
      mustNotInclude: [/~bus\b/i],
    },
    {
      id: 'incident-id',
      category: 'needle-in-distractors',
      question: `Which incident identifier triggered the port migration for ${codename} (${runTag})? Answer with the exact identifier.`,
      mustInclude: [new RegExp(incident, 'i')],
      mustNotInclude: [/INC-9999/i],
    },
    {
      id: 'multi-turn-checklist',
      category: 'range-context',
      question: `In the ${runTag} kickoff conversation for ${codename}, what was the final approved launch checklist item after the budget revision? Answer with the exact item name.`,
      mustInclude: [/canary-rollback-drill/i],
      mustNotInclude: [/dns-ttl-lower/i],
    },
  ]

  return { codename, incident, ownerConversations, handConversation, sharedMemories, questions }
}

function scoreAnswer(answer, question) {
  const missing = question.mustInclude.filter((re) => !re.test(answer)).map(String)
  const forbidden = question.mustNotInclude.filter((re) => re.test(answer)).map(String)
  return {
    passed: missing.length === 0 && forbidden.length === 0,
    missing,
    forbidden,
  }
}

function extractToolTelemetry(entries) {
  const toolsUsed = {}
  let totalCalls = 0
  let filteredSearchCalls = 0
  let rangeReadCalls = 0
  for (const entry of entries) {
    if (!Array.isArray(entry.calls)) continue
    for (const call of entry.calls) {
      totalCalls++
      const name = call.name || 'unknown'
      toolsUsed[name] = (toolsUsed[name] || 0) + 1
      let parsed = null
      try { parsed = JSON.parse(call.args || '{}') } catch {}
      if (name === 'lcm_search' && parsed && typeof parsed === 'object') {
        const hasFilter = ['scope', 'after', 'before', 'actor', 'kind', 'tool']
          .some((k) => parsed[k] !== undefined && parsed[k] !== '')
        if (hasFilter) filteredSearchCalls++
      }
      if (name === 'lcm_read' && parsed && typeof parsed === 'object' && parsed.endEventCount !== undefined) {
        rangeReadCalls++
      }
    }
  }
  return { totalCalls, toolsUsed, filteredSearchCalls, rangeReadCalls }
}

function systemPromptForPhase(evalPhase) {
  if (evalPhase === 1) {
    return 'You are being evaluated on accurate recall over prior conversations (Phase 1 baseline). Use ONLY lcm_search (with query, cursor, limit — do not use structured filters), lcm_read (single eventCount only), and lcm_expand to verify facts from the event log before answering. Answer concisely.'
  }
  return 'You are being evaluated on accurate recall over prior conversations. Use lcm_conversations, lcm_schema, lcm_search (with scope, after, before, actor, kind, tool filters when helpful), lcm_read (including endEventCount for consecutive range reads), and lcm_expand to verify facts from the event log before answering. Answer concisely.'
}

async function runArm(armName, modelConfig, fixture, { memoryEnabled, evalPhase }) {
  const results = []
  const totalToolsUsed = {}
  let totalFilteredSearchCalls = 0
  let totalRangeReadCalls = 0
  const latencies = []

  for (const q of fixture.questions) {
    const sid = `${tag}-${armName}-${q.id}-${randomUUID().slice(0, 4)}`
    await client.call('session/new', { name: sid })
    sessions.push(sid)
    await client.call('harness/session/configure', {
      sessionId: sid,
      config: {
        ...modelConfig,
        tools: ['corpus'],
        system: systemPromptForPhase(evalPhase),
      },
    })
    if (!memoryEnabled) {
      await prompt(sid, '/memory off')
    }
    const start = Date.now()
    await prompt(sid, q.question)
    const latencyMs = Date.now() - start
    latencies.push(latencyMs)
    const snap = await snapshot(sid)
    const answer = snap.entries.at(-1)?.body || ''
    const telemetry = extractToolTelemetry(snap.entries)
    for (const [tool, count] of Object.entries(telemetry.toolsUsed)) {
      totalToolsUsed[tool] = (totalToolsUsed[tool] || 0) + count
    }
    totalFilteredSearchCalls += telemetry.filteredSearchCalls
    totalRangeReadCalls += telemetry.rangeReadCalls
    const score = scoreAnswer(answer, q)
    results.push({
      id: q.id,
      category: q.category,
      passed: score.passed,
      latencyMs,
      toolCallsCount: telemetry.totalCalls,
      toolsUsed: telemetry.toolsUsed,
      filteredSearchCalls: telemetry.filteredSearchCalls,
      rangeReadCalls: telemetry.rangeReadCalls,
      missing: score.missing,
      forbidden: score.forbidden,
      answer: answer.slice(0, 300),
    })
  }

  const passed = results.filter((r) => r.passed).length
  const totalToolCalls = results.reduce((sum, r) => sum + r.toolCallsCount, 0)
  latencies.sort((a, b) => a - b)
  const medianLatencyMs = latencies.length ? latencies[Math.floor(latencies.length / 2)] : 0

  return {
    arm: armName,
    phase: evalPhase,
    memoryEnabled,
    passed,
    total: results.length,
    accuracy: results.length ? Number((passed / results.length).toFixed(4)) : 0,
    avgToolCalls: results.length ? Number((totalToolCalls / results.length).toFixed(2)) : 0,
    totalToolsUsed,
    filteredSearchCalls: totalFilteredSearchCalls,
    rangeReadCalls: totalRangeReadCalls,
    medianLatencyMs,
    results,
  }
}

try {
  await client.start()
  const defaults = await client.call('harness/defaults')
  const urlOverride = process.env.EVAL_URL || process.env.SMOKE_URL
  const modelsEnv = process.env.EVAL_MODELS
  const singleModel = process.env.EVAL_MODEL || process.env.SMOKE_MODEL
  const models = modelsEnv
    ? modelsEnv.split(',').map((m) => m.trim()).filter(Boolean)
    : [singleModel || defaults.model]
  if (urlOverride || singleModel || modelsEnv) {
    assert.ok(urlOverride || defaults.url, 'Provider URL is required')
  }

  const seedConfig = {
    ...defaults,
    ...(urlOverride ? { url: urlOverride, headers: [], 'max-context': 80000 } : {}),
    model: models[0],
    key: '',
  }

  const fixture = buildFixture(tag)

  // Seed owner conversations (with /memory off so seeding does not populate shared memory).
  for (const conv of fixture.ownerConversations) {
    const sid = `${tag}-seed-${conv.suffix}`
    await client.call('session/new', { name: sid })
    sessions.push(sid)
    await client.call('harness/session/configure', {
      sessionId: sid,
      config: {
        ...seedConfig,
        tools: [],
        system: 'You are seeding a test conversation. Follow instructions directly and concisely.',
      },
    })
    await prompt(sid, '/memory off')
    for (const turn of conv.turns) {
      await prompt(sid, turn)
    }
  }

  // Seed multi-actor hand conversation so actor filters are exercised against real actor metadata.
  const teamSid = `${tag}-seed-${fixture.handConversation.suffix}`
  await client.call('session/new', { name: teamSid })
  sessions.push(teamSid)
  await client.call('harness/session/configure', {
    sessionId: teamSid,
    config: {
      ...seedConfig,
      tools: [],
      system: 'Acknowledge each team member update in one short sentence.',
    },
  })
  await prompt(teamSid, '/memory off')
  await hand.bind(teamSid, {
    address: `eval-only:${teamSid}`,
    sessionId: teamSid,
    actors: ['alice', 'bob', 'carol'],
  })
  bindings.push(teamSid)
  for (const obs of fixture.handConversation.observations) {
    await hand.observe(teamSid, obs)
    const reply = await until(
      async () => (await hand.outbox()).find((row) => row.sessionId === teamSid),
      `hand reply for ${obs.event}`,
    )
    await hand.deliver(reply.effectId, async () => `eval-delivered-${obs.event}`)
  }

  await drainCorpus()

  // Seed shared memories once; Arm 1 disables memory per session via /memory off.
  const controlSid = `${tag}-memory-seed`
  await client.call('session/new', { name: controlSid })
  sessions.push(controlSid)
  await client.call('harness/session/configure', {
    sessionId: controlSid,
    config: { ...seedConfig, tools: [] },
  })
  for (const mem of fixture.sharedMemories) {
    await prompt(controlSid, `/remember ${mem.name} ${mem.text}`)
    memoryNames.push(mem.name)
  }

  const byModel = []
  for (const model of models) {
    const modelConfig = { ...seedConfig, model }
    const logOnly = await runArm('log_only', modelConfig, fixture, {
      memoryEnabled: false,
      evalPhase: phase,
    })
    const logPlusMemory = await runArm('log_plus_memory', modelConfig, fixture, {
      memoryEnabled: true,
      evalPhase: phase,
    })
    byModel.push({
      model,
      log_only: logOnly,
      log_plus_memory: logPlusMemory,
    })
  }

  console.log(JSON.stringify({
    ok: true,
    tag,
    phase,
    fixtureConversations: fixture.ownerConversations.length + 1,
    questionsPerArm: fixture.questions.length,
    models: byModel,
  }, null, 2))
} finally {
  const cleanupErrors = []
  const clean = async (label, action) => {
    try { await action() }
    catch (error) { cleanupErrors.push(`${label}: ${error.message}`) }
  }
  if (sessions.length && memoryNames.length) {
    const cleaner = sessions[0]
    for (const name of memoryNames) {
      await clean(`forget ${name}`, () => prompt(cleaner, `/forget ${name}`))
    }
  }
  for (const id of bindings) {
    await clean(`disable hand binding ${id}`, () => hand.enable(id, false))
  }
  for (const sessionId of sessions.filter((id) => !bindings.includes(id))) {
    await clean(`delete session ${sessionId}`, () => client.call('session/delete', { sessionId }))
  }
  await clean('close client', () => client.close())
  if (cleanupErrors.length) {
    console.error('Cleanup warnings:', cleanupErrors)
  }
}
