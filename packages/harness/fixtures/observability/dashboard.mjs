// Emit an import payload for the local Grafana HTTP API.
import { pathToFileURL } from 'node:url'

const executions = '{service_name="/gall/harness"} |= "harness.run.settled"'
const deliveries = '{service_name=~"/gall/harness(-tlon)?"} |= "harness.delivery"'
const requested = `sum by (trace_id) (count_over_time(${deliveries} | delivery="requested" [$__range]))`
const states = `((max_over_time(${deliveries} | keep trace_id, delivery_rank | unwrap delivery_rank | __error__="" [$__range]) by (trace_id)) % 4) and on (trace_id) (${requested})`
const reviews = '{service_name="/gall/harness"} |= "harness.proactive.reviewed"'
// The review trace describes inference. The literal DM has its own ledger trace.
const selectedSends = `sum by (trace_id) (count_over_time(${reviews} | outcome="selected" | delivery_trace_id!="" | label_format trace_id=delivery_trace_id [$__range]))`
const selectedStates = `(${states}) and on (trace_id) (${selectedSends})`
function settledAt(filter = '') {
  return `max_over_time(${executions} ${filter} | label_format settled_ms="{{ __timestamp__ | unixEpochMillis }}" | unwrap settled_ms | __error__="" [$__range]) by (trace_id, execution, trigger, schedule, reason)`
}
function deliveryIssue(code, reason) {
  return `label_replace((${settledAt()} and on (trace_id) ((${states}) == ${code})), "reason", "${reason}", "trace_id", ".+")`
}

function named(query, label, name) {
  return `label_replace((${query}), "${label}", "${name}", "__name__", ".*")`
}

const stages = '{service_name="/gall/harness"} |= "harness.run.stage"'
function maximum(records, field, labels = 'trace_id') {
  return `max_over_time(${records} | ${field}!="" | unwrap ${field} | __error__="" [$__range]) by (${labels})`
}
const latestStage = `topk by (trace_id) (1, ${maximum(stages, 'stage_rank', 'trace_id, stage')})`
const ended = 'count_over_time({service_name="/gall/harness"} |~ "harness[.]run[.](settled|withdrawn)" [$__range])'
const executing = `((${maximum(stages, 'admitted_ms', 'trace_id, stage')} * -1 + $__to) and on (trace_id, stage) (${latestStage})) unless on (trace_id) (${ended})`
const sends = '{service_name=~"/gall/harness(-tlon)?"} |~ "harness[.](delivery|handoff)"'
// The ledger advances the attempt on claim. Within that attempt 0 is a
// dispatched send, 1–4 are receipts or resolutions, 5 is pending, and 6 is abandoned.
const liveState = `(${maximum(sends, 'live_rank')}) % 8`
function waiting(code, stage) {
  const age = `(${maximum(sends, 'admitted_ms')} * -1 + $__to)`
  return named(`${age} and on (trace_id) ((${liveState}) == ${code}) and on (trace_id) (${settledAt()})`, 'stage', stage)
}

const confirmed = `(${maximum(deliveries + ' | delivery="delivered"', 'elapsed_ms')}) and on (trace_id) ((${states}) == 3)`
const queueTime = maximum(stages + ' | stage="admitted"', 'queue_ms')
const toSettlement = maximum(executions + ' | execution="reply"', 'duration_ms')
const confirmedReply = `(${confirmed}) and on (trace_id) (${toSettlement})`

// A delivered failure notice is still a failed run. Restrict both sides to
// this window, so the last bucket includes receipts outside it.
const failures = settledAt('| trigger="scheduled" | execution="failure"')
const failedSchedules = [
  ['Notice delivered', `(${failures}) and on (trace_id) ((${states}) == 3)`],
  ['Send failed', `(${failures}) and on (trace_id) ((${states}) == 2)`],
  ['Uncertain', `(${failures}) and on (trace_id) ((${states}) < 2)`],
  ['No request observed', `(${failures}) unless on (trace_id) (${requested})`],
].map(([status, expr]) => named(`count by (reason) (${expr})`, 'notice', status)).join(' or on (reason, notice) ')

