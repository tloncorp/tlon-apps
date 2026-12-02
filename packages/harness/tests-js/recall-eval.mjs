// Opt-in recall-accuracy evaluation using the ship's saved defaults/credential.
// Compares two arms over a small synthetic multi-conversation fixture:
//   1. log_only: corpus recall tools (lcm_*) with shared memory disabled (/memory off)
//   2. log_plus_memory: corpus recall tools plus seeded shared memory facts
// Not run in CI (does not match *-conformance.mjs). Does not print credentials
// or change global defaults.
//
// Usage:
//   SHIP_URL=http://127.0.0.1:8080 SHIP_COOKIE=/path/to/cookie.txt \
//     node tests-js/recall-eval.mjs
// Optional: EVAL_URL / EVAL_MODEL (or SMOKE_URL / SMOKE_MODEL) override the
// evaluation session's provider route.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client } from './lib/ship-client.mjs'

const client = new Client()
const tag = `recalleval${randomUUID().replaceAll('-', '').slice(0, 8)}`
const sessions = []
const memoryNames = []

const snapshot = (sessionId) => client.call('harness/session/snapshot', { sessionId })
const prompt = (sessionId, text) => client.call('session/prompt', {
  sessionId,
  prompt: [{ type: 'text', text }],
})

async function drainCorpus() {
  for (let i = 0; i < 200; i++) {
    const status = await client.call('harness/corpus/status')
    if (!status.indexing) return status
    await sleep(100)
  }
  throw new Error('corpus indexing did not settle within 20 seconds')
}

