// Import the owner's explicit OpenClaw choice during the same-moon cutover.
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'

export async function run({ base, cookie, record, dryRun = false, print = console.log }) {
  const timezone = record?.timezone
  if (typeof timezone !== 'string' || timezone.length > 64 || !/^(?:UTC|[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+)$/.test(timezone)) {
    throw new Error('Expected an OpenClaw owner timezone record with an IANA zone name.')
  }
  // Keep the owner's spelling. ICU can canonicalize a name to a different alias.
  new Intl.DateTimeFormat('en-US', { timeZone: timezone })

  async function hosted(body) {
    const response = await fetch(`${base}/spider/harness/json/hosted-timezone/json.json`, {
      method: 'POST', headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(30_000), redirect: 'error',
    })
    if (!response.ok) throw new Error(`Reading or writing the owner timezone failed (HTTP ${response.status}).`)
    const result = await response.json()
    if (result.status === 409) throw new Error('The owner timezone changed during import. Check it before retrying.')
    if (result.status !== 200) throw new Error(`Harness refused the timezone request (status ${result.status}).`)
    return result.body
  }

  const current = await hosted({})
  if (typeof current.timezone === 'string') {
    print(`Keeping the Harness owner timezone ${current.timezone}.`)
    return
  }
  if (current.timezone !== null || typeof current.revision !== 'string') throw new Error('Missing timezone or revision in Harness response.')
  if (dryRun) {
    print(`Would set the owner timezone to ${timezone}.`)
    return
  }
  const saved = await hosted({ timezone, revision: current.revision })
  if (saved.timezone !== timezone) throw new Error('Harness did not confirm the imported timezone.')
  print(`Set the owner timezone to ${timezone}.`)
}

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' }, 'dry-run': { type: 'boolean' } } })
  if (!values.from) throw new Error('Usage: node acp/import-openclaw-timezone.mjs --from tlon-owner-timezone.json [--dry-run]')
  const text = await readFile(values.from, 'utf8')
  let record
  try {
    record = JSON.parse(text)
  } catch {
    throw new Error('The owner timezone file is not valid JSON.')
  }
  const { base, cookie } = await import('../tests-js/lib/ship-client.mjs')
  await run({ base, cookie, record, dryRun: values['dry-run'] })
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main().catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1 })
