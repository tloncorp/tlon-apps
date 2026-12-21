import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { text } from 'node:stream/consumers'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const script = fileURLToPath(new URL('./import-openclaw-timezone.mjs', import.meta.url))
const record = { timezone: 'Asia/Kolkata', setAt: '2026-11-01T00:00:00.000Z' }
const empty = { status: 200, body: { timezone: null, revision: 'r1' } }

async function fixture(t, replies) {
  const dir = await mkdtemp(join(tmpdir(), 'openclaw-timezone-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const cookie = join(dir, 'cookie.txt')
  const file = join(dir, 'tlon-owner-timezone.json')
  await writeFile(cookie, 'localhost\tFALSE\t/\tFALSE\t0\turbauth-~zod\tfixture\n')
  const requests = []
  const server = createServer(async (req, res) => {
    assert.equal(req.method, 'POST')
    assert.equal(req.url, '/spider/harness/json/hosted-timezone/json.json')
    assert.equal(req.headers.cookie, 'urbauth-~zod=fixture')
    requests.push(JSON.parse(await text(req)))
    res.end(JSON.stringify(replies.shift()))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const env = { SHIP_URL: `http://127.0.0.1:${server.address().port}`, SHIP_COOKIE: cookie }
  async function invoke(source, ...args) {
    await writeFile(file, JSON.stringify(source))
    return promisify(execFile)(process.execPath, [script, '--from', file, ...args], { env })
  }
  return { requests, invoke }
}

test('dry run reads only, apply sends the exact owner zone and revision, a rerun respects an edit', async t => {
  const { invoke, requests } = await fixture(t, [empty, empty,
    { status: 200, body: { timezone: record.timezone } },
    { status: 200, body: { timezone: 'UTC' } },
  ])
  assert.match((await invoke(record, '--dry-run')).stdout, /Would set.*Asia\/Kolkata/)
  assert.deepEqual(requests, [{}])
  await invoke(record)
  assert.match((await invoke(record)).stdout, /Keeping.*UTC/)
  assert.deepEqual(requests, [{}, {}, { timezone: 'Asia/Kolkata', revision: 'r1' }, {}])
})

test('a concurrent owner change stops the import without retrying the write', async t => {
  const { invoke, requests } = await fixture(t, [empty, { status: 409 }])
  await assert.rejects(invoke(record), /changed during import/)
  assert.equal(requests.length, 2)
})

test('invalid records never clear the zone or supply a default', async t => {
  const { invoke, requests } = await fixture(t, [])
  for (const timezone of [null, 'PST', 'Unknown/Place']) {
    await assert.rejects(invoke({ timezone }), /IANA zone name|Invalid time zone/)
  }
  assert.deepEqual(requests, [])
})

test('a desk rejection or a mismatched confirmation exits nonzero', async t => {
  const { invoke } = await fixture(t, [empty, { status: 400 }, empty, { status: 200, body: { timezone: null } }])
  await assert.rejects(invoke(record), /status 400/)
  await assert.rejects(invoke(record), /did not confirm/)
})
