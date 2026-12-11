// Test the assembled artifact, not the development mount: leftover files can
// hide missing dependencies. Run `just build` before this suite.
import assert from 'node:assert/strict'
import test from 'node:test'
import { access, readFile, readdir } from 'node:fs/promises'

const desk = new URL('../desk-out/', import.meta.url)
test('the assembled desk ships the current Kernel browser instructions', async () => {
  for (const name of ['kernel-browser', 'kernel-browser-secure-entry', 'kernel-browser-payments']) {
    const source = await readFile(new URL(`../skills/${name}.md`, import.meta.url), 'utf8')
    assert.equal(await readFile(new URL(`skills/${name}.txt`, desk), 'utf8'), source)
  }
})
test('the desk ships no WASM runtime', async () => {
  const files = await readdir(desk, { recursive: true })
  assert.deepEqual(files.filter((name) => /(^|\/)wasm(\/|\.)|\.wasm$|thread-builder-js/.test(name)), [])
})
test('Context Lens includes the versioned Steward protocol, not another agent', async () => {
  await access(new URL('sur/steward/lens.hoon', desk))
  await access(new URL('lib/harness-tlon-lens.hoon', desk))
  await access(new URL('lib/harness-run-report.hoon', desk))
  await access(new URL('mar/steward/lens/action-1.hoon', desk))
  await access(new URL('mar/steward/lens/update-1.hoon', desk))
})
test('Scheduled Tasks include the versioned Steward automation protocol', async () => {
  await access(new URL('sur/steward/automation.hoon', desk))
  await access(new URL('lib/harness-tlon-automation.hoon', desk))
  await access(new URL('lib/harness-zones.hoon', desk))
  await access(new URL('mar/steward/automation/action-1.hoon', desk))
  await access(new URL('mar/steward/automation/dispatch-1.hoon', desk))
})
test('the desk reports the package.json version', async () => {
  const defaults = await readFile(new URL('lib/harness-defaults.hoon', desk), 'utf8')
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(defaults.match(/^\+\+  version  '([^']+)'$/m)?.[1], version)
})
test('the distribution declares only the three Harness agents', async () => {
  const bill = await readFile(new URL('desk.bill', desk), 'utf8')
  const agents = [...bill.matchAll(/%([a-z-]+)/g)].map((m) => m[1]).sort()
  assert.deepEqual(agents, ['acp', 'harness', 'harness-tlon'])
  assert.deepEqual((await readdir(new URL('app/', desk))).filter((p) => p.endsWith('.hoon')).sort(), agents.map((a) => `${a}.hoon`).sort())
})
test('agent Ford file imports exist without development-mount leftovers', async () => {
  for (const file of await readdir(new URL('app/', desk), { recursive: true })) {
    if (!file.endsWith('.hoon')) continue
    const source = await readFile(new URL(`app/${file}`, desk), 'utf8')
    for (const [, path] of source.matchAll(/^\/=\s+\S+\s+\/([^\s]+)\s*$/gm)) {
      assert.ok(!path.startsWith('tests/'), `${file} imports a development test: ${path}`)
      await assert.doesNotReject(access(new URL(`${path}.hoon`, desk)), `${file} imports a missing file: ${path}`)
    }
  }
})
test('the distribution includes exactly its own tests', async () => {
  const shipped = (await readdir(new URL('tests/', desk))).sort()
  const own = (await readdir(new URL('../desk/tests/', import.meta.url))).sort()
  assert.deepEqual(shipped, own)
})
test('the default distribution excludes disk-intensive integration tests', async () => {
  await assert.rejects(access(new URL('tests-integration/', desk)), { code: 'ENOENT' })
})
// Ford resolves a hyphenated name to a file or to a nested path.
const candidates = (kind, name) => {
  let paths = ['']
  for (const [index, part] of name.split('-').entries()) {
    paths = index ? paths.flatMap((path) => [`${path}-${part}`, `${path}/${part}`]) : [part]
  }
  return paths.map((path) => `${kind}/${path}.hoon`)
}
test('every structure and library import in the desk resolves to a file', async () => {
  const files = new Set(await readdir(desk, { recursive: true }))
  for (const file of files) {
    if (!file.endsWith('.hoon')) continue
    const lines = (await readFile(new URL(file, desk), 'utf8')).split('\n')
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(/^\/([+-])  (.+)$/)
      if (!match) continue
      let list = match[2].split('::')[0]
      while (/^    [^\s:]/.test(lines[i + 1] || '')) list += ` ${lines[++i].split('::')[0].trim()}`
      for (const token of list.split(/[, ]+/).filter(Boolean)) {
        const name = token.split('=').at(-1).replace(/^\*/, '')
        const found = candidates(match[1] === '-' ? 'sur' : 'lib', name).some((path) => files.has(path))
        assert.ok(found, `${file} imports a missing file: ${name}`)
      }
    }
  }
})
test('fetched dependencies do not shadow the desk\'s own files', async () => {
  const fetched = new URL('../desk-deps/', import.meta.url)
  for (const file of await readdir(fetched, { recursive: true })) {
    if (!file.endsWith('.hoon')) continue
    await assert.rejects(access(new URL(`../desk/${file}`, import.meta.url)), `${file} is both fetched and tracked`)
  }
})
