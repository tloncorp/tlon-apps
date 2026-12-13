export async function instant(query, start, end = Date.now()) {
  const url = new URL('http://127.0.0.1:3100/loki/api/v1/query')
  url.search = new URLSearchParams({
    query: query.replaceAll('$__range', (end - start) + 'ms').replaceAll('$__to', String(end)),
    time: String(BigInt(end) * 1_000_000n),
  })
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw Error(`Loki HTTP ${response.status}: ${await response.text()}`)
  const { data } = await response.json()
  return data.result.map(({ metric, value }) => ({ ...metric, value: Number(value[1]) }))
}

export async function rows(query, start) {
  const url = new URL('http://127.0.0.1:3100/loki/api/v1/query_range')
  url.search = new URLSearchParams({ query, start: String(BigInt(start) * 1_000_000n), direction: 'forward' })
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw Error(`Loki HTTP ${response.status}: ${await response.text()}`)
  const { data } = await response.json()
  return data.result.flatMap(({ stream, values }) => values.map(([ts, line, metadata]) => ({
    ts, line, ...stream, ...metadata,
  }))).sort((a, b) => a.ts.localeCompare(b.ts))
}