export const queries = {
  failedSchedules,
  authBeforeModel: `sum by (ship, harness_commit) (count_over_time(${executions} | trigger="scheduled" | reason="authentication" | execution="failure" | model_attempts="0" [$__range]))`,
  audiences: `sum by (surface, actor_role, execution) (count_over_time(${executions} | trigger="hand" [$__range]))`,
  recovery: `sum by (harness_commit, tool_recovery) (count_over_time(${executions} | tool_recovery!="" | tool_recovery!="none" [$__range]))`,
  releases: `sum by (harness_commit, trigger, execution) (count_over_time(${executions} [$__range]))`,
  browser: `sum by (browser_operation, browser_result) (count_over_time({service_name="/gall/harness"} |= "harness.tool.execution" | browser_operation!="" [$__range]))`,
  inFlight: [
    executing,
    waiting(5, 'waiting_for_hand'),
    waiting(0, 'waiting_on_delivery'),
  ].map(expr => `(${expr})`).join(' or on (trace_id) '),
  confirmedTime: [
    ['Queue', queueTime],
    ['Execution', `(${toSettlement}) - on (trace_id) (${queueTime})`],
    ['Delivery', `(${confirmed}) - on (trace_id) (${toSettlement})`],
    ['End to end', confirmedReply],
  ].map(([phase, expr]) => named(`(${expr}) and on (trace_id) (${confirmedReply})`, 'phase', phase)).join(' or on (trace_id, phase) '),
  scheduleLag: maximum('{service_name="/gall/harness"} |= "harness.schedule.started"', 'lateness_ms', 'schedule, trace_id'),
  attempts: 'sum by (provider, model, route, outcome) (count_over_time({service_name="/gall/harness"} |= "harness.model.attempt" [$__range]))',
  toolFailures: 'sum by (tool) (count_over_time({service_name="/gall/harness"} |= "harness.tool.execution" | outcome="error" [$__range]))',
  interactive: `sum by (trigger, execution) (count_over_time(${executions} | trigger=~"acp|hand" [$__range]))`,
  scheduled: `sum by (schedule, execution) (count_over_time(${executions} | trigger="scheduled" [$__range]))`,
  proactive: `sum by (outcome) (count_over_time(${reviews} [$__range]))`,
  proactiveDelivery: [
    ['Confirmed', `(${selectedStates}) == 3`],
    ['Failed', `(${selectedStates}) == 2`],
    ['Uncertain', `(${selectedStates}) < 2`],
    ['No request observed', `(${selectedSends}) unless on (trace_id) (${requested})`],
  ].map(([name, expr]) => named(`count(${expr}) or vector(0)`, 'outcome', name)).join(' or on (outcome) '),
  delivery: [
    ['Confirmed', '== 3'],
    ['Failed', '== 2'],
    ['Uncertain', '< 2'],
  ].map(([name, condition]) => named(`count((${states}) ${condition}) or vector(0)`, 'outcome', name)).join(' or on (outcome) '),
  duration: [0.50, 0.95].map(q => named(
    `quantile_over_time(${q}, ${executions} | unwrap duration_ms | __error__="" [$__range]) by (trigger, schedule)`,
    'percentile', 'p' + q * 100,
  )).join(' or on (trigger, schedule, percentile) '),
  unhealthy: [
    settledAt('| execution=~"failure|cancelled"'),
    deliveryIssue(2, 'hand_reported_failure'),
    deliveryIssue(1, 'uncertain_hand_receipt'),
    deliveryIssue(0, 'missing_acknowledgement'),
  ].join(' or on (trace_id) '),
}

const loki = { type: 'loki', uid: 'loki' }
const tempoLink = '/explore?schemaVersion=1&panes=' + encodeURIComponent(JSON.stringify({
  trace: { datasource: 'tempo', queries: [{ refId: 'A', queryType: 'traceql', query: 'TRACE_ID' }],
    range: { from: 'now-1h', to: 'now' } },
})).replace('TRACE_ID', '${__value.raw}')

