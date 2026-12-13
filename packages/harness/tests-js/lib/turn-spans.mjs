import assert from 'node:assert/strict'

export function attributes(span) {
  return Object.fromEntries(span.attributes.map(({ key, value }) => [key, Object.values(value)[0]]))
}

// Tempo can return a partial trace while its individual OTLP posts arrive.
export async function turnSpans(traceId, expectedChildren) {
  const response = await fetch('http://127.0.0.1:3200/api/traces/' + traceId, {
    headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000),
  })
  if (response.status === 404) return
  assert.equal(response.status, 200)
  const { batches } = await response.json()
  const spans = batches.flatMap(batch => batch.scopeSpans.flatMap(scope => scope.spans))
  if (spans.length < expectedChildren + 1) return
  assert.equal(spans.length, expectedChildren + 1)
  const roots = spans.filter(span => !span.parentSpanId)
  assert.equal(roots.length, 1)
  const [root] = roots
  assert.equal(root.name, 'harness.turn')
  assert.ok(BigInt(root.endTimeUnixNano) > BigInt(root.startTimeUnixNano))
  const children = spans.filter(span => span !== root)
  assert.equal(new Set(spans.map(span => span.spanId)).size, spans.length)
  for (const span of spans) {
    const id = /^[a-f0-9]{32}$/.test(span.traceId) ? span.traceId : Buffer.from(span.traceId, 'base64').toString('hex')
    assert.equal(id, traceId)
  }
  for (const span of children) {
    assert.equal(span.parentSpanId, root.spanId)
    const start = BigInt(span.startTimeUnixNano), end = BigInt(span.endTimeUnixNano)
    assert.ok(start >= BigInt(root.startTimeUnixNano) && end <= BigInt(root.endTimeUnixNano))
    assert.ok(end >= start)
    assert.ok(Math.abs(Number(end - start) / 1e6 - Number(attributes(span).duration_ms)) < 1.01)
  }
  return { root, children }
}