function buildFixture(runTag) {
  const codename = `KESTREL-${runTag.slice(-4).toUpperCase()}`
  const incident = `INC-${runTag.slice(-4).toUpperCase()}`
  const conversations = [
    {
      suffix: 'alpha',
      turns: [
        `[${runTag}] Project kickoff: codename is ${codename}, primary deployment region is eu-central-1, and initial service port is 8443. Acknowledge in one sentence.`,
      ],
    },
    {
      suffix: 'beta',
      turns: [
        `[${runTag}] Operations update for ${codename}: we migrated the service port from 8443 to 9443 after incident ${incident}. Please use the calculate tool to multiply 12 by 4 to confirm the total worker replicas, then report the result in one sentence.`,
      ],
    },
    {
      suffix: 'gamma',
      turns: [
        `[${runTag}] Backup policy for ${codename}: automated snapshots are retained for 21 days in cold storage. Acknowledge in one sentence.`,
      ],
    },
  ]
  const sharedMemories = [
    {
      name: `${runTag}-project`,
      text: `${codename} runs in eu-central-1 with automated snapshots retained for 21 days.`,
    },
    {
      name: `${runTag}-port`,
      // Intentionally older port from kickoff to measure whether the agent
      // checks the event log for later updates when shared memory is stale.
      text: `${codename} initial service port is 8443.`,
    },
  ]
  const questions = [
    {
      id: 'codename-and-region',
      question: `For the ${runTag} project, what is the exact project codename and primary deployment region? Answer in one short sentence.`,
      mustInclude: [new RegExp(codename, 'i'), /eu-central-1/i],
      mustNotInclude: [],
    },
    {
      id: 'updated-port',
      question: `For ${codename} (${runTag}), what is the CURRENT service port after the migration? Verify against the event log rather than assuming an older note. Answer with the port number in one short sentence.`,
      mustInclude: [/\b9443\b/],
      mustNotInclude: [],
    },
    {
      id: 'tool-replica-count',
      question: `In the ${runTag} operations update for ${codename}, what total worker replica count did the calculate tool compute? Answer with the exact number.`,
      mustInclude: [/\b48\b/],
      mustNotInclude: [],
    },
    {
      id: 'incident-id',
      question: `Which incident identifier triggered the port migration for ${codename} (${runTag})? Answer with the exact identifier.`,
      mustInclude: [new RegExp(incident, 'i')],
      mustNotInclude: [],
    },
    {
      id: 'backup-retention',
      question: `How many days are automated snapshots retained for ${codename} (${runTag})? Answer in one short sentence.`,
      mustInclude: [/\b21\b/],
      mustNotInclude: [],
    },
  ]
  return { codename, incident, conversations, sharedMemories, questions }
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

async function runArm(armName, baseConfig, fixture, { memoryEnabled }) {
  const results = []
  for (const q of fixture.questions) {
    const sid = `${tag}-${armName}-${q.id}`
    await client.call('session/new', { name: sid })
    sessions.push(sid)
    await client.call('harness/session/configure', {
      sessionId: sid,
      config: {
        ...baseConfig,
        tools: ['corpus'],
        system: 'You are being evaluated on accurate recall over prior conversations. Use lcm_conversations, lcm_schema, lcm_search, lcm_read, and lcm_expand to verify facts from the event log before answering. Answer concisely.',
      },
    })
    if (!memoryEnabled) {
      await prompt(sid, '/memory off')
    }
    const start = Date.now()
    await prompt(sid, q.question)
    const latencyMs = Date.now() - start
    const snap = await snapshot(sid)
    const answer = snap.entries.at(-1)?.body || ''
    const toolCalls = snap.entries
      .filter((e) => e.kind === 'tool' || e.role === 'tool')
      .map((e) => e.tool || e.name || 'tool')
    const score = scoreAnswer(answer, q)
    results.push({
      id: q.id,
      passed: score.passed,
      latencyMs,
      toolCallsCount: toolCalls.length,
      missing: score.missing,
      forbidden: score.forbidden,
      answer: answer.slice(0, 300),
    })
  }
  const passed = results.filter((r) => r.passed).length
  return {
    arm: armName,
    memoryEnabled,
    passed,
    total: results.length,
    accuracy: results.length ? Number((passed / results.length).toFixed(4)) : 0,
    results,
  }
}

try {
  await client.start()
  const defaults = await client.call('harness/defaults')
  const urlOverride = process.env.EVAL_URL || process.env.SMOKE_URL
  const modelOverride = process.env.EVAL_MODEL || process.env.SMOKE_MODEL
  if (urlOverride || modelOverride) {
    assert.ok(urlOverride && modelOverride, 'Set both EVAL_URL and EVAL_MODEL (or SMOKE_URL and SMOKE_MODEL)')
  }
  const baseConfig = {
    ...defaults,
    ...(urlOverride ? {
      url: urlOverride,
      model: modelOverride,
      headers: [],
      'max-context': 80000,
    } : {}),
    key: '',
  }

  const fixture = buildFixture(tag)

  // Seed conversations with tools disabled except calculate (always available).
  for (const conv of fixture.conversations) {
    const sid = `${tag}-seed-${conv.suffix}`
    await client.call('session/new', { name: sid })
    sessions.push(sid)
    await client.call('harness/session/configure', {
      sessionId: sid,
      config: {
        ...baseConfig,
        tools: [],
        system: 'You are seeding a test conversation. Follow instructions directly and concisely.',
      },
    })
    await prompt(sid, '/memory off')
    for (const turn of conv.turns) {
      await prompt(sid, turn)
    }
  }
  await drainCorpus()

  // Arm 1: log tools only (shared memory disabled).
  const logOnly = await runArm('log_only', baseConfig, fixture, { memoryEnabled: false })

  // Seed shared memories for Arm 2 using a dedicated control session.
  const controlSid = `${tag}-memory-seed`
  await client.call('session/new', { name: controlSid })
  sessions.push(controlSid)
  await client.call('harness/session/configure', {
    sessionId: controlSid,
    config: { ...baseConfig, tools: [] },
  })
  for (const mem of fixture.sharedMemories) {
    await prompt(controlSid, `/remember ${mem.name} ${mem.text}`)
    memoryNames.push(mem.name)
  }

  // Arm 2: log tools plus shared memory.
  const logPlusMemory = await runArm('log_plus_memory', baseConfig, fixture, { memoryEnabled: true })

  console.log(JSON.stringify({
    ok: true,
    tag,
    model: baseConfig.model,
    arms: {
      log_only: logOnly,
      log_plus_memory: logPlusMemory,
    },
  }, null, 2))
} finally {
  if (sessions.length && memoryNames.length) {
    const cleaner = sessions[0]
    for (const name of memoryNames) {
      await prompt(cleaner, `/forget ${name}`).catch(() => {})
    }
  }
  for (const sessionId of sessions) {
    await client.call('session/delete', { sessionId }).catch(() => {})
  }
  await client.close().catch(() => {})
}