function table(id, title, description, x, y, w, h, expr, columns, options = {}) {
  return {
    id, title, description, type: 'table', datasource: loki, gridPos: { x, y, w, h },
    targets: [{ datasource: loki, editorMode: 'code', expr, queryType: 'instant', refId: 'A' }],
    transformations: [
      { id: 'labelsToFields', options: { mode: 'columns' } },
      { id: 'organize', options: {
        excludeByName: { Time: true },
        indexByName: Object.fromEntries(columns.map(([name], index) => [name, index])),
        renameByName: Object.fromEntries(columns),
      } },
    ],
    fieldConfig: { defaults: {}, overrides: [
      ...columns.filter(([, , width]) => width).map(([, name, width]) => ({
        matcher: { id: 'byName', options: name }, properties: [{ id: 'custom.width', value: width }],
      })),
      ...(options.overrides || []),
    ] },
    options: { sortBy: options.sortBy || [] },
  }
}

const traceOverride = { matcher: { id: 'byName', options: 'Trace ID' }, properties: [
  { id: 'links', value: [{ title: '${__value.raw}', url: tempoLink }] },
  { id: 'custom.cellOptions', value: { type: 'data-links' } },
] }
function timingOptions(column) {
  return { sortBy: [{ displayName: column, desc: true }], overrides: [
    traceOverride, { matcher: { id: 'byName', options: column }, properties: [{ id: 'unit', value: 'ms' }] },
  ] }
}

