// Measure the change in the cacheable prefix on real Harness requests. The
// control keeps each tool's original preview, including the recall marker.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { text } from 'node:stream/consumers'
import { Client } from './lib/ship-client.mjs'

const requests = []
// Reads beyond the first 8,000-byte page can return up to 24,000 bytes.
const page = 'x'.repeat(8000) + 'Synthetic browser observation. '.repeat(650)
const server = createServer(async (req, res) => {
  if (req.url.startsWith('/page/')) return res.writeHead(200, { 'content-type': 'text/plain' }).end(page)
  const { messages } = JSON.parse(await text(req))
  const message = { role: 'assistant', content: 'OK' }
  if (messages[0].content.startsWith('Extract reusable shared knowledge')) {
    message.content = '[]'
  } else {
    requests.push(messages)
    const count = messages.filter(m => m.role === 'tool').length
    if (count < 3) {
      message.content = ''
      message.tool_calls = [{
        id: 'fetch-' + count, type: 'function',
        function: { name: 'http_fetch', arguments: JSON.stringify({ url: origin + '/page/' + count, offset: '8000' }) },
      }]
    }
  }
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ choices: [{ finish_reason: message.tool_calls ? 'tool_calls' : 'stop', message }] }))
})

const client = new Client()
let sessionId, origin
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = 'http://127.0.0.1:' + server.address().port
  await client.start()
  ;({ sessionId } = await client.call('session/new', { name: 'cache-' + randomUUID().slice(0, 8) }))
  await client.call('harness/session/configure', { sessionId, config: {
    url: origin + '/completions', model: 'fixture', key: '', headers: [],
    'max-context': 400000, system: 'Read three pages and acknowledge.', tools: ['web'],
  } })
  for (const value of ['Fetch pages', 'Follow up', 'Next question', 'One more']) {
    const result = await client.call('session/prompt', { sessionId, prompt: [{ type: 'text', text: value }] })
    assert.equal(result.stopReason, 'end_turn')
  }
  assert.equal(requests.length, 7)
  const previews = new Map()
  function measure(keepPreviews) {
    let prior = Buffer.alloc(0)
    return requests.map(messages => {
      const encoded = Buffer.from(JSON.stringify(messages.map(m => {
        if (m.role !== 'tool') return m
        if (!previews.has(m.tool_call_id)) {
          assert.match(m.content, /Synthetic browser observation.*lcm_read/s)
          previews.set(m.tool_call_id, m.content)
        }
        return keepPreviews ? { ...m, content: previews.get(m.tool_call_id) } : m
      })))
      let prefix = 0
      while (prefix < prior.length && prior[prefix] === encoded[prefix]) prefix++
      prior = encoded
      return { bytes: encoded.length, prefix }
    })
  }
  const control = measure(true), pruned = measure(false)
  assert.equal(previews.size, 3)
  assert.deepEqual(pruned.slice(0, 5), control.slice(0, 5))
  assert.ok(pruned[5].prefix < control[5].prefix)
  // Each 12,000-byte preview starts with the HTTP status and two newlines.
  // Escaping those newlines adds two bytes on the wire per preview.
  for (const i of [5, 6]) assert.equal(control[i].bytes - pruned[i].bytes, 3 * (12000 + 2))
  assert.ok(pruned[6].prefix > pruned[5].prefix)
  console.log('Message bytes and common prefix bytes by attempt', JSON.stringify({ control, pruned }))
} finally {
  try {
    if (sessionId) await client.call('session/delete', { sessionId })
  } finally {
    await client.close()
    server.closeAllConnections()
    server.close()
  }
}
