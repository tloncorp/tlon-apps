// Emit an import payload for the local Grafana HTTP API.
import { pathToFileURL } from 'node:url'

const executions = '{service_name="/gall/harness"} |= "harness.run.settled"'
const deliveries = '{service_name=~"/gall/harness(-tlon)?"} |= "harness.delivery"'
const requested = `sum by (trace_id) (count_over_time(${deliveries} | delivery="requested" [$__range]))`
const states = `((max_over_time(${deliveries} | keep trace_id, delivery_rank | unwrap delivery_rank | __error__="" [$__range]) by (trace_id)) % 4) and on (trace_id) (${requested})`
function settledAt(filter = '') {
  return `max_over_time(${executions} ${filter} | label_format settled_ms="{{ __timestamp__ | unixEpochMillis }}" | unwrap settled_ms | __error__="" [$__range]) by (trace_id, execution, trigger, schedule, reason)`
}
function deliveryIssue(code, reason) {
  return `label_replace((${settledAt()} and on (trace_id) ((${states}) == ${code})), "reason", "${reason}", "trace_id", ".+")`
}

function named(query, label, name) {
  return `label_replace((${query}), "${label}", "${name}", "__name__", ".*")`
}

export const queries = {
  attempts: 'sum by (provider, model, route, outcome) (count_over_time({service_name="/gall/harness"} |= "harness.model.attempt" [$__range]))',
  toolFailures: 'sum by (tool) (count_over_time({service_name="/gall/harness"} |= "harness.tool.execution" | outcome="error" [$__range]))',
  interactive: `sum by (trigger, execution) (count_over_time(${executions} | trigger!="scheduled" [$__range]))`,
  scheduled: `sum by (schedule, execution) (count_over_time(${executions} | trigger="scheduled" [$__range]))`,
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

export const dashboard = {
  uid: 'local-harness-health', title: 'Harness · Local run health', schemaVersion: 39,
  tags: ['harness', 'local'], time: { from: 'now-30m', to: 'now' },
  panels: [
    table(1, 'Interactive turn health', 'Settled ACP and hand inputs by execution result. Silence is a completed turn with no reply.', 0, 0, 12, 5, queries.interactive,
      [['trigger', 'Trigger'], ['execution', 'Execution'], ['Value #A', 'Turns']]),
    table(2, 'Scheduled prompt health', 'Settled scheduler-driven model prompts. Schedule identities are hashed. Literal reminders have no model execution.', 12, 0, 12, 5, queries.scheduled,
      [['schedule', 'Schedule'], ['execution', 'Execution'], ['Value #A', 'Runs']]),
    table(3, 'Requested Tlon delivery outcomes', 'Each requested send has one outcome, using its newest observed attempt in the window. A hand receipt confirms delivery or failure. Requests with missing acknowledgement remain uncertain. Silence requests no send.', 0, 5, 12, 7, queries.delivery,
      [['outcome', 'Outcome'], ['Value #A', 'Sends']]),
    table(4, 'Time to execution settlement', 'Milliseconds from input admission to settlement, including queue time and excluding delivery. All settled results contribute.', 12, 5, 12, 8, queries.duration,
      [['trigger', 'Trigger', 75], ['schedule', 'Schedule', 166], ['percentile', 'Percentile', 89], ['Value #A', 'Duration', 93]],
      { overrides: [{ matcher: { id: 'byName', options: 'Duration' }, properties: [{ id: 'unit', value: 'ms' }] }] }),
    table(5, 'Recent unhealthy runs', 'One row per run with an execution failure, cancellation, or unconfirmed Tlon delivery. Execution reasons take precedence. The Trace ID opens the admission-to-settlement span.', 0, 13, 24, 8, queries.unhealthy,
      [['Value #A', 'Settled at', 160], ['trigger', 'Trigger', 68], ['schedule', 'Schedule', 160], ['execution', 'Execution', 85], ['reason', 'Reason', 178], ['trace_id', 'Trace ID', 249]], {
        sortBy: [{ displayName: 'Settled at', desc: true }],
        overrides: [
          { matcher: { id: 'byName', options: 'Settled at' }, properties: [{ id: 'unit', value: 'dateTimeAsIso' }] },
          { matcher: { id: 'byName', options: 'Trace ID' }, properties: [{
            id: 'links', value: [{ title: '${__value.raw}', url: tempoLink }],
          }, { id: 'custom.cellOptions', value: { type: 'data-links' } }] },
        ],
      }),
    table(6, 'Model attempts', 'Each dispatched model request counts once, including failed attempts in a recovered turn.', 0, 21, 14, 7, queries.attempts,
      [['provider', 'Provider'], ['model', 'Model'], ['route', 'Route'], ['outcome', 'Outcome'], ['Value #A', 'Attempts']]),
    table(7, 'Tool failures', 'Completed tool executions that returned an error, grouped by tool name.', 14, 21, 10, 7, queries.toolFailures,
      [['tool', 'Tool'], ['Value #A', 'Failures']]),
  ],
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ dashboard, overwrite: true }))
}
