// Run against an empty, disposable local Loki. No ship or provider is needed.
import assert from 'node:assert/strict'
import { dashboard, queries } from '../fixtures/observability/dashboard.mjs'
import { instant } from './lib/loki.mjs'

const end = Date.now()
const start = end - 60_000
let sequence = 0
const streams = []
function record(event, trace, fields, service = '/gall/harness') {
  const ts = BigInt(start + ++sequence * 10) * 1_000_000n
  const data = { trace_id: trace.toString(16).padStart(32, '0'), ...fields }
  streams.push({ stream: { service_name: service, ship: 'fixture' }, values: [[String(ts), event, data]] })
}
function settle(trace, fields) {
  record('harness.run.settled', trace, {
    harness_commit: 'fixture-build', trigger: 'scheduled', execution: 'failure',
    reason: 'authentication', model_attempts: '0', duration_ms: '30', ...fields,
  })
}
function send(trace, delivery, rank) {
  record('harness.delivery', trace, { delivery, delivery_rank: String(rank), elapsed_ms: '50' },
    delivery === 'requested' ? '/gall/harness-tlon' : '/gall/harness')
}
for (let i = 1; i <= 12; i++) {
  settle(i, { schedule: String(i) })
  if (i <= 11) send(i, 'requested', 4)
  if (i <= 10) send(i, 'delivered', 7)
}
// A failed send superseded by a successful retry is one confirmed notice.
settle(13, { reason: 'model', model_attempts: '1' })
send(13, 'requested', 4)
send(13, 'failed', 6)
send(13, 'requested', 8)
send(13, 'delivered', 11)
settle(14, { execution: 'reply', reason: '', model_attempts: '1', trigger: 'hand',
  surface: 'dm', actor_role: 'owner', tool_recovery: 'self_recovered' })
send(14, 'requested', 4)
send(14, 'delivered', 7)
record('harness.tool.execution', 14, { browser_operation: 'browser_session_create', browser_result: 'ok' })
const pushed = await fetch('http://127.0.0.1:3100/loki/api/v1/push', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ streams }),
})
assert.equal(pushed.status, 204, await pushed.text())
const rows = {}
for (const [name, expr] of Object.entries(queries)) {
  assert.ok(dashboard.panels.some(panel => panel.targets.some(target => target.expr === expr)), name)
  rows[name] = await instant(expr, start, end)
}
assert.deepEqual(rows.authBeforeModel, [{ ship: 'fixture', harness_commit: 'fixture-build', value: 12 }])
assert.deepEqual(Object.fromEntries(rows.failedSchedules.map(row => [row.reason + '/' + row.notice, row.value])), {
  'authentication/Notice delivered': 10, 'authentication/Uncertain': 1,
  'authentication/No request observed': 1, 'model/Notice delivered': 1,
})
assert.deepEqual(rows.audiences, [{ actor_role: 'owner', surface: 'dm', execution: 'reply', value: 1 }])
assert.equal(rows.releases.find(row => row.execution === 'failure').value, 13)
assert.equal(rows.recovery.find(row => row.tool_recovery === 'self_recovered').value, 1)
assert.equal(rows.browser.find(row => row.browser_result === 'ok').value, 1)
console.log('Release dashboard verified against local Loki, including retries and missing receipts.')
