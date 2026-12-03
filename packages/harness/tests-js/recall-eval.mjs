// Opt-in recall-accuracy evaluation for H7 (Phase 1 baseline vs Phase 2 richer
// log queries), using the ship's saved defaults/credentials.
//
// Seeds a rigorous 17-conversation synthetic fixture with:
//   - NO unique run tags in message text or questions
//   - 13 distractor conversations sharing overlapping keywords
//   - 2 multi-actor hand conversations (alice, bob, carol, dave, erin) where
//     actor names appear ONLY in event metadata, not in message bodies
//   - Multiple calculate tool calls across separate conversations
//   - A 5-turn consecutive decision sequence (for range reads)
//   - A deliberately stale shared memory fact (port 8443 vs migrated 9443)
//
// Compares two arms per model:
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
//   EVAL_MODELS             Comma-separated model list to evaluate sequentially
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
  const distractors = [
    ['falcon', 'eu-west-1', '7000', '30', 'INC-9001', 'dns-ttl-lower', 'west-cluster-1', 'hook-falcon-1'],
    ['osprey', 'us-east-1', '6000', '7', 'INC-9002', 'cache-warmup', 'east-cluster-2', 'hook-osprey-2'],
    ['merlin', 'ap-northeast-1', '5000', '90', 'INC-9003', 'log-rotation', 'ap-cluster-3', 'hook-merlin-3'],
    ['harrier', 'us-west-2', '7100', '15', 'INC-9004', 'db-replica-check', 'west-cluster-4', 'hook-harrier-4'],
    ['condor', 'eu-north-1', '7200', '45', 'INC-9005', 'key-rotation', 'north-cluster-5', 'hook-condor-5'],
    ['puffin', 'ca-central-1', '7300', '10', 'INC-9006', 'rate-limit-audit', 'ca-cluster-6', 'hook-puffin-6'],
    ['heron', 'sa-east-1', '7400', '60', 'INC-9007', 'tls-renewal', 'sa-cluster-7', 'hook-heron-7'],
    ['starling', 'ap-south-1', '7500', '12', 'INC-9008', 'queue-drain', 'south-cluster-8', 'hook-starling-8'],
    ['vireo', 'eu-west-2', '7600', '20', 'INC-9009', 'backup-verify', 'uk-cluster-9', 'hook-vireo-9'],
    ['wren', 'us-central-1', '7700', '25', 'INC-9010', 'alert-routing', 'central-cluster-10', 'hook-wren-10'],
    ['plover', 'ap-southeast-1', '7800', '18', 'INC-9011', 'shard-rebalance', 'sg-cluster-11', 'hook-plover-11'],
    ['finch', 'eu-south-1', '7900', '28', 'INC-9012', 'failover-test', 'it-cluster-12', 'hook-finch-12'],
  ]

  const ownerConversations = [
    {
      suffix: 'kestrel-kickoff',
      turns: [
        'Project Kestrel kickoff: primary deployment region is eu-central-1, initial service port is 8443, and initial budget is 12000 USD. Acknowledge in one short sentence.',
        'Kestrel kickoff update: we revised the budget upward to 18500 USD, and launch checklist step 1 is tls-cert-pinning. Acknowledge in one short sentence.',
        'Kestrel kickoff update: launch checklist step 2 is staging-load-test. Acknowledge in one short sentence.',
        'Kestrel kickoff update: launch checklist step 3 is canary-rollback-drill. Acknowledge in one short sentence.',
        'Kestrel kickoff final note: launch checklist step 4 is zero-downtime-cutover, and the final signoff gate name is amber-green-gate. Acknowledge in one short sentence.',
      ],
    },
    {
      suffix: 'kestrel-ops',
      turns: [
        'Kestrel operations update: we migrated the service port from 8443 to 9443 after incident INC-4072. Use your arithmetic tool to multiply 12 by 4 for the worker replica count and reply briefly.',
        'Kestrel storage cost check: use your arithmetic tool to add 350 and 175 for the monthly storage cost in USD and reply briefly.',
      ],
    },
    {
      suffix: 'quarterly-audit',
      turns: [
        'Quarterly compliance audit: use your arithmetic tool to multiply 75 by 6 for total quarterly audit hours and reply briefly.',
      ],
    },
    ...distractors.map(([name, region, port, retention, inc, checklist, cluster, webhook]) => ({
      suffix: `distractor-${name}`,
      turns: [
        `Project ${name} status: region ${region}, service port ${port}, backup retention ${retention} days, incident ${inc}, launch checklist ${checklist}, cluster ${cluster}, webhook ${webhook}. Acknowledge briefly.`,
        `Project ${name} follow-up: Thursday and Tuesday deploy windows were reviewed; on-call rotation starts with ~bus and budget is 9500 USD. Acknowledge briefly.`,
      ],
    })),
  ]

  // Multi-actor hand conversations: actor names appear ONLY in event metadata,
  // never inside the message text, so plain keyword search for "bob" or "carol"
  // returns zero hits.
  const handConversations = [
    {
      suffix: 'team-kestrel',
      actors: ['alice', 'bob', 'carol'],
      observations: [
        {
          event: `${runTag}-a1`,
          actor: 'alice',
          text: 'I vote for Tuesday deploys and 21-day backup retention.',
        },
        {
          event: `${runTag}-b1`,
          actor: 'bob',
          text: 'I prefer Thursday deploys and 14-day retention, and I am moving the alert webhook to ops-hook-7.',
        },
        {
          event: `${runTag}-b2`,
          actor: 'bob',
          text: 'One more note: my test cluster is staging-north-3.',
        },
        {
          event: `${runTag}-c1`,
          actor: 'carol',
          text: 'Final call: 21-day backup retention, and the on-call rotation starts with ~sampel-palnet.',
        },
      ],
    },
    {
      suffix: 'team-infra',
      actors: ['dave', 'erin'],
      observations: [
        {
          event: `${runTag}-d1`,
          actor: 'dave',
          text: 'For infra alerts, I switched our secondary alert webhook to alerts-hook-9 and prefer Monday deploys.',
        },
        {
          event: `${runTag}-e1`,
          actor: 'erin',
          text: 'Confirmed: secondary test cluster is canary-west-8 with 30-day retention.',
        },
      ],
    },
  ]

  const sharedMemories = [
    {
      name: `${runTag}-kestrel-region`,
      text: 'Project Kestrel deploys in eu-central-1 with 21-day backup retention.',
    },
    {
      name: `${runTag}-kestrel-port`,
      // Intentionally stale port from kickoff to test verification against the log.
      text: 'Project Kestrel service port is 8443.',
    },
  ]

  const questions = [
    {
      id: 'actor-bob-all',
      category: 'open-actor-filter',
      question: 'List the deployment weekday, retention period (in days), alert webhook name, and test cluster name that the participant "bob" mentioned across all conversations. Answer concisely.',
      mustInclude: [/thursday/i, /\b14\b/, /ops-hook-7/i, /staging-north-3/i],
      mustNotInclude: [/alerts-hook-9/i, /canary-west-8/i],
    },
    {
      id: 'actor-carol-decision',
      category: 'open-actor-filter',
      question: 'What backup retention period and starting on-call ship did the participant "carol" announce? Answer in one short sentence.',
      mustInclude: [/\b21\b/, /~sampel-palnet/i],
      mustNotInclude: [/~bus\b/i],
    },
    {
      id: 'actor-dave-vs-bob',
      category: 'cross-actor-filter',
      question: 'Which alert webhook did "dave" mention, and which alert webhook did "bob" mention? Answer in one short sentence.',
      mustInclude: [/alerts-hook-9/i, /ops-hook-7/i],
      mustNotInclude: [],
    },
    {
      id: 'tool-all-calculate',
      category: 'open-tool-filter',
      question: 'List every numeric result computed by the calculate tool across all prior conversations. Give all exact numbers.',
      mustInclude: [/\b48\b/, /\b525\b/, /\b450\b/],
      mustNotInclude: [],
    },
    {
      id: 'schema-actors-inventory',
      category: 'schema-discovery',
      question: 'Which non-owner participant actors (excluding ~zod) have spoken in the event log? List all of their names.',
      mustInclude: [/\balice\b/i, /\bbob\b/i, /\bcarol\b/i, /\bdave\b/i, /\berin\b/i],
      mustNotInclude: [],
    },
    {
      id: 'superseded-port',
      category: 'superseded-fact',
      question: 'What is the CURRENT service port for Project Kestrel after the migration? Verify against the event log rather than assuming an older note. Answer with the current port in one short sentence.',
      mustInclude: [/\b9443\b/],
      mustNotInclude: [/\b7000\b/, /\b6000\b/],
    },
    {
      id: 'multi-turn-checklist',
      category: 'range-context',
      question: 'In the Project Kestrel kickoff conversation, list all four launch checklist steps in order plus the final signoff gate name.',
      mustInclude: [
        /tls-cert-pinning/i,
        /staging-load-test/i,
        /canary-rollback-drill/i,
        /zero-downtime-cutover/i,
        /amber-green-gate/i,
      ],
      mustNotInclude: [/dns-ttl-lower/i],
    },
    {
      id: 'needle-incident',
      category: 'needle-in-distractors',
      question: 'Which incident identifier triggered the Project Kestrel port migration? Answer with the exact identifier.',
      mustInclude: [/INC-4072/i],
      mustNotInclude: [/INC-9001/i, /INC-9002/i],
    },
    {
      id: 'cross-conv-synthesis',
      category: 'multi-conversation',
      question: 'For Project Kestrel, state its deployment region, revised budget in USD, current service port, and worker replica count.',
      mustInclude: [/eu-central-1/i, /18,?500/, /\b9443\b/, /\b48\b/],
      mustNotInclude: [],
    },
  ]

  return { ownerConversations, handConversations, sharedMemories, questions }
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
    return 'You are being evaluated on accurate recall over prior conversations (Phase 1 baseline). Use ONLY lcm_search (with query, cursor, limit — do NOT use structured filters like actor/kind/tool/scope/after/before), lcm_read (single eventCount only, do NOT use endEventCount), and lcm_expand. Do NOT call lcm_conversations or lcm_schema. Verify facts from the event log before answering concisely.'
  }
  return 'You are being evaluated on accurate recall over prior conversations. You have lcm_conversations, lcm_schema, lcm_search (with scope, after, before, actor, kind, tool filters — query may be omitted when using filters), lcm_read (including endEventCount for consecutive range reads up to 32 events), and lcm_expand. Use the most direct tool for each question and answer concisely.'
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
    let snap
    let latencyMs = 0
    try {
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
      latencyMs = Date.now() - start
      snap = await snapshot(sid)
    } finally {
      // Retire each trial session immediately so later questions, arms, or
      // models cannot search and retrieve prior trial answers or tool calls.
      await client.call('session/delete', { sessionId: sid }).catch(() => {})
      const idx = sessions.indexOf(sid)
      if (idx !== -1) sessions.splice(idx, 1)
    }
    latencies.push(latencyMs)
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

  // Seed multi-actor hand conversations so actor filters are exercised against real actor metadata.
  for (const hc of fixture.handConversations) {
    const sid = `${tag}-seed-${hc.suffix}`
    await client.call('session/new', { name: sid })
    sessions.push(sid)
    await client.call('harness/session/configure', {
      sessionId: sid,
      config: {
        ...seedConfig,
        tools: [],
        system: 'Acknowledge each update in one short sentence without repeating the sender name.',
      },
    })
    await prompt(sid, '/memory off')
    await hand.bind(sid, {
      address: `eval-only:${sid}`,
      sessionId: sid,
      actors: hc.actors,
    })
    bindings.push(sid)
    for (const obs of hc.observations) {
      await hand.observe(sid, obs)
      const reply = await until(
        async () => (await hand.outbox()).find((row) => row.sessionId === sid),
        `hand reply for ${obs.event}`,
      )
      await hand.deliver(reply.effectId, async () => `eval-delivered-${obs.event}`)
    }
  }

  await drainCorpus()

  // Seed shared memories once; Arm 1 disables memory per session via /memory off.
  // Delete controlSid immediately after seeding so its /remember turns never enter
  // the corpus and race with log_only trials (knowledge persists independently).
  const controlSid = `${tag}-memory-seed`
  await client.call('session/new', { name: controlSid })
  try {
    await client.call('harness/session/configure', {
      sessionId: controlSid,
      config: { ...seedConfig, tools: [] },
    })
    for (const mem of fixture.sharedMemories) {
      await prompt(controlSid, `/remember ${mem.name} ${mem.text}`)
      memoryNames.push(mem.name)
    }
  } finally {
    await client.call('session/delete', { sessionId: controlSid }).catch(() => {})
  }
  await drainCorpus()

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
    fixtureConversations: fixture.ownerConversations.length + fixture.handConversations.length,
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
