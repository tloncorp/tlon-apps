import { canonicalShip } from './people.mjs'

// A delivery target, by the rules of the OpenClaw Tlon plugin's targets.ts.
export function nestOf(text) {
  const match = text.match(/^([^/]+)\/([^/]+)\/([^/]+)$/)
  const kind = match?.[1].toLowerCase(), host = match && canonicalShip(match[2])
  if (!host || !['chat', 'heap', 'diary', 'notes'].includes(kind)) return null
  return { kind: kind === 'notes' ? 'notebook' : 'channel', nest: `${kind}/${host}/${match[3]}` }
}