export const dashboard = {
  uid: 'local-harness-health', title: 'Harness · Local run health', schemaVersion: 39,
  tags: ['harness', 'local'], refresh: '5s', time: { from: 'now-30m', to: 'now' },
  panels: [
    table(8, 'Turns in flight', 'Oldest open turns first. Age runs from input acceptance. The latest observed stage is reconstructed from events in the selected window.', 0, 0, 14, 7, queries.inFlight,
      [['stage', 'Waiting stage'], ['trace_id', 'Trace ID'], ['Value #A', 'Age']], timingOptions('Age')),
    table(9, 'Scheduled prompt start delay', 'Time from the scheduled due time to dispatch on the ship, including catch-up after downtime.', 14, 0, 10, 7, queries.scheduleLag,
      [['schedule', 'Schedule'], ['trace_id', 'Trace ID'], ['Value #A', 'Start delay']], timingOptions('Start delay')),
    table(1, 'Interactive turn health', 'Settled ACP and hand inputs by execution result. Silence is a completed turn with no reply.', 0, 7, 12, 5, queries.interactive,
      [['trigger', 'Trigger'], ['execution', 'Execution'], ['Value #A', 'Turns']]),
    table(2, 'Scheduled prompt health', 'Settled scheduler-driven model prompts. Schedule identities are hashed. Literal reminders have no model execution.', 12, 7, 12, 5, queries.scheduled,
      [['schedule', 'Schedule'], ['execution', 'Execution'], ['Value #A', 'Runs']]),
    table(3, 'Requested Tlon delivery outcomes', 'Each requested send has one outcome, using its newest observed attempt in the window. A hand receipt confirms delivery or failure. Requests with missing acknowledgement remain uncertain. Silence requests no send.', 0, 12, 12, 7, queries.delivery,
      [['outcome', 'Outcome'], ['Value #A', 'Sends']]),
    table(4, 'Time to execution settlement', 'Milliseconds from input admission to settlement, including queue time and excluding delivery. All settled results contribute.', 12, 12, 12, 8, queries.duration,
      [['trigger', 'Trigger', 75], ['schedule', 'Schedule', 166], ['percentile', 'Percentile', 89], ['Value #A', 'Duration', 93]],
      { overrides: [{ matcher: { id: 'byName', options: 'Duration' }, properties: [{ id: 'unit', value: 'ms' }] }] }),
    table(5, 'Recent unhealthy runs', 'One row per run with an execution failure, cancellation, or unconfirmed Tlon delivery. Execution reasons take precedence. The Trace ID opens the admission-to-settlement span.', 0, 20, 24, 8, queries.unhealthy,
      [['Value #A', 'Settled at', 160], ['trigger', 'Trigger', 68], ['schedule', 'Schedule', 160], ['execution', 'Execution', 85], ['reason', 'Reason', 178], ['trace_id', 'Trace ID', 249]], {
        sortBy: [{ displayName: 'Settled at', desc: true }],
        overrides: [
          { matcher: { id: 'byName', options: 'Settled at' }, properties: [{ id: 'unit', value: 'dateTimeAsIso' }] },
          traceOverride,
        ],
      }),
    table(6, 'Model attempts', 'Each dispatched model request counts once, including failed attempts in a recovered turn.', 0, 28, 14, 7, queries.attempts,
      [['provider', 'Provider'], ['model', 'Model'], ['route', 'Route'], ['outcome', 'Outcome'], ['Value #A', 'Attempts']]),
    table(7, 'Tool failures', 'Completed tool executions that returned an error, grouped by tool name.', 14, 28, 10, 7, queries.toolFailures,
      [['tool', 'Tool'], ['Value #A', 'Failures']]),
    table(10, 'Time to confirmed Messenger reply', 'Admission through the hand receipt for each confirmed reply. Delivery includes the handoff after execution settles.', 0, 35, 24, 8, queries.confirmedTime,
      [['trace_id', 'Trace ID'], ['phase', 'Phase'], ['Value #A', 'Duration']], timingOptions('Duration')),
    table(11, 'Proactive review outcomes', 'Reviews that ran inference, including discarded results. A selected message has entered the delivery ledger.', 0, 43, 12, 6, queries.proactive,
      [['outcome', 'Outcome'], ['Value #A', 'Reviews']]),
    table(12, 'Delivery of selected proactive messages', 'DMs selected within the time window, joined to their latest observed Messenger receipt. Include the selection and receipt in the time range.', 12, 43, 12, 6, queries.proactiveDelivery,
      [['outcome', 'Outcome'], ['Value #A', 'Messages']]),
    table(13, 'Scheduled failures by notice outcome', 'Every row counts failed jobs, even when their failure notice arrived. Include the request and receipt in the time range.', 0, 49, 12, 7, queries.failedSchedules,
      [['reason', 'Reason'], ['notice', 'Failure notice'], ['Value #A', 'Failed runs']]),
    table(14, 'Scheduled authentication failures before a model attempt', 'Check for a shared provider or login problem on ships with multiple failed schedules. Only runs reporting zero model attempts qualify.', 12, 49, 12, 7, queries.authBeforeModel,
      [['ship', 'Ship'], ['harness_commit', 'Harness build'], ['Value #A', 'Failed runs']], { sortBy: [{ displayName: 'Failed runs', desc: true }] }),
    table(15, 'Interactive turns by speaker', 'Hand inputs only. Older builds can omit the role or report system for human speakers.', 0, 56, 12, 7, queries.audiences,
      [['surface', 'Surface'], ['actor_role', 'Speaker'], ['execution', 'Execution'], ['Value #A', 'Turns']]),
    table(16, 'Execution by Harness build', 'Build comes from the Harness desk. Older builds lack this field and unstamped builds report unknown.', 12, 56, 12, 7, queries.releases,
      [['harness_commit', 'Harness build'], ['trigger', 'Trigger'], ['execution', 'Execution'], ['Value #A', 'Turns']]),
    table(17, 'Turns with tool errors', 'Counts a turn once. A recovered tool call can still leave the user’s task unfinished.', 0, 63, 12, 7, queries.recovery,
      [['harness_commit', 'Harness build'], ['tool_recovery', 'Recovery'], ['Value #A', 'Turns']]),
    table(18, 'Browser operations', 'Includes the result of each instrumented browser call, including errors returned in successful HTTP responses.', 12, 63, 12, 7, queries.browser,
      [['browser_operation', 'Operation'], ['browser_result', 'Result'], ['Value #A', 'Calls']]),
  ],
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ dashboard, overwrite: true }))
}
