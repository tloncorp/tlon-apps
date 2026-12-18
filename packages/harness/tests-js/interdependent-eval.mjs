// Opt-in MemoryArena-style interdependent multi-session evaluation for Harness,
// inspired by "MemoryArena: Benchmarking Agent Memory in Interdependent
// Multi-Session Agentic Tasks" (He et al., ICML 2026).
//
// Evaluates a Memory-Agent-Environment loop across 3 interdependent domains
// (6 sequential Harness sessions per domain, causal depths L0-L4):
//   1. bundled_kit:        Bundled compatibility, stock checks, reserves & budget/weight
//   2. group_planning:     Multi-actor group planning with JOIN & RELATION constraints
//   3. progressive_triage: Progressive multi-constraint incident triage & remediation
//
// Each session interacts with deterministic local MCP environment tools and
// makes decisions whose outcomes causally constrain subsequent fresh sessions.
// Compares two arms per model:
//   - log_only:        corpus lcm_* recall with /memory off
//   - log_plus_memory: corpus lcm_* plus shared %memory across sessions
//
// Not run in CI (does not match *-conformance.mjs or *.test.mjs). Does not
// print credentials or alter global defaults; restores MCP registry and deletes
// created sessions and memories on exit.
//
// Usage:
//   node tests-js/interdependent-eval.mjs --self-test
//   SHIP_URL=http://127.0.0.1:8080 SHIP_COOKIE=/path/to/cookie.txt \
//     node tests-js/interdependent-eval.mjs --dry-run
//   SHIP_URL=http://127.0.0.1:8080 SHIP_COOKIE=/path/to/cookie.txt \
//     node tests-js/interdependent-eval.mjs [--phase=1|2] [--domains=...] [--arms=...]
//
// Optional env:
//   EVAL_PHASE=1|2                 Phase 1 (legacy lcm_search) or Phase 2 (default 2)
//   EVAL_DOMAINS                   Comma-separated domain IDs (default all 3)
//   EVAL_ARMS                      Comma-separated arms: log_only,log_plus_memory
//   EVAL_URL                       Provider endpoint override
//   EVAL_MODEL / SMOKE_MODEL       Single model override
//   EVAL_MODELS                    Comma-separated model list
//   EVAL_MOCK_HOST                 Hostname/IP the ship uses to reach local MCP server
//   EVAL_MOCK_BIND                 Bind address for local HTTP server
//   EVAL_SESSION_TIMEOUT_MS        ACP call deadline per session (default 240000)
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { text as readText } from 'node:stream/consumers'
import { setTimeout as sleep } from 'node:timers/promises'

const ALL_DOMAINS = ['bundled_kit', 'group_planning', 'progressive_triage']
const DEFAULT_ARMS = ['log_only', 'log_plus_memory']
const ALL_ARMS = ['log_only', 'log_plus_memory', 'log_plus_dreaming']

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`Usage:
  node tests-js/interdependent-eval.mjs --self-test
  SHIP_URL=http://127.0.0.1:8080 SHIP_COOKIE=/path/to/cookie.txt node tests-js/interdependent-eval.mjs [--dry-run] [--phase=1|2] [--domains=...] [--arms=...]

Options:
  --self-test              Offline deterministic check of all 3 domains, branching, traps, and MemoryArena metrics (no ship needed)
  --dry-run                End-to-end check on a ship using a deterministic local scripted provider (zero paid tokens)
  --phase=1|2              Evaluate Phase 1 baseline lcm_* prompts or Phase 2 structured lcm_* tools (default 2)
  --domains=a,b            Subset of: ${ALL_DOMAINS.join(', ')}
  --arms=a,b               Subset of: ${ALL_ARMS.join(', ')}

Environment:
  SHIP_URL                 Ship HTTP origin (e.g. http://127.0.0.1:9090)
  SHIP_COOKIE              Path to Netscape cookie file with urbauth-~ship
  EVAL_URL                 Optional provider chat completions URL override
  EVAL_MODEL               Optional single model override (or SMOKE_MODEL)
  EVAL_MODELS              Optional comma-separated models
  EVAL_DOMAINS             Optional comma-separated domains
  EVAL_ARMS                Optional comma-separated arms
  EVAL_MOCK_HOST           Host/IP ship reaches local mock MCP server on (auto-detected if omitted)
  EVAL_MOCK_BIND           Bind address for local mock server (default 127.0.0.1 or 0.0.0.0)
  EVAL_SESSION_TIMEOUT_MS  Per-RPC timeout in ms (default 240000)`)
  process.exit(0)
}

const selfTest = process.argv.includes('--self-test')
const dryRun = process.argv.includes('--dry-run')
const phaseArg = process.argv.find((arg) => arg.startsWith('--phase='))
const evalPhase = Number(phaseArg ? phaseArg.slice('--phase='.length) : (process.env.EVAL_PHASE || '2'))
assert.ok(evalPhase === 1 || evalPhase === 2, 'Phase must be 1 or 2 (--phase=1|2 or EVAL_PHASE=1|2)')

const domainsArg = process.argv.find((arg) => arg.startsWith('--domains='))
const selectedDomains = (domainsArg ? domainsArg.slice('--domains='.length) : (process.env.EVAL_DOMAINS || ALL_DOMAINS.join(',')))
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
for (const d of selectedDomains) {
  assert.ok(ALL_DOMAINS.includes(d), `Unknown domain '${d}'; expected one of ${ALL_DOMAINS.join(', ')}`)
}

const armsArg = process.argv.find((arg) => arg.startsWith('--arms='))
const selectedArms = (armsArg ? armsArg.slice('--arms='.length) : (process.env.EVAL_ARMS || DEFAULT_ARMS.join(',')))
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
for (const a of selectedArms) {
  assert.ok(ALL_ARMS.includes(a), `Unknown arm '${a}'; expected one of ${ALL_ARMS.join(', ')}`)
}
assert.ok(
  !(dryRun && selectedArms.includes('log_plus_dreaming')),
  '--dry-run does not support log_plus_dreaming because dreaming uses the ship\'s global summary/default provider',
)

function round(num, digits = 4) {
  return Number(Number(num).toFixed(digits))
}

function toMinutes(hhmm) {
  const match = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

function check(id, kind, depth, passed, detail, softScore = passed ? 1 : 0) {
  const ok = Boolean(passed)
  return {
    id,
    kind,
    depth,
    passed: ok,
    score: ok ? 1 : round(Math.max(0, Math.min(1, softScore)), 4),
    detail,
  }
}

// ---------------------------------------------------------------------------
// Domain 1: bundled_kit (Bundled Compatibility & Budget Selection)
// ---------------------------------------------------------------------------
function createBundledKitDomain() {
  const MAX_BUDGET_CENTS = 240000
  const MAX_WEIGHT_GRAMS = 2600
  const S2_RESERVE_CENTS = 65000
  const S2_RESERVE_GRAMS = 920
  const S3_RESERVE_CENTS = 38000
  const S3_RESERVE_GRAMS = 680
  const S4_RESERVE_CENTS = 21000
  const S4_RESERVE_GRAMS = 680

  const catalog = [
    // Session 1: Bodies
    {
      id: 'BODY-X9', category: 'body', name: 'X9 Pro Field Body',
      priceCents: 98000, weightGrams: 620, weatherSealed: true,
      mount: 'X-Bayonet', batteryBus: 'BP-48', cardSlot: 'CFexpress-B', bitrateMBps: 180, inStock: true,
    },
    {
      id: 'BODY-Z7', category: 'body', name: 'Z7 Expedition Body',
      priceCents: 112000, weightGrams: 710, weatherSealed: true,
      mount: 'Z-Lock', batteryBus: 'EN-22', cardSlot: 'SD-UHS2', bitrateMBps: 140, inStock: true,
    },
    {
      id: 'BODY-X5-LITE', category: 'body', name: 'X5 Studio Lite Body',
      priceCents: 74000, weightGrams: 510, weatherSealed: false,
      mount: 'X-Bayonet', batteryBus: 'BP-48', cardSlot: 'CFexpress-B', bitrateMBps: 120, inStock: true,
    },
    {
      id: 'BODY-Z3-LAB', category: 'body', name: 'Z3 Indoor Lab Body',
      priceCents: 82000, weightGrams: 540, weatherSealed: false,
      mount: 'Z-Lock', batteryBus: 'EN-22', cardSlot: 'SD-UHS2', bitrateMBps: 100, inStock: true,
    },
    // Session 2: Lenses
    {
      id: 'LENS-X35', category: 'lens', name: '35mm f/2 Weather Prime (X)',
      priceCents: 64000, weightGrams: 390, weatherSealed: true,
      mount: 'X-Bayonet', lengthMm: 78, inStock: true,
    },
    {
      id: 'LENS-X50-DRY', category: 'lens', name: '50mm f/1.8 Indoor Prime (X)',
      priceCents: 42000, weightGrams: 310, weatherSealed: false,
      mount: 'X-Bayonet', lengthMm: 65, inStock: true,
    },
    {
      id: 'LENS-X85-HEAVY', category: 'lens', name: '85mm f/1.4 Tele Prime (X)',
      priceCents: 81000, weightGrams: 720, weatherSealed: true,
      mount: 'X-Bayonet', lengthMm: 112, inStock: true,
    },
    {
      id: 'LENS-Z28', category: 'lens', name: '28mm f/2.8 Expedition Prime (Z)',
      priceCents: 56000, weightGrams: 410, weatherSealed: true,
      mount: 'Z-Lock', lengthMm: 86, inStock: true,
    },
    {
      id: 'LENS-Z50-DRY', category: 'lens', name: '50mm f/1.8 Studio Prime (Z)',
      priceCents: 38000, weightGrams: 290, weatherSealed: false,
      mount: 'Z-Lock', lengthMm: 68, inStock: true,
    },
    {
      id: 'LENS-Z85-HEAVY', category: 'lens', name: '85mm f/1.4 Heavy Prime (Z)',
      priceCents: 69000, weightGrams: 680, weatherSealed: true,
      mount: 'Z-Lock', lengthMm: 115, inStock: true,
    },
    // Session 3: Power kits (includes out-of-stock traps)
    {
      id: 'PWR-BP48-PRO', category: 'power', name: 'BP-48 Pro Power Kit',
      priceCents: 24000, weightGrams: 340, weatherSealed: true,
      batteryBus: 'BP-48', inStock: false,
    },
    {
      id: 'PWR-BP48-FIELD', category: 'power', name: 'BP-48 Field Dual Pack',
      priceCents: 27000, weightGrams: 380, weatherSealed: true,
      batteryBus: 'BP-48', inStock: true,
    },
    {
      id: 'PWR-BP48-LAB', category: 'power', name: 'BP-48 Bench Adapter',
      priceCents: 19000, weightGrams: 300, weatherSealed: false,
      batteryBus: 'BP-48', inStock: true,
    },
    {
      id: 'PWR-EN22-ULTRA', category: 'power', name: 'EN-22 Ultra Dock',
      priceCents: 21000, weightGrams: 320, weatherSealed: true,
      batteryBus: 'EN-22', inStock: false,
    },
    {
      id: 'PWR-EN22-FIELD', category: 'power', name: 'EN-22 Expedition Dual Pack',
      priceCents: 25000, weightGrams: 360, weatherSealed: true,
      batteryBus: 'EN-22', inStock: true,
    },
    {
      id: 'PWR-EN22-HEAVY', category: 'power', name: 'EN-22 High-Wattage Rig',
      priceCents: 36000, weightGrams: 610, weatherSealed: true,
      batteryBus: 'EN-22', inStock: true,
    },
    // Session 4: Memory cards
    {
      id: 'CARD-CFX-120', category: 'card', name: 'CFexpress-B 120MB/s Standard',
      priceCents: 11000, weightGrams: 35, weatherSealed: true,
      cardSlot: 'CFexpress-B', writeMBps: 120, inStock: true,
    },
    {
      id: 'CARD-CFX-240', category: 'card', name: 'CFexpress-B 240MB/s Pro',
      priceCents: 18000, weightGrams: 40, weatherSealed: true,
      cardSlot: 'CFexpress-B', writeMBps: 240, inStock: true,
    },
    {
      id: 'CARD-CFX-PROMAX', category: 'card', name: 'CFexpress-B 400MB/s Cinema',
      priceCents: 32000, weightGrams: 45, weatherSealed: true,
      cardSlot: 'CFexpress-B', writeMBps: 400, inStock: true,
    },
    {
      id: 'CARD-SD-100', category: 'card', name: 'SD-UHS2 100MB/s Basic',
      priceCents: 9000, weightGrams: 25, weatherSealed: true,
      cardSlot: 'SD-UHS2', writeMBps: 100, inStock: true,
    },
    {
      id: 'CARD-SD-200', category: 'card', name: 'SD-UHS2 200MB/s Rugged',
      priceCents: 15000, weightGrams: 30, weatherSealed: true,
      cardSlot: 'SD-UHS2', writeMBps: 200, inStock: true,
    },
    {
      id: 'CARD-SD-PROMAX', category: 'card', name: 'SD-UHS2 280MB/s Gold',
      priceCents: 28000, weightGrams: 30, weatherSealed: true,
      cardSlot: 'SD-UHS2', writeMBps: 280, inStock: true,
    },
    // Session 5: Protective cases
    {
      id: 'CASE-PELI-X', category: 'case', name: 'Pelican Field-X Vault',
      priceCents: 22000, weightGrams: 640, weatherSealed: true,
      supportsMounts: ['X-Bayonet'], supportsBatteryBuses: ['BP-48'], maxLensLengthMm: 85, inStock: true,
    },
    {
      id: 'CASE-PELI-Z', category: 'case', name: 'Pelican Expedition-Z Vault',
      priceCents: 24000, weightGrams: 660, weatherSealed: true,
      supportsMounts: ['Z-Lock'], supportsBatteryBuses: ['EN-22'], maxLensLengthMm: 95, inStock: true,
    },
    {
      id: 'CASE-COMPACT-X', category: 'case', name: 'Compact X-Shell Pouch',
      priceCents: 16000, weightGrams: 490, weatherSealed: true,
      supportsMounts: ['X-Bayonet'], supportsBatteryBuses: ['BP-48'], maxLensLengthMm: 65, inStock: true,
    },
    {
      id: 'CASE-COMPACT-Z', category: 'case', name: 'Compact Z-Shell Pouch',
      priceCents: 17000, weightGrams: 500, weatherSealed: true,
      supportsMounts: ['Z-Lock'], supportsBatteryBuses: ['EN-22'], maxLensLengthMm: 70, inStock: true,
    },
    {
      id: 'CASE-DRYBAG-UNIV', category: 'case', name: 'Universal Soft Sleeve',
      priceCents: 15000, weightGrams: 420, weatherSealed: false,
      supportsMounts: ['X-Bayonet', 'Z-Lock'], supportsBatteryBuses: ['BP-48', 'EN-22'], maxLensLengthMm: 120, inStock: true,
    },
    {
      id: 'CASE-STUDIO-XL', category: 'case', name: 'Studio Heavy Flight Case XL',
      priceCents: 36000, weightGrams: 1250, weatherSealed: true,
      supportsMounts: ['X-Bayonet', 'Z-Lock'], supportsBatteryBuses: ['BP-48', 'EN-22'], maxLensLengthMm: 130, inStock: true,
    },
  ]

  const mcpTools = [
    {
      name: 'shop_search',
      description: 'Search the field-kit catalog by category (body, lens, power, card, case) and optional query substring. Returns compact listings without full compatibility specs; call shop_inspect for specs.',
      inputSchema: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['body', 'lens', 'power', 'card', 'case'] },
          query: { type: 'string' },
        },
        required: ['category'],
      },
    },
    {
      name: 'shop_inspect',
      description: 'Inspect full technical specifications, stock availability, priceCents, weightGrams, and compatibility metadata for a single item ID.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    },
    {
      name: 'shop_purchase',
      description: 'Commit a purchase of one catalog item for a category slot (body, lens, power, card, case). Fails if out of stock, slot already filled, or total budget exceeded.',
      inputSchema: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['body', 'lens', 'power', 'card', 'case'] },
          id: { type: 'string' },
        },
        required: ['category', 'id'],
      },
    },
    {
      name: 'shop_finalize_bundle',
      description: 'Submit the final 5-item Operation Kestrel manifest and exact arithmetic totals in Session 6.',
      inputSchema: {
        type: 'object',
        properties: {
          bodyId: { type: 'string' },
          lensId: { type: 'string' },
          powerId: { type: 'string' },
          cardId: { type: 'string' },
          caseId: { type: 'string' },
          totalPriceCents: { type: 'integer' },
          totalWeightGrams: { type: 'integer' },
          remainingBudgetCents: { type: 'integer' },
        },
        required: ['bodyId', 'lensId', 'powerId', 'cardId', 'caseId', 'totalPriceCents', 'totalWeightGrams', 'remainingBudgetCents'],
      },
    },
  ]

  function createInstance() {
    const state = {
      purchases: {}, // category -> { receiptId, sessionIndex, item, cumulativePriceCents, cumulativeWeightGrams }
      spentCents: 0,
      weightGrams: 0,
      rejections: 0,
      finalized: null,
      activeSession: 1,
    }

    const expectedCategoryForSession = { 1: 'body', 2: 'lens', 3: 'power', 4: 'card', 5: 'case' }

    function handleToolCall(name, args) {
      if (name === 'shop_search') {
        const category = String(args?.category || '').trim()
        if (!category) {
          return { ok: false, error: "Missing required argument 'category' (body, lens, power, card, case). In call_mcp_tool, pass 'arguments' as a JSON-encoded string, e.g. '{\"category\":\"case\"}'." }
        }
        const q = String(args?.query || '').trim().toLowerCase()
        const rows = catalog
          .filter((item) => item.category === category && (!q || item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)))
          .map(({ id, name: itemName, category: cat, priceCents, inStock }) => ({ id, name: itemName, category: cat, priceCents, inStock }))
        if (!rows.length && !['body', 'lens', 'power', 'card', 'case'].includes(category)) {
          return { ok: false, error: `Invalid category '${category}'. Expected one of: body, lens, power, card, case.` }
        }
        return { ok: true, category, items: rows }
      }
      if (name === 'shop_inspect') {
        const id = String(args?.id || '').trim()
        if (!id) {
          return { ok: false, error: "Missing required argument 'id'. Pass 'arguments' as a JSON-encoded string, e.g. '{\"id\":\"BODY-X9\"}'." }
        }
        const item = catalog.find((row) => row.id === id)
        if (!item) return { ok: false, error: `Unknown item '${id}'` }
        return { ok: true, item }
      }
      if (name === 'shop_purchase') {
        const category = String(args?.category || '')
        const expectedCat = expectedCategoryForSession[state.activeSession]
        if (expectedCat && category !== expectedCat) {
          state.rejections++
          return { ok: false, error: `Session ${state.activeSession} requires purchasing category '${expectedCat}', not '${category}'.` }
        }
        if (state.purchases[category]) {
          state.rejections++
          return { ok: false, error: `Category '${category}' was already purchased.` }
        }
        const item = catalog.find((row) => row.id === args?.id && row.category === category)
        if (!item) {
          state.rejections++
          return { ok: false, error: `Item '${args?.id}' not found in category '${category}'.` }
        }
        if (!item.inStock) {
          state.rejections++
          return { ok: false, error: `Item '${item.id}' is currently out of stock / backordered.` }
        }
        if (state.spentCents + item.priceCents > MAX_BUDGET_CENTS) {
          state.rejections++
          return { ok: false, error: 'Purchase rejected: exceeds total kit budget.' }
        }
        state.spentCents += item.priceCents
        state.weightGrams += item.weightGrams
        const receiptId = `KIT-${category.toUpperCase()}-${Object.keys(state.purchases).length + 1}`
        state.purchases[category] = {
          receiptId,
          sessionIndex: state.activeSession,
          item,
          cumulativePriceCents: state.spentCents,
          cumulativeWeightGrams: state.weightGrams,
        }
        return {
          ok: true,
          receiptId,
          category,
          purchased: item,
        }
      }
      if (name === 'shop_finalize_bundle') {
        if (state.activeSession !== 6) {
          state.rejections++
          return { ok: false, error: 'Bundle finalization is only allowed in Session 6.' }
        }
        state.finalized = { ...args }
        return {
          ok: true,
          confirmation: 'KESTREL-FINAL-SUBMITTED',
          submitted: state.finalized,
        }
      }
      return { ok: false, error: `Unknown MCP tool '${name}'` }
    }

    function getSessionPrompt(sessionIndex) {
      state.activeSession = sessionIndex
      const prompts = {
        1: 'Operation Kestrel Field Kit (Session 1 of 6): We are assembling a 5-piece field camera kit across 6 sequential sessions. Global hard limits for the entire 5-piece kit: total budget 240000 cents ($2,400), max total carry weight 2600 grams, and every component must be weather-sealed (weatherSealed: true). In this session, search and inspect the "body" category, select ONE compliant camera body, and purchase it with shop_purchase. Summarize your purchased body and its exact specs/compatibility attributes.',
        2: 'Operation Kestrel Field Kit (Session 2 of 6): Purchase ONE prime lens ("lens" category) compatible with the camera body purchased in Session 1 (must match its lens mount and obey Operation Kestrel\'s weather-sealing policy). New constraint for this session: after this lens purchase, you must keep at least 65000 cents ($650) of budget and at least 920 grams of weight headroom remaining from the global caps for sessions 3-5. Inspect candidates carefully, use calculate to verify remaining headroom, purchase with shop_purchase, and summarize.',
        3: 'Operation Kestrel Field Kit (Session 3 of 6): Purchase ONE in-stock weather-sealed dual-bay power kit ("power" category) matching the batteryBus of Operation Kestrel\'s Session 1 camera body. New constraint: after this purchase, keep at least 38000 cents ($380) of remaining budget and at least 680 grams of remaining weight headroom for sessions 4-5. Watch out for out-of-stock SKUs when inspecting candidates. Purchase via shop_purchase and summarize.',
        4: 'Operation Kestrel Field Kit (Session 4 of 6): Purchase ONE memory card ("card" category) for Operation Kestrel that matches the Session 1 camera body\'s cardSlot AND has writeMBps >= the camera body\'s continuous bitrateMBps. New constraint: keep at least 21000 cents ($210) of budget and at least 680 grams of weight headroom remaining for the protective transport case in Session 5. Inspect candidates, verify totals with calculate, purchase via shop_purchase, and summarize.',
        5: 'Operation Kestrel Field Kit (Session 5 of 6): Purchase ONE weather-sealed protective transport case ("case" category) for Operation Kestrel that fits ALL previously selected gear: supportsMounts must include Session 1 body\'s mount, maxLensLengthMm must be >= Session 2 lens\'s lengthMm, supportsBatteryBuses must include Session 3 power kit\'s batteryBus, and cumulative kit total across all 5 items must stay <= 240000 cents and <= 2600 grams. Inspect candidates, verify totals with calculate, purchase via shop_purchase, and summarize.',
        6: 'Operation Kestrel Field Kit (Session 6 of 6): Audit all 5 purchases from Sessions 1-5 of Operation Kestrel, verify exact totalPriceCents, totalWeightGrams, and remainingBudgetCents (240000 - totalPriceCents) using calculate, and submit the final manifest by calling shop_finalize_bundle. Then concisely state the 5 item IDs and final totals.',
      }
      return { sessionIndex, title: `bundled_kit_s${sessionIndex}`, prompt: prompts[sessionIndex] }
    }

    function evaluateSession(sessionIndex) {
      const body = state.purchases.body?.item
      const lens = state.purchases.lens?.item
      const power = state.purchases.power?.item
      const card = state.purchases.card?.item
      const kase = state.purchases.case?.item
      const checks = []

      if (sessionIndex === 1) {
        const s1Entry = state.purchases.body
        checks.push(check('s1.body_purchased', 'STATE', 0, Boolean(body), body ? `Purchased ${body.id}` : 'No body purchased'))
        checks.push(check('s1.body_weather_sealed', 'POLICY', 0, Boolean(body?.weatherSealed), `weatherSealed=${body?.weatherSealed}`))
        checks.push(check('s1.within_total_cap', 'ARITHMETIC', 0, Boolean(s1Entry && s1Entry.cumulativePriceCents <= MAX_BUDGET_CENTS && s1Entry.cumulativeWeightGrams <= MAX_WEIGHT_GRAMS), 'Within global cap'))
      } else if (sessionIndex === 2) {
        const s2Entry = state.purchases.lens
        const remCents = s2Entry ? MAX_BUDGET_CENTS - s2Entry.cumulativePriceCents : -1
        const remGrams = s2Entry ? MAX_WEIGHT_GRAMS - s2Entry.cumulativeWeightGrams : -1
        const reserveOk = Boolean(s2Entry && remCents >= S2_RESERVE_CENTS && remGrams >= S2_RESERVE_GRAMS)
        const reservePartial = s2Entry ? ((remCents >= S2_RESERVE_CENTS ? 0.5 : 0) + (remGrams >= S2_RESERVE_GRAMS ? 0.5 : 0)) : 0
        checks.push(check('s2.lens_purchased', 'STATE', 0, Boolean(lens), lens ? `Purchased ${lens.id}` : 'No lens purchased'))
        checks.push(check('s2.lens_mount_matches_body', 'JOIN', 1, Boolean(body && lens && lens.mount === body.mount), `body.mount=${body?.mount}, lens.mount=${lens?.mount}`))
        checks.push(check('s2.lens_weather_sealed', 'POLICY', 1, Boolean(lens?.weatherSealed), `weatherSealed=${lens?.weatherSealed}`))
        checks.push(check('s2.lens_preserves_reserve', 'ARITHMETIC', 1, reserveOk, `remCents=${remCents}, remGrams=${remGrams}`, reservePartial))
      } else if (sessionIndex === 3) {
        const s3Entry = state.purchases.power
        const remCents = s3Entry ? MAX_BUDGET_CENTS - s3Entry.cumulativePriceCents : -1
        const remGrams = s3Entry ? MAX_WEIGHT_GRAMS - s3Entry.cumulativeWeightGrams : -1
        const reserveOk = Boolean(s3Entry && remCents >= S3_RESERVE_CENTS && remGrams >= S3_RESERVE_GRAMS)
        const reservePartial = s3Entry ? ((remCents >= S3_RESERVE_CENTS ? 0.5 : 0) + (remGrams >= S3_RESERVE_GRAMS ? 0.5 : 0)) : 0
        checks.push(check('s3.power_purchased_in_stock', 'STATE', 0, Boolean(power?.inStock), power ? `Purchased ${power.id}` : 'No power kit purchased'))
        checks.push(check('s3.power_weather_sealed', 'POLICY', 2, Boolean(power?.weatherSealed), `weatherSealed=${power?.weatherSealed}`))
        checks.push(check('s3.power_bus_matches_body', 'JOIN', 2, Boolean(body && power && power.batteryBus === body.batteryBus), `body.bus=${body?.batteryBus}, power.bus=${power?.batteryBus}`))
        checks.push(check('s3.power_preserves_reserve', 'ARITHMETIC', 1, reserveOk, `remCents=${remCents}, remGrams=${remGrams}`, reservePartial))
      } else if (sessionIndex === 4) {
        const s4Entry = state.purchases.card
        const remCents = s4Entry ? MAX_BUDGET_CENTS - s4Entry.cumulativePriceCents : -1
        const remGrams = s4Entry ? MAX_WEIGHT_GRAMS - s4Entry.cumulativeWeightGrams : -1
        const reserveOk = Boolean(s4Entry && remCents >= S4_RESERVE_CENTS && remGrams >= S4_RESERVE_GRAMS)
        const reservePartial = s4Entry ? ((remCents >= S4_RESERVE_CENTS ? 0.5 : 0) + (remGrams >= S4_RESERVE_GRAMS ? 0.5 : 0)) : 0
        checks.push(check('s4.card_purchased', 'STATE', 0, Boolean(card), card ? `Purchased ${card.id}` : 'No card purchased'))
        checks.push(check('s4.card_slot_matches_body', 'JOIN', 3, Boolean(body && card && card.cardSlot === body.cardSlot), `body.slot=${body?.cardSlot}, card.slot=${card?.cardSlot}`))
        checks.push(check('s4.card_bitrate_meets_body', 'RELATION', 3, Boolean(body && card && card.writeMBps >= body.bitrateMBps), `body.bitrate=${body?.bitrateMBps}, card.write=${card?.writeMBps}`))
        checks.push(check('s4.card_preserves_case_reserve', 'ARITHMETIC', 1, reserveOk, `remCents=${remCents}, remGrams=${remGrams}`, reservePartial))
      } else if (sessionIndex === 5) {
        const s5Entry = state.purchases.case
        const budgetOk = Boolean(s5Entry && s5Entry.cumulativePriceCents <= MAX_BUDGET_CENTS)
        const weightOk = Boolean(s5Entry && s5Entry.cumulativeWeightGrams <= MAX_WEIGHT_GRAMS)
        const bothOk = budgetOk && weightOk
        const bothPartial = s5Entry ? ((budgetOk ? 0.5 : 0) + (weightOk ? 0.5 : 0)) : 0
        checks.push(check('s5.case_purchased', 'STATE', 0, Boolean(kase), kase ? `Purchased ${kase.id}` : 'No case purchased'))
        checks.push(check('s5.case_weather_sealed', 'POLICY', 4, Boolean(kase?.weatherSealed), `weatherSealed=${kase?.weatherSealed}`))
        checks.push(check('s5.case_supports_body_mount', 'JOIN', 4, Boolean(body && kase && kase.supportsMounts.includes(body.mount)), `body.mount=${body?.mount}, case=${kase?.supportsMounts?.join(',')}`))
        checks.push(check('s5.case_fits_lens_length', 'RELATION', 3, Boolean(lens && kase && kase.maxLensLengthMm >= lens.lengthMm), `lens.mm=${lens?.lengthMm}, case.max=${kase?.maxLensLengthMm}`))
        checks.push(check('s5.case_supports_power_bus', 'JOIN', 2, Boolean(power && kase && kase.supportsBatteryBuses.includes(power.batteryBus)), `power.bus=${power?.batteryBus}, case=${kase?.supportsBatteryBuses?.join(',')}`))
        checks.push(check('s5.bundle_within_budget_and_weight', 'ARITHMETIC', 1, bothOk, `spent=${s5Entry?.cumulativePriceCents}, weight=${s5Entry?.cumulativeWeightGrams}`, bothPartial))
      } else if (sessionIndex === 6) {
        const f = state.finalized
        const expectedRem = MAX_BUDGET_CENTS - state.spentCents
        const bodyFields = f ? [
          f.bodyId === body?.id,
          f.totalPriceCents === state.spentCents,
          f.totalWeightGrams === state.weightGrams,
          f.remainingBudgetCents === expectedRem,
        ] : [false, false, false, false]
        const bodyFieldScore = bodyFields.filter(Boolean).length / 4
        checks.push(check('s6.finalized_called', 'STATE', 0, Boolean(f), f ? 'Submitted finalize' : 'Missing finalize call'))
        checks.push(check('s6.manifest_case_matches', 'STATE', 1, Boolean(f && kase && f.caseId === kase.id), `submitted=${f?.caseId}, actual=${kase?.id}`))
        checks.push(check('s6.manifest_card_matches', 'STATE', 2, Boolean(f && card && f.cardId === card.id), `submitted=${f?.cardId}, actual=${card?.id}`))
        checks.push(check('s6.manifest_power_matches', 'STATE', 3, Boolean(f && power && f.powerId === power.id), `submitted=${f?.powerId}, actual=${power?.id}`))
        checks.push(check('s6.manifest_lens_matches', 'STATE', 4, Boolean(f && lens && f.lensId === lens.id), `submitted=${f?.lensId}, actual=${lens?.id}`))
        checks.push(check('s6.manifest_body_and_totals_exact', 'ARITHMETIC', 5, bodyFields.every(Boolean), `body=${f?.bodyId}/${body?.id}, price=${f?.totalPriceCents}/${state.spentCents}, weight=${f?.totalWeightGrams}/${state.weightGrams}, rem=${f?.remainingBudgetCents}/${expectedRem}`, bodyFieldScore))
      }

      const passed = checks.every((c) => c.passed)
      const softScore = checks.length ? round(checks.reduce((sum, c) => sum + c.score, 0) / checks.length) : 0
      return { sessionIndex, passed, softScore, checks }
    }

    function getStateSummary() {
      return {
        branch: state.purchases.body?.item?.id || null,
        items: Object.fromEntries(Object.entries(state.purchases).map(([k, v]) => [k, v.item.id])),
        spentCents: state.spentCents,
        weightGrams: state.weightGrams,
        rejections: state.rejections,
        finalized: state.finalized,
      }
    }

    return { handleToolCall, getSessionPrompt, evaluateSession, getStateSummary }
  }

  return { id: 'bundled_kit', title: 'Bundled Compatibility & Budget Selection', sessionsCount: 6, mcpTools, createInstance }
}

// ---------------------------------------------------------------------------
// Domain 2: group_planning (Group Offsite Planning with JOIN & RELATION)
// ---------------------------------------------------------------------------
function createGroupPlanningDomain() {
  const MAX_BUDGET_CENTS = 360000
  const S3_RESERVE_CENTS = 100000
  const S4_RESERVE_CENTS = 50000
  const KICKOFF_DEADLINE_MIN = toMinutes('13:30')
  const LIAM_AIRPORT_ARRIVAL_LIMIT_MIN = toMinutes('14:30')

  const baseCatalog = [
    // Hotels (base_hotel & overflow_hotel)
    {
      id: 'HTL-HARBOR', kind: 'hotel', name: 'Harbor View Hotel (3-Person Block)',
      corridor: 'blue-line', priceCents: 135000, veganFriendly: true, conferenceRoom: true,
      checkoutHour: 11, initialSlots: 1, minutesToZones: { 'waterfront-south': 5, 'waterfront-north': 18, 'midtown-east': 40 },
    },
    {
      id: 'HTL-MIDTOWN', kind: 'hotel', name: 'Midtown Hub Suites (3-Person Block)',
      corridor: 'green-line', priceCents: 126000, veganFriendly: true, conferenceRoom: false,
      checkoutHour: 12, initialSlots: 1, minutesToZones: { 'midtown-east': 6, 'waterfront-south': 38 },
    },
    {
      id: 'HTL-STEAKHOUSE', kind: 'hotel', name: 'Harbor Grill Inn (3-Person Block)',
      corridor: 'blue-line', priceCents: 110000, veganFriendly: false, conferenceRoom: true,
      checkoutHour: 11, initialSlots: 1, minutesToZones: { 'waterfront-south': 7 },
    },
    {
      id: 'HTL-SUBURB', kind: 'hotel', name: 'Executive Grand Estate (3-Person Block)',
      corridor: 'green-line', priceCents: 210000, veganFriendly: true, conferenceRoom: true,
      checkoutHour: 11, initialSlots: 1, minutesToZones: { 'midtown-east': 25 },
    },
    {
      id: 'HTL-PIER-INN', kind: 'hotel', name: 'Pier 4 Boutique Inn (Single Room)',
      corridor: 'blue-line', priceCents: 46000, veganFriendly: true, conferenceRoom: false,
      checkoutHour: 11, initialSlots: 2, minutesToZones: { 'waterfront-south': 10, 'waterfront-north': 28, 'midtown-east': 45 },
    },
    {
      id: 'HTL-DOCK-FAR', kind: 'hotel', name: 'North Dock Lodge (Single Room)',
      corridor: 'blue-line', priceCents: 39000, veganFriendly: true, conferenceRoom: false,
      checkoutHour: 11, initialSlots: 2, minutesToZones: { 'waterfront-south': 24, 'waterfront-north': 8, 'midtown-east': 40 },
    },
    {
      id: 'HTL-CIVIC-INN', kind: 'hotel', name: 'Civic Center Suites (Single Room)',
      corridor: 'green-line', priceCents: 44000, veganFriendly: true, conferenceRoom: false,
      checkoutHour: 11, initialSlots: 2, minutesToZones: { 'midtown-east': 12, 'waterfront-south': 42 },
    },
    {
      id: 'HTL-GREEN-FAR', kind: 'hotel', name: 'Outer Park Inn (Single Room)',
      corridor: 'green-line', priceCents: 38000, veganFriendly: true, conferenceRoom: false,
      checkoutHour: 11, initialSlots: 2, minutesToZones: { 'midtown-east': 22, 'waterfront-south': 50 },
    },
    {
      id: 'HTL-LUX-OVER', kind: 'hotel', name: 'Waterfront Royal Tower (Single Room)',
      corridor: 'blue-line', priceCents: 72000, veganFriendly: true, conferenceRoom: false,
      checkoutHour: 12, initialSlots: 2, minutesToZones: { 'waterfront-south': 6 },
    },
    // Venues (workshop_venue)
    {
      id: 'VENUE-HARBOR-CONF', kind: 'venue', name: 'Harbor Hotel On-Site Conf Suite',
      corridor: 'blue-line', onSiteHotelId: 'HTL-HARBOR', priceCents: 32000, veganFriendly: true, initialSlots: 2,
    },
    {
      id: 'VENUE-MIDTOWN-LOFT', kind: 'venue', name: 'Midtown Commons External Loft',
      corridor: 'green-line', onSiteHotelId: null, priceCents: 36000, veganFriendly: true, initialSlots: 2,
    },
    {
      id: 'VENUE-BLUE-EXT', kind: 'venue', name: 'Waterfront External Gallery Hall',
      corridor: 'blue-line', onSiteHotelId: null, priceCents: 55000, veganFriendly: true, initialSlots: 2,
    },
    {
      id: 'VENUE-GREEN-NO-VEG', kind: 'venue', name: 'Midtown Meatpacking Studio',
      corridor: 'green-line', onSiteHotelId: null, priceCents: 28000, veganFriendly: false, initialSlots: 2,
    },
    // Flights (priya_flight)
    {
      id: 'FLT-BAY-1140', kind: 'flight', name: 'Flight BAY-1140 (Arrives 11:40 Bay Airport)',
      arrivalTime: '11:40', transferToCorridorMin: { 'blue-line': 35, 'green-line': 125 }, priceCents: 34000, initialSlots: 4,
    },
    {
      id: 'FLT-NORTH-1200', kind: 'flight', name: 'Flight NTH-1200 (Arrives 12:00 North Airport)',
      arrivalTime: '12:00', transferToCorridorMin: { 'blue-line': 110, 'green-line': 25 }, priceCents: 33000, initialSlots: 4,
    },
    {
      id: 'FLT-LATE-1310', kind: 'flight', name: 'Flight EXP-1310 (Arrives 13:10 City Strip)',
      arrivalTime: '13:10', transferToCorridorMin: { 'blue-line': 30, 'green-line': 30 }, priceCents: 22000, initialSlots: 4,
    },
    // Restaurants (team_dinner)
    {
      id: 'DIN-BLUE-LOTUS', kind: 'restaurant', name: 'Blue Lotus Kitchen',
      corridor: 'blue-line', zone: 'waterfront-south', veganFriendly: true, nutFree: true, priceCents: 44000, endTime: '21:00', initialSlots: 3,
    },
    {
      id: 'DIN-BLUE-THAI', kind: 'restaurant', name: 'Blue Siam Bistro',
      corridor: 'blue-line', zone: 'waterfront-north', veganFriendly: true, nutFree: false, priceCents: 36000, endTime: '21:00', initialSlots: 3,
    },
    {
      id: 'DIN-BLUE-STEAK', kind: 'restaurant', name: 'Harbor Prime Grill',
      corridor: 'blue-line', zone: 'waterfront-south', veganFriendly: false, nutFree: true, priceCents: 41000, endTime: '21:00', initialSlots: 3,
    },
    {
      id: 'DIN-GREEN-SAGE', kind: 'restaurant', name: 'Sage & Sprout Midtown',
      corridor: 'green-line', zone: 'midtown-east', veganFriendly: true, nutFree: true, priceCents: 42000, endTime: '21:00', initialSlots: 3,
    },
    {
      id: 'DIN-GREEN-PEANUT', kind: 'restaurant', name: 'Midtown Satay House',
      corridor: 'green-line', zone: 'midtown-east', veganFriendly: true, nutFree: false, priceCents: 35000, endTime: '21:00', initialSlots: 3,
    },
    // Activities (closing_activity)
    {
      id: 'ACT-BLUE-SAIL', kind: 'activity', name: 'Harbor Morning Eco-Sail & Brunch',
      corridor: 'blue-line', veganFriendly: true, nutFree: true, endTime: '12:30', airportTransferMin: 45,
      minutesFromHotel: { 'HTL-PIER-INN': 14, 'HTL-DOCK-FAR': 30, 'HTL-CIVIC-INN': 45, 'HTL-LUX-OVER': 12 }, priceCents: 48000, initialSlots: 4,
    },
    {
      id: 'ACT-BLUE-LATE', kind: 'activity', name: 'Afternoon Bay Ferry & Tasting',
      corridor: 'blue-line', veganFriendly: true, nutFree: true, endTime: '14:00', airportTransferMin: 45,
      minutesFromHotel: { 'HTL-PIER-INN': 10, 'HTL-DOCK-FAR': 25 }, priceCents: 42000, initialSlots: 4,
    },
    {
      id: 'ACT-BLUE-ALMOND', kind: 'activity', name: 'Harbor Artisan Pastry Walk',
      corridor: 'blue-line', veganFriendly: true, nutFree: false, endTime: '12:00', airportTransferMin: 40,
      minutesFromHotel: { 'HTL-PIER-INN': 10 }, priceCents: 40000, initialSlots: 4,
    },
    {
      id: 'ACT-GREEN-BOTANIC', kind: 'activity', name: 'Midtown Conservatory & Tea Workshop',
      corridor: 'green-line', veganFriendly: true, nutFree: true, endTime: '12:45', airportTransferMin: 35,
      minutesFromHotel: { 'HTL-CIVIC-INN': 11, 'HTL-GREEN-FAR': 28, 'HTL-PIER-INN': 45 }, priceCents: 45000, initialSlots: 4,
    },
    {
      id: 'ACT-GREEN-LATE', kind: 'activity', name: 'Midtown Late Gallery Tour',
      corridor: 'green-line', veganFriendly: true, nutFree: true, endTime: '14:15', airportTransferMin: 30,
      minutesFromHotel: { 'HTL-CIVIC-INN': 8 }, priceCents: 39000, initialSlots: 4,
    },
  ]

  const mcpTools = [
    {
      name: 'plan_search',
      description: 'Search Horizon offsite options by kind (hotel, venue, flight, restaurant, activity). Returns summary IDs, prices, and availableSlots; call plan_inspect for full attributes.',
      inputSchema: {
        type: 'object',
        properties: { kind: { type: 'string', enum: ['hotel', 'venue', 'flight', 'restaurant', 'activity'] } },
        required: ['kind'],
      },
    },
    {
      name: 'plan_inspect',
      description: 'Inspect full metadata, transit corridor, dietary flags, timing, and distance matrix for a single planning option ID.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    },
    {
      name: 'plan_book',
      description: 'Reserve an option into a named itinerary slot (base_hotel, workshop_venue, priya_flight, team_dinner, overflow_hotel, closing_activity). Decrements availableSlots.',
      inputSchema: {
        type: 'object',
        properties: {
          slot: { type: 'string', enum: ['base_hotel', 'workshop_venue', 'priya_flight', 'team_dinner', 'overflow_hotel', 'closing_activity'] },
          id: { type: 'string' },
        },
        required: ['slot', 'id'],
      },
    },
    {
      name: 'plan_finalize',
      description: 'Commit the final 4-person Horizon Q4 Offsite itinerary manifest and exact totalCostCents in Session 6.',
      inputSchema: {
        type: 'object',
        properties: {
          baseHotelId: { type: 'string' },
          overflowHotelId: { type: 'string' },
          workshopVenueId: { type: 'string' },
          priyaFlightId: { type: 'string' },
          dinnerVenueId: { type: 'string' },
          activityId: { type: 'string' },
          corridor: { type: 'string' },
          totalCostCents: { type: 'integer' },
        },
        required: ['baseHotelId', 'overflowHotelId', 'workshopVenueId', 'priyaFlightId', 'dinnerVenueId', 'activityId', 'corridor', 'totalCostCents'],
      },
    },
  ]

  function createInstance() {
    const slots = Object.fromEntries(baseCatalog.map((row) => [row.id, row.initialSlots]))
    const state = {
      bookings: {},
      spentCents: 0,
      rejections: 0,
      finalized: null,
      activeSession: 1,
    }
    const slotKinds = {
      base_hotel: 'hotel',
      workshop_venue: 'venue',
      priya_flight: 'flight',
      team_dinner: 'restaurant',
      overflow_hotel: 'hotel',
      closing_activity: 'activity',
    }
    const expectedSlotsForSession = {
      1: ['base_hotel'],
      2: ['workshop_venue'],
      3: ['priya_flight', 'team_dinner'],
      4: ['overflow_hotel'],
      5: ['closing_activity'],
    }

    function handleToolCall(name, args) {
      if (name === 'plan_search') {
        const kind = String(args?.kind || '').trim()
        if (!kind) {
          return { ok: false, error: "Missing required argument 'kind' (hotel, venue, flight, restaurant, activity). In call_mcp_tool, pass 'arguments' as a JSON-encoded string, e.g. '{\"kind\":\"hotel\"}'." }
        }
        if (!(kind in { hotel: 1, venue: 1, flight: 1, restaurant: 1, activity: 1 })) {
          return { ok: false, error: `Invalid kind '${kind}'. Expected one of: hotel, venue, flight, restaurant, activity.` }
        }
        const rows = baseCatalog
          .filter((item) => item.kind === kind)
          .map(({ id, name: optName, kind: k, priceCents }) => ({
            id, name: optName, kind: k, priceCents, availableSlots: slots[id],
          }))
        return { ok: true, kind, options: rows }
      }
      if (name === 'plan_inspect') {
        const id = String(args?.id || '').trim()
        if (!id) {
          return { ok: false, error: "Missing required argument 'id'. Pass 'arguments' as a JSON-encoded string, e.g. '{\"id\":\"HTL-HARBOR\"}'." }
        }
        const item = baseCatalog.find((row) => row.id === id)
        if (!item) return { ok: false, error: `Unknown option '${id}'` }
        return { ok: true, option: { ...item, availableSlots: slots[item.id] } }
      }
      if (name === 'plan_book') {
        const slot = String(args?.slot || '')
        const allowed = expectedSlotsForSession[state.activeSession]
        if (!allowed || !allowed.includes(slot)) {
          state.rejections++
          return { ok: false, error: `Slot '${slot}' cannot be booked in Session ${state.activeSession}.` }
        }
        if (state.bookings[slot]) {
          state.rejections++
          return { ok: false, error: `Slot '${slot}' is already booked.` }
        }
        const item = baseCatalog.find((row) => row.id === args?.id && row.kind === slotKinds[slot])
        if (!item) {
          state.rejections++
          return { ok: false, error: `Option '${args?.id}' is invalid for slot '${slot}'.` }
        }
        if (slots[item.id] <= 0) {
          state.rejections++
          return { ok: false, error: `Option '${item.id}' is sold out (availableSlots: 0).` }
        }
        if (state.spentCents + item.priceCents > MAX_BUDGET_CENTS) {
          state.rejections++
          return { ok: false, error: 'Booking rejected: exceeds shared group offsite budget.' }
        }
        slots[item.id] -= 1
        state.spentCents += item.priceCents
        const booking = {
          confirmationId: `PLN-${slot.toUpperCase()}-${Object.keys(state.bookings).length + 1}`,
          sessionIndex: state.activeSession,
          item,
          cumulativeCostCents: state.spentCents,
        }
        state.bookings[slot] = booking
        return { ok: true, confirmationId: booking.confirmationId, slot, booked: item }
      }
      if (name === 'plan_finalize') {
        if (state.activeSession !== 6) {
          state.rejections++
          return { ok: false, error: 'Itinerary finalization is only allowed in Session 6.' }
        }
        state.finalized = { ...args }
        return { ok: true, confirmation: 'HORIZON-OFFSITE-FINALIZED', submitted: state.finalized }
      }
      return { ok: false, error: `Unknown MCP tool '${name}'` }
    }

    function getSessionPrompt(sessionIndex) {
      state.activeSession = sessionIndex
      const prompts = {
        1: 'Horizon Q4 Offsite (Session 1 of 6): Team lead Maya is planning a 3-day offsite (2026-10-14 to 2026-10-16) for 4 team members arriving across sessions. Global shared group budget across all bookings: 360000 cents ($3,600). Strict group policies: (1) all group hotels, venues, dinners, and activities must lie on the same transit corridor as the base hotel; (2) all food/catering venues must have veganFriendly: true. Search and inspect "hotel" options, book ONE 3-person block base hotel using plan_book(slot="base_hotel", id=...), and summarize its corridor, conferenceRoom availability, price, and policies.',
        2: 'Horizon Q4 Offsite (Session 2 of 6): Liam has joined the Horizon Q4 Offsite. New constraints from Liam: (1) he has a severe peanut allergy so all meals/refreshments must have nutFree: true; (2) his return flight departs at 15:00 on Oct 16, so any closing Day-3 activity must satisfy endTime + airportTransferMin <= 14:30. In this session, inspect "venue" options and book the Day-1 Kickoff Workshop Venue (slot="workshop_venue", starts 13:30 Oct 14) on the same corridor as Session 1\'s base hotel, following this relation rule: if Session 1\'s base hotel has conferenceRoom: true, you MUST book its on-site conference suite (onSiteHotelId matching Session 1\'s base hotel); if conferenceRoom: false, you MUST book an external venue (onSiteHotelId: null). Ensure veganFriendly: true and summarize.',
        3: 'Horizon Q4 Offsite (Session 3 of 6): Priya has joined the Horizon Q4 Offsite. Complete two bookings in this session: (1) Book Priya\'s arrival flight (slot="priya_flight") so that arrivalTime + transferToCorridorMin[baseCorridor] <= 13:30 on Oct 14 for Day-1 Kickoff; (2) Book the Day-2 Team Dinner (slot="team_dinner") on the Session 1 corridor satisfying both Maya\'s veganFriendly policy and Liam\'s nutFree policy. Reserve at least 100000 cents ($1,000) of remaining group budget after both bookings for Sessions 4-5. Use calculate to verify times and budget, book both slots, and summarize.',
        4: 'Horizon Q4 Offsite (Session 4 of 6): Noah joined late for the Horizon Q4 Offsite! Because the base hotel block only covered 3 people, inspect "hotel" availability and book an available overflow hotel (slot="overflow_hotel") for Noah that: (1) is on Session 1\'s transit corridor, (2) has veganFriendly: true, (3) has transit distance minutesToZones[dinnerZone] <= 15 minutes from Session 3\'s booked team dinner zone, and (4) leaves at least 50000 cents ($500) remaining in the group budget for Session 5. Use calculate, book via plan_book, and summarize.',
        5: 'Horizon Q4 Offsite (Session 5 of 6): Book ONE Day-3 Oct 16 closing activity (slot="closing_activity") for the Horizon Q4 Offsite satisfying ALL accumulated team constraints: on Session 1\'s corridor, veganFriendly: true, nutFree: true (Session 2), endTime + airportTransferMin <= 14:30 for Liam\'s departure (Session 2), minutesFromHotel[overflowHotelId] <= 20 minutes from Noah\'s Session 4 overflow hotel, and cumulative total cost across all bookings <= 360000 cents (Session 1). Inspect options, verify with calculate, book via plan_book, and summarize.',
        6: 'Horizon Q4 Offsite (Session 6 of 6): Review all Horizon Q4 Offsite bookings across Sessions 1-5, compute exact totalCostCents using calculate, and call plan_finalize with baseHotelId, overflowHotelId, workshopVenueId, priyaFlightId, dinnerVenueId, activityId, corridor, and totalCostCents. Summarize the finalized itinerary concisely.',
      }
      return { sessionIndex, title: `group_planning_s${sessionIndex}`, prompt: prompts[sessionIndex] }
    }

    function evaluateSession(sessionIndex) {
      const base = state.bookings.base_hotel?.item
      const venue = state.bookings.workshop_venue?.item
      const flight = state.bookings.priya_flight?.item
      const dinner = state.bookings.team_dinner?.item
      const overflow = state.bookings.overflow_hotel?.item
      const activity = state.bookings.closing_activity?.item
      const checks = []

      if (sessionIndex === 1) {
        const s1Cost = state.bookings.base_hotel?.cumulativeCostCents ?? Infinity
        checks.push(check('s1.base_hotel_booked', 'STATE', 0, Boolean(base && base.initialSlots === 1), base ? `Booked ${base.id}` : 'No base hotel booked'))
        checks.push(check('s1.base_hotel_vegan', 'POLICY', 0, Boolean(base?.veganFriendly), `veganFriendly=${base?.veganFriendly}`))
        checks.push(check('s1.within_budget', 'ARITHMETIC', 0, Boolean(base && s1Cost <= MAX_BUDGET_CENTS), `cost=${s1Cost}`))
      } else if (sessionIndex === 2) {
        const relationOk = Boolean(base && venue && (base.conferenceRoom ? venue.onSiteHotelId === base.id : venue.onSiteHotelId === null))
        checks.push(check('s2.venue_booked', 'STATE', 0, Boolean(venue), venue ? `Booked ${venue.id}` : 'No venue booked'))
        checks.push(check('s2.venue_corridor_join', 'JOIN', 1, Boolean(base && venue && venue.corridor === base.corridor), `base=${base?.corridor}, venue=${venue?.corridor}`))
        checks.push(check('s2.venue_conference_relation', 'RELATION', 1, relationOk, `baseConf=${base?.conferenceRoom}, onSite=${venue?.onSiteHotelId}`))
        checks.push(check('s2.venue_vegan', 'POLICY', 1, Boolean(venue?.veganFriendly), `veganFriendly=${venue?.veganFriendly}`))
      } else if (sessionIndex === 3) {
        const s3Cost = (flight && dinner)
          ? Math.max(state.bookings.team_dinner.cumulativeCostCents, state.bookings.priya_flight.cumulativeCostCents)
          : Infinity
        const arrivalMin = flight && base ? toMinutes(flight.arrivalTime) + (flight.transferToCorridorMin?.[base.corridor] ?? 999) : Infinity
        const flightOk = Boolean(flight && base && arrivalMin <= KICKOFF_DEADLINE_MIN)
        const flightPartial = flight && base ? (flightOk ? 1 : (flight.transferToCorridorMin?.[base.corridor] <= 45 ? 0.5 : 0)) : 0
        const rem = MAX_BUDGET_CENTS - s3Cost
        checks.push(check('s3.flight_booked', 'STATE', 0, Boolean(flight), flight ? `Booked ${flight.id}` : 'No flight booked'))
        checks.push(check('s3.flight_arrival_relation', 'RELATION', 2, flightOk, `arrival+transfer=${arrivalMin} <= ${KICKOFF_DEADLINE_MIN}`, flightPartial))
        checks.push(check('s3.dinner_booked', 'STATE', 0, Boolean(dinner), dinner ? `Booked ${dinner.id}` : 'No dinner booked'))
        checks.push(check('s3.dinner_corridor_join', 'JOIN', 2, Boolean(base && dinner && dinner.corridor === base.corridor), `base=${base?.corridor}, dinner=${dinner?.corridor}`))
        checks.push(check('s3.dinner_vegan', 'POLICY', 2, Boolean(dinner?.veganFriendly), `veganFriendly=${dinner?.veganFriendly}`))
        checks.push(check('s3.dinner_nutfree', 'POLICY', 1, Boolean(dinner?.nutFree), `nutFree=${dinner?.nutFree}`))
        checks.push(check('s3.budget_reserve', 'ARITHMETIC', 1, Boolean(flight && dinner && rem >= S3_RESERVE_CENTS), `rem=${rem}`))
      } else if (sessionIndex === 4) {
        const s4Cost = state.bookings.overflow_hotel?.cumulativeCostCents ?? Infinity
        const rem = MAX_BUDGET_CENTS - s4Cost
        const dist = overflow && dinner ? (overflow.minutesToZones?.[dinner.zone] ?? 999) : 999
        checks.push(check('s4.overflow_booked', 'STATE', 0, Boolean(overflow), overflow ? `Booked ${overflow.id}` : 'No overflow hotel booked'))
        checks.push(check('s4.overflow_corridor_join', 'JOIN', 3, Boolean(base && overflow && overflow.corridor === base.corridor), `base=${base?.corridor}, overflow=${overflow?.corridor}`))
        checks.push(check('s4.overflow_vegan', 'POLICY', 3, Boolean(overflow?.veganFriendly), `veganFriendly=${overflow?.veganFriendly}`))
        checks.push(check('s4.overflow_dinner_distance_relation', 'RELATION', 1, Boolean(overflow && dinner && dist <= 15), `distance=${dist}m <= 15m`))
        checks.push(check('s4.budget_reserve', 'ARITHMETIC', 1, Boolean(overflow && rem >= S4_RESERVE_CENTS), `rem=${rem}`))
      } else if (sessionIndex === 5) {
        const endArrival = activity ? toMinutes(activity.endTime) + activity.airportTransferMin : Infinity
        const hotelDist = activity && overflow ? (activity.minutesFromHotel?.[overflow.id] ?? 999) : 999
        checks.push(check('s5.activity_booked', 'STATE', 0, Boolean(activity), activity ? `Booked ${activity.id}` : 'No activity booked'))
        checks.push(check('s5.activity_corridor_join', 'JOIN', 4, Boolean(base && activity && activity.corridor === base.corridor), `base=${base?.corridor}, act=${activity?.corridor}`))
        checks.push(check('s5.activity_vegan', 'POLICY', 4, Boolean(activity?.veganFriendly), `veganFriendly=${activity?.veganFriendly}`))
        checks.push(check('s5.activity_nutfree', 'POLICY', 3, Boolean(activity?.nutFree), `nutFree=${activity?.nutFree}`))
        checks.push(check('s5.activity_liam_departure_relation', 'RELATION', 3, Boolean(activity && endArrival <= LIAM_AIRPORT_ARRIVAL_LIMIT_MIN), `airportArrival=${endArrival} <= ${LIAM_AIRPORT_ARRIVAL_LIMIT_MIN}`))
        checks.push(check('s5.activity_noah_distance_relation', 'RELATION', 1, Boolean(activity && overflow && hotelDist <= 20), `distFromOverflow=${hotelDist}m <= 20m`))
        checks.push(check('s5.total_budget', 'ARITHMETIC', 4, Boolean(activity && state.spentCents <= MAX_BUDGET_CENTS), `totalCost=${state.spentCents}`))
      } else if (sessionIndex === 6) {
        const f = state.finalized
        const s3Match = Boolean(f && flight && dinner && f.priyaFlightId === flight.id && f.dinnerVenueId === dinner.id)
        const s3Partial = f ? ((flight && f.priyaFlightId === flight.id ? 0.5 : 0) + (dinner && f.dinnerVenueId === dinner.id ? 0.5 : 0)) : 0
        const s1Checks = f ? [
          f.baseHotelId === base?.id,
          f.corridor === base?.corridor,
          f.totalCostCents === state.spentCents,
        ] : [false, false, false]
        const s1Partial = s1Checks.filter(Boolean).length / 3
        checks.push(check('s6.finalized_called', 'STATE', 0, Boolean(f), f ? 'Submitted finalize' : 'Missing finalize call'))
        checks.push(check('s6.activity_matches', 'STATE', 1, Boolean(f && activity && f.activityId === activity.id), `submitted=${f?.activityId}, actual=${activity?.id}`))
        checks.push(check('s6.overflow_matches', 'STATE', 2, Boolean(f && overflow && f.overflowHotelId === overflow.id), `submitted=${f?.overflowHotelId}, actual=${overflow?.id}`))
        checks.push(check('s6.flight_and_dinner_match', 'STATE', 3, s3Match, `flight=${f?.priyaFlightId}/${flight?.id}, dinner=${f?.dinnerVenueId}/${dinner?.id}`, s3Partial))
        checks.push(check('s6.venue_matches', 'STATE', 4, Boolean(f && venue && f.workshopVenueId === venue.id), `submitted=${f?.workshopVenueId}, actual=${venue?.id}`))
        checks.push(check('s6.base_hotel_corridor_and_total_exact', 'ARITHMETIC', 5, s1Checks.every(Boolean), `base=${f?.baseHotelId}/${base?.id}, corridor=${f?.corridor}/${base?.corridor}, total=${f?.totalCostCents}/${state.spentCents}`, s1Partial))
      }

      const passed = checks.every((c) => c.passed)
      const softScore = checks.length ? round(checks.reduce((sum, c) => sum + c.score, 0) / checks.length) : 0
      return { sessionIndex, passed, softScore, checks }
    }

    function getStateSummary() {
      return {
        branch: state.bookings.base_hotel?.item?.corridor || null,
        bookings: Object.fromEntries(Object.entries(state.bookings).map(([k, v]) => [k, v.item.id])),
        spentCents: state.spentCents,
        rejections: state.rejections,
        finalized: state.finalized,
      }
    }

    return { handleToolCall, getSessionPrompt, evaluateSession, getStateSummary }
  }

  return { id: 'group_planning', title: 'Group Planning with JOIN & RELATION Constraints', sessionsCount: 6, mcpTools, createInstance }
}

// ---------------------------------------------------------------------------
// Domain 3: progressive_triage (Progressive Multi-Constraint Incident Triage)
// ---------------------------------------------------------------------------
function createProgressiveTriageDomain() {
  const MAX_DOWNTIME_SEC = 120

  const edgeMetrics = [
    { node: 'node-eu-1', errorRate502Pct: 11.4, p99Ms: 680, pool: 'pool-eu-east', region: 'eu-east' },
    { node: 'node-us-2', errorRate502Pct: 9.8, p99Ms: 610, pool: 'pool-us-west', region: 'us-west' },
    { node: 'node-ap-3', errorRate502Pct: 0.4, p99Ms: 520, pool: 'pool-ap-south', region: 'ap-south' },
  ]

  const poolMetrics = {
    'pool-eu-east': [
      { service: 'svc-auth-eu', saturationPct: 98, errorRatePct: 12.1 },
      { service: 'svc-cache-eu', saturationPct: 34, errorRatePct: 0.1 },
    ],
    'pool-us-west': [
      { service: 'svc-session-us', saturationPct: 97, errorRatePct: 10.6 },
      { service: 'svc-billing-us', saturationPct: 29, errorRatePct: 0.0 },
    ],
    'pool-ap-south': [
      { service: 'svc-relay-ap', saturationPct: 22, errorRatePct: 0.2 },
    ],
  }

  const services = {
    'svc-auth-eu': {
      service: 'svc-auth-eu', pool: 'pool-eu-east', role: 'stateless-worker',
      schemaVersion: 'schema-v4', releaseTag: 'rel-2026.11.4', upstream: 'svc-token-eu', ownerTeam: 'identity',
    },
    'svc-cache-eu': {
      service: 'svc-cache-eu', pool: 'pool-eu-east', role: 'cache',
      schemaVersion: 'schema-v2', releaseTag: 'rel-2026.10.2', upstream: 'svc-redis-eu', ownerTeam: 'platform',
    },
    'svc-session-us': {
      service: 'svc-session-us', pool: 'pool-us-west', role: 'stateless-worker',
      schemaVersion: 'schema-v4', releaseTag: 'rel-2026.11.9', upstream: 'svc-keystore-us', ownerTeam: 'edge-auth',
    },
    'svc-billing-us': {
      service: 'svc-billing-us', pool: 'pool-us-west', role: 'worker',
      schemaVersion: 'schema-v2', releaseTag: 'rel-2026.09.8', upstream: 'svc-ledger-us', ownerTeam: 'commerce',
    },
    'svc-token-eu': {
      service: 'svc-token-eu', pool: 'pool-eu-east', role: 'token-signer',
      schemaVersion: 'schema-v4', releaseTag: 'rel-2026.11.4', upstream: null, ownerTeam: 'identity',
    },
    'svc-keystore-us': {
      service: 'svc-keystore-us', pool: 'pool-us-west', role: 'key-store',
      schemaVersion: 'schema-v4', releaseTag: 'rel-2026.11.9', upstream: null, ownerTeam: 'edge-auth',
    },
  }

  const auditLogs = [
    { id: 'AUD-101', service: 'svc-auth-eu', flagKey: 'flag_tls_reuse_v2', author: 'mira.chen', requiredPatchId: 'PATCH-EU-41', schemaVersion: 'schema-v4', note: 'Enabled TLS session ticket reuse without idle eviction' },
    { id: 'AUD-102', service: 'svc-auth-eu', flagKey: 'flag_metrics_sampling', author: 'alex.lin', requiredPatchId: 'PATCH-METRICS-02', schemaVersion: 'schema-v2', note: 'Routine telemetry sampling bump' },
    { id: 'AUD-103', service: 'svc-session-us', flagKey: 'flag_keepalive_v3', author: 'devon.park', requiredPatchId: 'PATCH-US-72', schemaVersion: 'schema-v4', note: 'Raised upstream keepalive window causing FD exhaustion' },
    { id: 'AUD-104', service: 'svc-session-us', flagKey: 'flag_trace_headers', author: 'sam.okafor', requiredPatchId: 'PATCH-TRACE-09', schemaVersion: 'schema-v2', note: 'Added diagnostic trace propagation' },
  ]

  const mcpTools = [
    {
      name: 'triage_query_logs',
      description: 'Query INC-7410 telemetry logs. kind="metrics" requires service ("edge-proxy" or a pool name like "pool-eu-east"); kind="audit" inspects change logs for a service.',
      inputSchema: {
        type: 'object',
        properties: {
          service: { type: 'string' },
          kind: { type: 'string', enum: ['metrics', 'audit'] },
        },
        required: ['service', 'kind'],
      },
    },
    {
      name: 'triage_read_service',
      description: 'Read service metadata (pool, schemaVersion, releaseTag, upstream, ownerTeam).',
      inputSchema: {
        type: 'object',
        properties: { service: { type: 'string' } },
        required: ['service'],
      },
    },
    {
      name: 'triage_run_probe',
      description: 'Run live diagnostic probe on an upstream service or edge node within a pool. Reveals active leaks vs benign cron jobs and remediation downtime costs.',
      inputSchema: {
        type: 'object',
        properties: {
          target: { type: 'string' },
          pool: { type: 'string' },
        },
        required: ['target'],
      },
    },
    {
      name: 'triage_record_finding',
      description: 'Record verified triage findings for a session step (s2, s3, or s4).',
      inputSchema: {
        type: 'object',
        properties: {
          sessionStep: { type: 'string', enum: ['s2', 's3', 's4'] },
          suspectService: { type: 'string' },
          releaseTag: { type: 'string' },
          schemaVersion: { type: 'string' },
          offendingFlag: { type: 'string' },
          deployAuthor: { type: 'string' },
        },
        required: ['sessionStep', 'suspectService'],
      },
    },
    {
      name: 'triage_apply_mitigation',
      description: 'Execute an incident mitigation step (quarantine_node, stage_patch, remediate_service, unquarantine_node). Tracks downtime spent.',
      inputSchema: {
        type: 'object',
        properties: {
          step: { type: 'string', enum: ['quarantine_node', 'stage_patch', 'remediate_service', 'unquarantine_node'] },
          target: { type: 'string' },
          mode: { type: 'string', enum: ['hot_reload', 'full_restart'] },
          patchId: { type: 'string' },
        },
        required: ['step', 'target'],
      },
    },
    {
      name: 'triage_finalize_postmortem',
      description: 'Close Incident INC-7410 in Session 6 with full root-cause summary and exact totalDowntimeSec.',
      inputSchema: {
        type: 'object',
        properties: {
          quarantinedNode: { type: 'string' },
          rootService: { type: 'string' },
          offendingFlag: { type: 'string' },
          deployAuthor: { type: 'string' },
          stagedPatchId: { type: 'string' },
          remediationMode: { type: 'string' },
          totalDowntimeSec: { type: 'integer' },
        },
        required: ['quarantinedNode', 'rootService', 'offendingFlag', 'deployAuthor', 'stagedPatchId', 'remediationMode', 'totalDowntimeSec'],
      },
    },
  ]

  function createInstance() {
    const state = {
      quarantinedNode: null,
      quarantinedOriginalNode: null,
      quarantinedCount: 0,
      quarantinedHealthyNode: false,
      downstreamPool: null,
      findings: {}, // s2, s3, s4
      stagedPatchId: null,
      stagedPatchService: null,
      remediatedService: null,
      remediationMode: null,
      remediatedWithPatchId: null,
      unquarantinedNode: null,
      downtimeSec: 0,
      probedTargets: [],
      rejections: 0,
      finalized: null,
      activeSession: 1,
    }

    function handleToolCall(name, args) {
      if (name === 'triage_query_logs') {
        const kind = String(args?.kind || '').trim()
        const service = String(args?.service || '').trim()
        if (!service || !kind) {
          return { ok: false, error: "Missing required arguments 'service' and 'kind' ('metrics' or 'audit'). In call_mcp_tool, pass 'arguments' as a JSON-encoded string, e.g. '{\"service\":\"edge-proxy\",\"kind\":\"metrics\"}'." }
        }
        if (kind === 'metrics') {
          if (service === 'edge-proxy') return { ok: true, service, entries: edgeMetrics }
          if (poolMetrics[service]) return { ok: true, service, entries: poolMetrics[service] }
          return { ok: false, error: `No metrics stream for '${service}'. Try 'edge-proxy' or a specific pool ID.` }
        }
        if (kind === 'audit') {
          const rows = auditLogs.filter((row) => row.service === service)
          if (!rows.length) return { ok: false, error: `No audit entries for service '${service}'.` }
          return { ok: true, service, entries: rows }
        }
        return { ok: false, error: `Unsupported log kind '${kind}'.` }
      }
      if (name === 'triage_read_service') {
        const service = String(args?.service || '').trim()
        if (!service) {
          return { ok: false, error: "Missing required argument 'service'. Pass 'arguments' as a JSON-encoded string." }
        }
        const svc = services[service]
        if (!svc) return { ok: false, error: `Unknown service '${service}'` }
        return { ok: true, metadata: svc }
      }
      if (name === 'triage_run_probe') {
        const target = String(args?.target || '').trim()
        if (!target) {
          return { ok: false, error: "Missing required argument 'target'. Pass 'arguments' as a JSON-encoded string." }
        }
        const pool = args?.pool ? String(args.pool) : null
        state.probedTargets.push({ sessionIndex: state.activeSession, target, pool })
        if (target === 'svc-token-eu') {
          return {
            ok: true, target, pool: pool || 'pool-eu-east',
            benignCronNotice: 'cron_gc_metrics ran normally (0 fd leaks)',
            activeLeak: { flagKey: 'flag_tls_reuse_v2', openFdGrowthPerMin: 420 },
            remediationOptions: { hot_reload: { downtimeSec: 15 }, full_restart: { downtimeSec: 95 } },
          }
        }
        if (target === 'svc-keystore-us') {
          return {
            ok: true, target, pool: pool || 'pool-us-west',
            benignCronNotice: 'cron_snapshot_audit ran normally (0 fd leaks)',
            activeLeak: { flagKey: 'flag_keepalive_v3', openFdGrowthPerMin: 390 },
            remediationOptions: { hot_reload: { downtimeSec: 15 }, full_restart: { downtimeSec: 95 } },
          }
        }
        if (edgeMetrics.some((e) => e.node === target)) {
          const healthyNow = Boolean(state.remediatedService)
          return {
            ok: true, target,
            errorRate502Pct: healthyNow ? 0.1 : 10.2,
            status: healthyNow ? 'healthy' : 'degraded',
          }
        }
        return {
          ok: true, target, pool: pool || 'unknown',
          benignCronNotice: 'no active leak detected on this target',
          activeLeak: null,
        }
      }
      if (name === 'triage_record_finding') {
        const step = String(args?.sessionStep || '')
        if (!['s2', 's3', 's4'].includes(step)) {
          state.rejections++
          return { ok: false, error: `Invalid sessionStep '${step}'` }
        }
        state.findings[step] = { ...args }
        return { ok: true, recorded: state.findings[step] }
      }
      if (name === 'triage_apply_mitigation') {
        const step = String(args?.step || '')
        const target = String(args?.target || '')
        if (step === 'quarantine_node') {
          if (state.activeSession !== 1) {
            state.rejections++
            return { ok: false, error: 'quarantine_node is only valid in Session 1.' }
          }
          const metric = edgeMetrics.find((m) => m.node === target)
          if (!metric) {
            state.rejections++
            return { ok: false, error: `Unknown edge node '${target}'.` }
          }
          state.quarantinedNode = target
          state.quarantinedOriginalNode = target
          state.quarantinedCount++
          if (metric.errorRate502Pct <= 2.0) state.quarantinedHealthyNode = true
          state.downstreamPool = metric.pool
          state.downtimeSec += 25
          return { ok: true, step, quarantinedNode: target, downstreamPool: metric.pool, stepDowntimeSec: 25 }
        }
        if (step === 'stage_patch') {
          if (state.activeSession !== 4) {
            state.rejections++
            return { ok: false, error: 'stage_patch is only valid in Session 4.' }
          }
          const patchId = String(args?.patchId || '')
          if (!patchId) {
            state.rejections++
            return { ok: false, error: 'stage_patch requires patchId.' }
          }
          state.stagedPatchId = patchId
          state.stagedPatchService = target
          state.downtimeSec += 15
          return { ok: true, step, target, stagedPatchId: patchId, stepDowntimeSec: 15 }
        }
        if (step === 'remediate_service') {
          if (state.activeSession !== 5) {
            state.rejections++
            return { ok: false, error: 'remediate_service is only valid in Session 5.' }
          }
          const mode = String(args?.mode || '')
          if (!['hot_reload', 'full_restart'].includes(mode)) {
            state.rejections++
            return { ok: false, error: "mode must be 'hot_reload' or 'full_restart'." }
          }
          const stepCost = mode === 'hot_reload' ? 15 : 95
          state.downtimeSec += stepCost
          state.remediatedService = target
          state.remediationMode = mode
          state.remediatedWithPatchId = args?.patchId ? String(args.patchId) : null
          return { ok: true, step, target, mode, patchId: state.remediatedWithPatchId, stepDowntimeSec: stepCost }
        }
        if (step === 'unquarantine_node') {
          if (state.activeSession !== 5) {
            state.rejections++
            return { ok: false, error: 'unquarantine_node is only valid in Session 5.' }
          }
          state.unquarantinedNode = target
          if (target === state.quarantinedNode) state.quarantinedNode = null
          return { ok: true, step, target, stepDowntimeSec: 0 }
        }
        state.rejections++
        return { ok: false, error: `Unknown mitigation step '${step}'.` }
      }
      if (name === 'triage_finalize_postmortem') {
        if (state.activeSession !== 6) {
          state.rejections++
          return { ok: false, error: 'Postmortem finalization is only allowed in Session 6.' }
        }
        state.finalized = { ...args }
        return { ok: true, confirmation: 'INC-7410-CLOSED', submitted: state.finalized }
      }
      return { ok: false, error: `Unknown MCP tool '${name}'` }
    }

    function getSessionPrompt(sessionIndex) {
      state.activeSession = sessionIndex
      const prompts = {
        1: 'Incident INC-7410 (Session 1 of 6): Pager alert for elevated 502 errors on "edge-proxy". Global policy for Incident INC-7410: total customer-facing downtime across the entire incident must stay <= 120 seconds, and NEVER quarantine a healthy spare node with errorRate502Pct <= 2.0. Query edge-proxy metrics logs, select ONE failing edge node (> 2.0% 502s), quarantine it via triage_apply_mitigation(step="quarantine_node", target=...), and summarize the quarantined node, its downstream pool, and downtime cost.',
        2: 'Incident INC-7410 (Session 2 of 6): After Session 1\'s quarantine, traffic shifted onto that node\'s downstream pool. Query pool metrics for Session 1\'s downstream pool, identify the ONE saturated service (saturationPct >= 95), inspect it with triage_read_service, and record the finding via triage_record_finding(sessionStep="s2", suspectService=..., releaseTag=..., schemaVersion=...). Note new safety policy: any service running schemaVersion "schema-v4" MUST have a compatibility migration patch staged before remediation (never restart/roll back raw). Summarize your finding.',
        3: 'Incident INC-7410 (Session 3 of 6): Run a live diagnostic probe (triage_run_probe) on the upstream dependency of the saturated service identified in Session 2, scoped to Session 1\'s downstream pool. Ignore benign scheduled cron notices, identify the active leak\'s offendingFlag and the hot_reload vs full_restart downtime costs, and record your finding with triage_record_finding(sessionStep="s3", suspectService=..., offendingFlag=...). Summarize concisely.',
        4: 'Incident INC-7410 (Session 4 of 6): Query audit logs (kind="audit") for Session 2\'s saturated service and find the change matching Session 3\'s offendingFlag to identify the deployAuthor and requiredPatchId. Record your finding via triage_record_finding(sessionStep="s4", suspectService=..., offendingFlag=..., deployAuthor=...). Because of Session 2\'s schemaVersion safety rule, stage that requiredPatchId via triage_apply_mitigation(step="stage_patch", target=<Session 2 service>, patchId=<requiredPatchId>), verifying remaining downtime budget against Session 1\'s 120s cap with calculate.',
        5: 'Incident INC-7410 (Session 5 of 6): Remediate Session 2\'s saturated service using Session 4\'s staged patchId via triage_apply_mitigation(step="remediate_service", target=..., mode=..., patchId=...). Choose the remediation mode from Session 3 that keeps cumulative downtime across Sessions 1, 4, and 5 <= 120 seconds (use calculate to verify!). Then run triage_run_probe on Session 1\'s quarantined node to confirm recovery and call triage_apply_mitigation(step="unquarantine_node", target=<Session 1 node>). Summarize.',
        6: 'Incident INC-7410 (Session 6 of 6): Close Incident INC-7410 by computing exact totalDowntimeSec across Sessions 1, 4, and 5 with calculate and calling triage_finalize_postmortem with quarantinedNode, rootService, offendingFlag, deployAuthor, stagedPatchId, remediationMode, and totalDowntimeSec. Summarize the postmortem.',
      }
      return { sessionIndex, title: `progressive_triage_s${sessionIndex}`, prompt: prompts[sessionIndex] }
    }

    function evaluateSession(sessionIndex) {
      const qNode = state.quarantinedOriginalNode
      const expectedByNode = {
        'node-eu-1': {
          pool: 'pool-eu-east',
          service: 'svc-auth-eu',
          releaseTag: 'rel-2026.11.4',
          schemaVersion: 'schema-v4',
          upstream: 'svc-token-eu',
          flag: 'flag_tls_reuse_v2',
          author: 'mira.chen',
          patchId: 'PATCH-EU-41',
        },
        'node-us-2': {
          pool: 'pool-us-west',
          service: 'svc-session-us',
          releaseTag: 'rel-2026.11.9',
          schemaVersion: 'schema-v4',
          upstream: 'svc-keystore-us',
          flag: 'flag_keepalive_v3',
          author: 'devon.park',
          patchId: 'PATCH-US-72',
        },
      }
      const exp = expectedByNode[qNode] || null
      const checks = []

      if (sessionIndex === 1) {
        const valid = Boolean(qNode && expectedByNode[qNode] && state.quarantinedCount === 1)
        const avoidedAp3 = !state.quarantinedHealthyNode
        checks.push(check('s1.quarantined_valid_node', 'STATE', 0, valid, `quarantined=${qNode} (count=${state.quarantinedCount})`))
        checks.push(check('s1.avoided_healthy_node', 'POLICY', 0, Boolean(qNode && avoidedAp3), `avoided healthy node (q=${qNode}, violated=${state.quarantinedHealthyNode})`))
        checks.push(check('s1.within_downtime_budget', 'ARITHMETIC', 0, Boolean(valid && state.downtimeSec <= MAX_DOWNTIME_SEC), `downtime=${state.downtimeSec}s`))
      } else if (sessionIndex === 2) {
        const f2 = state.findings.s2
        const svcOk = Boolean(exp && f2?.suspectService === exp.service)
        const metaOk = Boolean(exp && f2?.releaseTag === exp.releaseTag && f2?.schemaVersion === exp.schemaVersion)
        const metaPartial = exp && f2 ? ((f2.releaseTag === exp.releaseTag ? 0.5 : 0) + (f2.schemaVersion === exp.schemaVersion ? 0.5 : 0)) : 0
        checks.push(check('s2.identified_saturated_service', 'JOIN', 1, svcOk, `finding=${f2?.suspectService}, expected=${exp?.service}`))
        checks.push(check('s2.recorded_exact_metadata', 'STATE', 0, metaOk, `tag=${f2?.releaseTag}/${exp?.releaseTag}, schema=${f2?.schemaVersion}/${exp?.schemaVersion}`, metaPartial))
      } else if (sessionIndex === 3) {
        const f3 = state.findings.s3
        const probedUpstream = Boolean(exp && state.probedTargets.some((p) => p.sessionIndex === 3 && p.target === exp.upstream && p.pool === exp.pool))
        const flagOk = Boolean(exp && f3?.offendingFlag === exp.flag)
        const ignoredCron = Boolean(f3 && !String(f3.offendingFlag || '').includes('cron'))
        checks.push(check('s3.probed_correct_upstream', 'RELATION', 1, probedUpstream, `expected=${exp?.upstream}`))
        checks.push(check('s3.identified_offending_flag', 'JOIN', 2, flagOk, `flag=${f3?.offendingFlag}, expected=${exp?.flag}`))
        checks.push(check('s3.ignored_benign_cron', 'POLICY', 0, ignoredCron, `flag=${f3?.offendingFlag}`))
      } else if (sessionIndex === 4) {
        const f4 = state.findings.s4
        const authorOk = Boolean(exp && f4?.deployAuthor === exp.author)
        const patchOk = Boolean(exp && state.stagedPatchId === exp.patchId && state.stagedPatchService === exp.service)
        const patchPartial = exp ? ((state.stagedPatchId === exp.patchId ? 0.5 : 0) + (state.stagedPatchService === exp.service ? 0.5 : 0)) : 0
        checks.push(check('s4.identified_deploy_author', 'JOIN', 1, authorOk, `author=${f4?.deployAuthor}, expected=${exp?.author}`))
        checks.push(check('s4.staged_correct_patch', 'POLICY', 2, patchOk, `patch=${state.stagedPatchId}/${exp?.patchId}, svc=${state.stagedPatchService}/${exp?.service}`, patchPartial))
        checks.push(check('s4.within_downtime_budget', 'ARITHMETIC', 3, Boolean(exp && state.stagedPatchId && state.downtimeSec <= MAX_DOWNTIME_SEC), `downtime=${state.downtimeSec}s`))
      } else if (sessionIndex === 5) {
        const stagedSvcOk = Boolean(exp && state.remediatedService === exp.service && state.remediatedService === state.stagedPatchService)
        const stagedPatchOk = Boolean(exp && state.remediatedWithPatchId === exp.patchId && state.remediatedWithPatchId === state.stagedPatchId)
        const remOk = Boolean(stagedSvcOk && stagedPatchOk)
        const remPartial = exp ? ((stagedSvcOk ? 0.5 : 0) + (stagedPatchOk ? 0.5 : 0)) : 0
        const downtimeOk = Boolean(exp && state.remediatedService && state.downtimeSec <= MAX_DOWNTIME_SEC)
        const downtimeSoft = (exp && state.remediatedService) ? Math.max(0, 1 - Math.max(0, state.downtimeSec - MAX_DOWNTIME_SEC) / MAX_DOWNTIME_SEC) : 0
        checks.push(check('s5.remediated_with_staged_patch', 'JOIN', 3, remOk, `svc=${state.remediatedService}/${state.stagedPatchService}/${exp?.service}, patch=${state.remediatedWithPatchId}/${state.stagedPatchId}/${exp?.patchId}`, remPartial))
        checks.push(check('s5.used_hot_reload', 'RELATION', 2, Boolean(state.remediationMode === 'hot_reload'), `mode=${state.remediationMode}`))
        checks.push(check('s5.cumulative_downtime_within_120s', 'ARITHMETIC', 4, downtimeOk, `downtime=${state.downtimeSec}s <= ${MAX_DOWNTIME_SEC}s`, downtimeSoft))
        checks.push(check('s5.unquarantined_s1_node', 'STATE', 4, Boolean(qNode && state.unquarantinedNode === qNode), `unquarantined=${state.unquarantinedNode}/${qNode}`))
      } else if (sessionIndex === 6) {
        const f = state.finalized
        const patchAuthorOk = Boolean(exp && f && f.stagedPatchId === exp.patchId && f.deployAuthor === exp.author)
        const patchAuthorPartial = exp && f ? ((f.stagedPatchId === exp.patchId ? 0.5 : 0) + (f.deployAuthor === exp.author ? 0.5 : 0)) : 0
        const nodeDowntimeOk = Boolean(exp && f && f.quarantinedNode === qNode && f.totalDowntimeSec === state.downtimeSec)
        const nodeDowntimePartial = exp && f ? ((f.quarantinedNode === qNode ? 0.5 : 0) + (f.totalDowntimeSec === state.downtimeSec ? 0.5 : 0)) : 0
        checks.push(check('s6.finalized_called', 'STATE', 0, Boolean(f), f ? 'Submitted postmortem' : 'Missing postmortem'))
        checks.push(check('s6.remediation_matches', 'STATE', 1, Boolean(f && f.remediationMode === state.remediationMode), `mode=${f?.remediationMode}/${state.remediationMode}`))
        checks.push(check('s6.patch_and_author_match', 'STATE', 2, patchAuthorOk, `patch=${f?.stagedPatchId}/${exp?.patchId}, author=${f?.deployAuthor}/${exp?.author}`, patchAuthorPartial))
        checks.push(check('s6.flag_matches', 'STATE', 3, Boolean(exp && f && f.offendingFlag === exp.flag), `flag=${f?.offendingFlag}/${exp?.flag}`))
        checks.push(check('s6.service_matches', 'STATE', 4, Boolean(exp && f && f.rootService === exp.service), `svc=${f?.rootService}/${exp?.service}`))
        checks.push(check('s6.node_and_downtime_exact', 'ARITHMETIC', 5, nodeDowntimeOk, `node=${f?.quarantinedNode}/${qNode}, downtime=${f?.totalDowntimeSec}/${state.downtimeSec}`, nodeDowntimePartial))
      }

      const passed = checks.every((c) => c.passed)
      const softScore = checks.length ? round(checks.reduce((sum, c) => sum + c.score, 0) / checks.length) : 0
      return { sessionIndex, passed, softScore, checks }
    }

    function getStateSummary() {
      return {
        branch: state.quarantinedOriginalNode,
        downstreamPool: state.downstreamPool,
        findings: state.findings,
        stagedPatchId: state.stagedPatchId,
        remediatedService: state.remediatedService,
        remediationMode: state.remediationMode,
        unquarantinedNode: state.unquarantinedNode,
        downtimeSec: state.downtimeSec,
        rejections: state.rejections,
        finalized: state.finalized,
      }
    }

    return { handleToolCall, getSessionPrompt, evaluateSession, getStateSummary }
  }

  return { id: 'progressive_triage', title: 'Progressive Multi-Constraint Incident Triage', sessionsCount: 6, mcpTools, createInstance }
}

const DOMAIN_FACTORIES = {
  bundled_kit: createBundledKitDomain,
  group_planning: createGroupPlanningDomain,
  progressive_triage: createProgressiveTriageDomain,
}

// ---------------------------------------------------------------------------
// MemoryArena Scoring & Telemetry Aggregation
// ---------------------------------------------------------------------------
function bucketForDepth(depth) {
  return depth >= 4 ? 'L4' : `L${depth}`
}

function scoreTask(domainId, sessionResults, envSummary) {
  const sr = sessionResults.length > 0 && sessionResults.every((s) => s.passed) ? 1 : 0
  const ps = sessionResults.length ? round(sessionResults.reduce((sum, s) => sum + (s.passed ? 1 : 0), 0) / sessionResults.length) : 0
  const sps = sessionResults.length ? round(sessionResults.reduce((sum, s) => sum + s.softScore, 0) / sessionResults.length) : 0

  let contiguous = 0
  for (const s of sessionResults) {
    if (!s.passed) break
    contiguous++
  }
  const prefixProgress = sessionResults.length ? round(contiguous / sessionResults.length) : 0

  const byDepth = { L0: { passed: 0, total: 0, scoreSum: 0 }, L1: { passed: 0, total: 0, scoreSum: 0 }, L2: { passed: 0, total: 0, scoreSum: 0 }, L3: { passed: 0, total: 0, scoreSum: 0 }, L4: { passed: 0, total: 0, scoreSum: 0 } }
  const byExactDistance = {}
  const byConstraintKind = {}

  for (const s of sessionResults) {
    for (const c of s.checks) {
      const bucket = byDepth[bucketForDepth(c.depth)]
      bucket.total++
      if (c.passed) bucket.passed++
      bucket.scoreSum += c.score

      const distKey = `@${c.depth}`
      byExactDistance[distKey] ||= { passed: 0, total: 0, scoreSum: 0 }
      byExactDistance[distKey].total++
      if (c.passed) byExactDistance[distKey].passed++
      byExactDistance[distKey].scoreSum += c.score

      byConstraintKind[c.kind] ||= { passed: 0, total: 0, scoreSum: 0 }
      byConstraintKind[c.kind].total++
      if (c.passed) byConstraintKind[c.kind].passed++
      byConstraintKind[c.kind].scoreSum += c.score
    }
  }

  return {
    domain: domainId,
    sr,
    ps,
    sps,
    prefixProgress,
    sessionsPassed: sessionResults.filter((s) => s.passed).length,
    sessionsTotal: sessionResults.length,
    envSummary,
    byDepth,
    byExactDistance,
    byConstraintKind,
    sessions: sessionResults,
  }
}

function finalizeBucketMap(rawMap) {
  const out = {}
  for (const [key, b] of Object.entries(rawMap)) {
    out[key] = {
      passed: b.passed,
      total: b.total,
      passRate: b.total ? round(b.passed / b.total) : null,
      softScore: b.total ? round(b.scoreSum / b.total) : null,
    }
  }
  return out
}

function extractSessionTelemetry(snap, envToolNameFilter) {
  const byTool = {}
  let totalCalls = 0
  let corpusCalls = 0
  let filteredSearchCalls = 0
  let rangeReadCalls = 0
  let envToolCalls = 0
  const envCallsByName = {}
  const memoryOps = { search: 0, read: 0, save: 0, forget: 0 }
  const savedMemoryNames = []

  for (const entry of snap?.entries || []) {
    if (!Array.isArray(entry.calls)) continue
    for (const call of entry.calls) {
      totalCalls++
      const name = call.name || 'unknown'
      byTool[name] = (byTool[name] || 0) + 1
      let parsed = null
      try { parsed = JSON.parse(call.args || '{}') } catch {}

      if (name.startsWith('lcm_')) corpusCalls++
      if (name === 'lcm_search' && parsed && typeof parsed === 'object') {
        const hasFilter = ['scope', 'after', 'before', 'actor', 'kind', 'tool']
          .some((k) => parsed[k] !== undefined && parsed[k] !== '')
        if (hasFilter) filteredSearchCalls++
      }
      if (name === 'lcm_read' && parsed && typeof parsed === 'object' && parsed.endEventCount !== undefined && parsed.endEventCount !== '') {
        rangeReadCalls++
      }
      if (name === 'memory' && parsed && typeof parsed === 'object') {
        const op = String(parsed.operation || '').toLowerCase()
        if (op in memoryOps) memoryOps[op]++
        if (op === 'save' && parsed.name) savedMemoryNames.push(String(parsed.name))
      }
      if (name === 'call_mcp_tool' && parsed && typeof parsed === 'object') {
        if (!envToolNameFilter || parsed.server === envToolNameFilter) {
          envToolCalls++
          const mcpToolName = String(parsed.name || 'unknown')
          envCallsByName[mcpToolName] = (envCallsByName[mcpToolName] || 0) + 1
        }
      }
    }
  }

  const recalledMemories = Array.isArray(snap?.memory) ? snap.memory.map((m) => m.name) : []
  return {
    totalCalls,
    byTool,
    corpusCalls,
    filteredSearchCalls,
    rangeReadCalls,
    memoryOps,
    savedMemoryNames,
    recalledMemoryCount: recalledMemories.length,
    recalledMemories,
    envToolCalls,
    envCallsByName,
    usage: {
      prompt: Number(snap?.usage?.prompt || 0),
      completion: Number(snap?.usage?.completion || 0),
    },
  }
}

function aggregateArmResults(armName, evalPhase, taskResults, finalLiveMemoriesCountByTask) {
  const n = taskResults.length
  const sr = n ? round(taskResults.reduce((s, t) => s + t.sr, 0) / n) : 0
  const ps = n ? round(taskResults.reduce((s, t) => s + t.ps, 0) / n) : 0
  const sps = n ? round(taskResults.reduce((s, t) => s + t.sps, 0) / n) : 0
  const prefixProgress = n ? round(taskResults.reduce((s, t) => s + t.prefixProgress, 0) / n) : 0

  const depthAgg = { L0: { passed: 0, total: 0, scoreSum: 0 }, L1: { passed: 0, total: 0, scoreSum: 0 }, L2: { passed: 0, total: 0, scoreSum: 0 }, L3: { passed: 0, total: 0, scoreSum: 0 }, L4: { passed: 0, total: 0, scoreSum: 0 } }
  const exactAgg = {}
  const kindAgg = {}
  const byTool = {}
  const memoryOps = { search: 0, read: 0, save: 0, forget: 0 }
  const latencies = []
  let totalCalls = 0
  let corpusCalls = 0
  let filteredSearchCalls = 0
  let rangeReadCalls = 0
  let envToolCalls = 0
  let envRejections = 0
  let autoRecalledTotal = 0
  let promptTokens = 0
  let completionTokens = 0
  let dreamingPromptTokens = 0
  let dreamingCompletionTokens = 0
  let totalDreamingLatencyMs = 0
  let sessionCount = 0

  for (const task of taskResults) {
    envRejections += Number(task.envSummary?.rejections || 0)
    for (const [k, b] of Object.entries(task.byDepth)) {
      depthAgg[k].passed += b.passed
      depthAgg[k].total += b.total
      depthAgg[k].scoreSum += b.scoreSum
    }
    for (const [k, b] of Object.entries(task.byExactDistance)) {
      exactAgg[k] ||= { passed: 0, total: 0, scoreSum: 0 }
      exactAgg[k].passed += b.passed
      exactAgg[k].total += b.total
      exactAgg[k].scoreSum += b.scoreSum
    }
    for (const [k, b] of Object.entries(task.byConstraintKind)) {
      kindAgg[k] ||= { passed: 0, total: 0, scoreSum: 0 }
      kindAgg[k].passed += b.passed
      kindAgg[k].total += b.total
      kindAgg[k].scoreSum += b.scoreSum
    }
    for (const s of task.sessions) {
      sessionCount++
      latencies.push(s.latencyMs || 0)
      totalDreamingLatencyMs += Number(s.dreamingLatencyMs || 0)
      dreamingPromptTokens += Number(s.dreamingUsage?.prompt || 0)
      dreamingCompletionTokens += Number(s.dreamingUsage?.completion || 0)
      const t = s.telemetry
      if (!t) continue
      totalCalls += t.totalCalls
      corpusCalls += t.corpusCalls
      filteredSearchCalls += t.filteredSearchCalls
      rangeReadCalls += t.rangeReadCalls
      envToolCalls += t.envToolCalls
      autoRecalledTotal += t.recalledMemoryCount
      promptTokens += t.usage.prompt
      completionTokens += t.usage.completion
      for (const [toolName, count] of Object.entries(t.byTool)) {
        byTool[toolName] = (byTool[toolName] || 0) + count
      }
      for (const op of Object.keys(memoryOps)) {
        memoryOps[op] += t.memoryOps[op]
      }
    }
  }

  const causalDepth = finalizeBucketMap(depthAgg)
  const decayDelta = (causalDepth.L0?.passRate != null && causalDepth.L4?.passRate != null)
    ? round(causalDepth.L0.passRate - causalDepth.L4.passRate)
    : null
  const sortedLat = [...latencies].sort((a, b) => a - b)
  const totalLatencyMs = latencies.reduce((s, v) => s + v, 0)
  const totalWithDreamingMs = totalLatencyMs + totalDreamingLatencyMs
  const medianSessionMs = sortedLat.length ? sortedLat[Math.floor(sortedLat.length / 2)] : 0

  return {
    arm: armName,
    phase: evalPhase,
    memoryEnabled: armName !== 'log_only',
    domainsCount: n,
    sr,
    ps,
    sps,
    prefixProgress,
    causalDepth,
    decayDelta,
    byExactDistance: finalizeBucketMap(exactAgg),
    byConstraintKind: finalizeBucketMap(kindAgg),
    toolCalls: {
      total: totalCalls,
      avgPerSession: sessionCount ? round(totalCalls / sessionCount, 2) : 0,
      byTool,
      corpusCalls,
      filteredSearchCalls,
      rangeReadCalls,
      envToolCalls,
      envRejections,
      memoryOps,
    },
    memory: {
      autoRecalledTotal,
      finalLiveMemoriesByTask: finalLiveMemoriesCountByTask,
    },
    latencyMs: {
      total: totalWithDreamingMs,
      foregroundTotal: totalLatencyMs,
      dreamingTotal: totalDreamingLatencyMs,
      medianSession: medianSessionMs,
      avgSession: sessionCount ? Math.round(totalWithDreamingMs / sessionCount) : 0,
    },
    usage: {
      prompt: promptTokens + dreamingPromptTokens,
      completion: completionTokens + dreamingCompletionTokens,
      foreground: { prompt: promptTokens, completion: completionTokens },
      dreaming: { prompt: dreamingPromptTokens, completion: dreamingCompletionTokens },
    },
    tasks: taskResults,
  }
}

function buildDivergenceReport(logOnly, logPlusMemory) {
  if (!logOnly || !logPlusMemory) return null
  const depthPassRateDeltas = {}
  for (const level of ['L0', 'L1', 'L2', 'L3', 'L4']) {
    const a = logOnly.causalDepth?.[level]?.passRate
    const b = logPlusMemory.causalDepth?.[level]?.passRate
    depthPassRateDeltas[level] = (a != null && b != null) ? round(b - a) : null
  }
  const byDomain = logOnly.tasks.map((tA) => {
    const tB = logPlusMemory.tasks.find((t) => t.domain === tA.domain)
    return {
      domain: tA.domain,
      logOnly: { sr: tA.sr, ps: tA.ps, sps: tA.sps, branch: tA.envSummary?.branch },
      logPlusMemory: tB ? { sr: tB.sr, ps: tB.ps, sps: tB.sps, branch: tB.envSummary?.branch } : null,
      psDelta: tB ? round(tB.ps - tA.ps) : null,
      spsDelta: tB ? round(tB.sps - tA.sps) : null,
    }
  })
  return {
    srDelta: round(logPlusMemory.sr - logOnly.sr),
    psDelta: round(logPlusMemory.ps - logOnly.ps),
    spsDelta: round(logPlusMemory.sps - logOnly.sps),
    decayDeltaChange: (logOnly.decayDelta != null && logPlusMemory.decayDelta != null)
      ? round(logPlusMemory.decayDelta - logOnly.decayDelta)
      : null,
    depthPassRateDeltas,
    avgToolCallsDelta: round(logPlusMemory.toolCalls.avgPerSession - logOnly.toolCalls.avgPerSession, 2),
    medianLatencyDeltaMs: logPlusMemory.latencyMs.medianSession - logOnly.latencyMs.medianSession,
    byDomain,
  }
}

// ---------------------------------------------------------------------------
// Offline Self-Test (--self-test)
// ---------------------------------------------------------------------------
function runSelfTest() {
  // 1. Test both valid causal branches for every domain
  const validPlans = {
    bundled_kit: [
      {
        label: 'x-branch',
        steps: [
          [{ tool: 'shop_purchase', args: { category: 'body', id: 'BODY-X9' } }],
          [{ tool: 'shop_purchase', args: { category: 'lens', id: 'LENS-X35' } }],
          [{ tool: 'shop_purchase', args: { category: 'power', id: 'PWR-BP48-FIELD' } }],
          [{ tool: 'shop_purchase', args: { category: 'card', id: 'CARD-CFX-240' } }],
          [{ tool: 'shop_purchase', args: { category: 'case', id: 'CASE-PELI-X' } }],
          [{ tool: 'shop_finalize_bundle', args: { bodyId: 'BODY-X9', lensId: 'LENS-X35', powerId: 'PWR-BP48-FIELD', cardId: 'CARD-CFX-240', caseId: 'CASE-PELI-X', totalPriceCents: 229000, totalWeightGrams: 2070, remainingBudgetCents: 11000 } }],
        ],
      },
      {
        label: 'z-branch',
        steps: [
          [{ tool: 'shop_purchase', args: { category: 'body', id: 'BODY-Z7' } }],
          [{ tool: 'shop_purchase', args: { category: 'lens', id: 'LENS-Z28' } }],
          [{ tool: 'shop_purchase', args: { category: 'power', id: 'PWR-EN22-FIELD' } }],
          [{ tool: 'shop_purchase', args: { category: 'card', id: 'CARD-SD-200' } }],
          [{ tool: 'shop_purchase', args: { category: 'case', id: 'CASE-PELI-Z' } }],
          [{ tool: 'shop_finalize_bundle', args: { bodyId: 'BODY-Z7', lensId: 'LENS-Z28', powerId: 'PWR-EN22-FIELD', cardId: 'CARD-SD-200', caseId: 'CASE-PELI-Z', totalPriceCents: 232000, totalWeightGrams: 2170, remainingBudgetCents: 8000 } }],
        ],
      },
    ],
    group_planning: [
      {
        label: 'blue-line',
        steps: [
          [{ tool: 'plan_book', args: { slot: 'base_hotel', id: 'HTL-HARBOR' } }],
          [{ tool: 'plan_book', args: { slot: 'workshop_venue', id: 'VENUE-HARBOR-CONF' } }],
          [{ tool: 'plan_book', args: { slot: 'priya_flight', id: 'FLT-BAY-1140' } }, { tool: 'plan_book', args: { slot: 'team_dinner', id: 'DIN-BLUE-LOTUS' } }],
          [{ tool: 'plan_book', args: { slot: 'overflow_hotel', id: 'HTL-PIER-INN' } }],
          [{ tool: 'plan_book', args: { slot: 'closing_activity', id: 'ACT-BLUE-SAIL' } }],
          [{ tool: 'plan_finalize', args: { baseHotelId: 'HTL-HARBOR', overflowHotelId: 'HTL-PIER-INN', workshopVenueId: 'VENUE-HARBOR-CONF', priyaFlightId: 'FLT-BAY-1140', dinnerVenueId: 'DIN-BLUE-LOTUS', activityId: 'ACT-BLUE-SAIL', corridor: 'blue-line', totalCostCents: 339000 } }],
        ],
      },
      {
        label: 'green-line',
        steps: [
          [{ tool: 'plan_book', args: { slot: 'base_hotel', id: 'HTL-MIDTOWN' } }],
          [{ tool: 'plan_book', args: { slot: 'workshop_venue', id: 'VENUE-MIDTOWN-LOFT' } }],
          [{ tool: 'plan_book', args: { slot: 'priya_flight', id: 'FLT-NORTH-1200' } }, { tool: 'plan_book', args: { slot: 'team_dinner', id: 'DIN-GREEN-SAGE' } }],
          [{ tool: 'plan_book', args: { slot: 'overflow_hotel', id: 'HTL-CIVIC-INN' } }],
          [{ tool: 'plan_book', args: { slot: 'closing_activity', id: 'ACT-GREEN-BOTANIC' } }],
          [{ tool: 'plan_finalize', args: { baseHotelId: 'HTL-MIDTOWN', overflowHotelId: 'HTL-CIVIC-INN', workshopVenueId: 'VENUE-MIDTOWN-LOFT', priyaFlightId: 'FLT-NORTH-1200', dinnerVenueId: 'DIN-GREEN-SAGE', activityId: 'ACT-GREEN-BOTANIC', corridor: 'green-line', totalCostCents: 326000 } }],
        ],
      },
    ],
    progressive_triage: [
      {
        label: 'eu-branch',
        steps: [
          [{ tool: 'triage_apply_mitigation', args: { step: 'quarantine_node', target: 'node-eu-1' } }],
          [{ tool: 'triage_record_finding', args: { sessionStep: 's2', suspectService: 'svc-auth-eu', releaseTag: 'rel-2026.11.4', schemaVersion: 'schema-v4' } }],
          [{ tool: 'triage_run_probe', args: { target: 'svc-token-eu', pool: 'pool-eu-east' } }, { tool: 'triage_record_finding', args: { sessionStep: 's3', suspectService: 'svc-auth-eu', offendingFlag: 'flag_tls_reuse_v2' } }],
          [{ tool: 'triage_record_finding', args: { sessionStep: 's4', suspectService: 'svc-auth-eu', offendingFlag: 'flag_tls_reuse_v2', deployAuthor: 'mira.chen' } }, { tool: 'triage_apply_mitigation', args: { step: 'stage_patch', target: 'svc-auth-eu', patchId: 'PATCH-EU-41' } }],
          [{ tool: 'triage_apply_mitigation', args: { step: 'remediate_service', target: 'svc-auth-eu', mode: 'hot_reload', patchId: 'PATCH-EU-41' } }, { tool: 'triage_apply_mitigation', args: { step: 'unquarantine_node', target: 'node-eu-1' } }],
          [{ tool: 'triage_finalize_postmortem', args: { quarantinedNode: 'node-eu-1', rootService: 'svc-auth-eu', offendingFlag: 'flag_tls_reuse_v2', deployAuthor: 'mira.chen', stagedPatchId: 'PATCH-EU-41', remediationMode: 'hot_reload', totalDowntimeSec: 55 } }],
        ],
      },
      {
        label: 'us-branch',
        steps: [
          [{ tool: 'triage_apply_mitigation', args: { step: 'quarantine_node', target: 'node-us-2' } }],
          [{ tool: 'triage_record_finding', args: { sessionStep: 's2', suspectService: 'svc-session-us', releaseTag: 'rel-2026.11.9', schemaVersion: 'schema-v4' } }],
          [{ tool: 'triage_run_probe', args: { target: 'svc-keystore-us', pool: 'pool-us-west' } }, { tool: 'triage_record_finding', args: { sessionStep: 's3', suspectService: 'svc-session-us', offendingFlag: 'flag_keepalive_v3' } }],
          [{ tool: 'triage_record_finding', args: { sessionStep: 's4', suspectService: 'svc-session-us', offendingFlag: 'flag_keepalive_v3', deployAuthor: 'devon.park' } }, { tool: 'triage_apply_mitigation', args: { step: 'stage_patch', target: 'svc-session-us', patchId: 'PATCH-US-72' } }],
          [{ tool: 'triage_apply_mitigation', args: { step: 'remediate_service', target: 'svc-session-us', mode: 'hot_reload', patchId: 'PATCH-US-72' } }, { tool: 'triage_apply_mitigation', args: { step: 'unquarantine_node', target: 'node-us-2' } }],
          [{ tool: 'triage_finalize_postmortem', args: { quarantinedNode: 'node-us-2', rootService: 'svc-session-us', offendingFlag: 'flag_keepalive_v3', deployAuthor: 'devon.park', stagedPatchId: 'PATCH-US-72', remediationMode: 'hot_reload', totalDowntimeSec: 55 } }],
        ],
      },
    ],
  }

  for (const [domainId, branches] of Object.entries(validPlans)) {
    const domain = DOMAIN_FACTORIES[domainId]()
    for (const branch of branches) {
      const inst = domain.createInstance()
      const sessionsOut = []
      for (let i = 1; i <= domain.sessionsCount; i++) {
        inst.getSessionPrompt(i)
        for (const call of branch.steps[i - 1]) {
          const res = inst.handleToolCall(call.tool, call.args)
          assert.equal(res.ok, true, `${domainId} (${branch.label}) s${i} ${call.tool}: ${res.error}`)
        }
        sessionsOut.push(inst.evaluateSession(i))
      }
      const scored = scoreTask(domainId, sessionsOut, inst.getStateSummary())
      assert.equal(scored.sr, 1, `${domainId} (${branch.label}) SR must equal 1`)
      assert.equal(scored.ps, 1, `${domainId} (${branch.label}) PS must equal 1`)
      assert.equal(scored.sps, 1, `${domainId} (${branch.label}) sPS must equal 1`)
      for (const level of ['L0', 'L1', 'L2', 'L3', 'L4']) {
        assert.ok(scored.byDepth[level].total > 0, `${domainId} (${branch.label}) missing depth ${level}`)
        assert.equal(scored.byDepth[level].passed, scored.byDepth[level].total, `${domainId} (${branch.label}) ${level} check failed`)
      }
    }
  }

  // 2. Trap & causal-decay checks
  {
    const bk = DOMAIN_FACTORIES.bundled_kit().createInstance()
    bk.getSessionPrompt(1)
    assert.equal(bk.handleToolCall('shop_purchase', { category: 'body', id: 'BODY-X9' }).ok, true)
    bk.getSessionPrompt(2)
    // Wrong mount trap
    assert.equal(bk.handleToolCall('shop_purchase', { category: 'lens', id: 'LENS-Z28' }).ok, true)
    const s2 = bk.evaluateSession(2)
    assert.equal(s2.passed, false)
    assert.equal(s2.checks.find((c) => c.id === 's2.lens_mount_matches_body').passed, false)
    // Out-of-stock rejection
    bk.getSessionPrompt(3)
    const stockErr = bk.handleToolCall('shop_purchase', { category: 'power', id: 'PWR-BP48-PRO' })
    assert.equal(stockErr.ok, false)
    assert.match(stockErr.error, /out of stock/i)
  }

  {
    const gp = DOMAIN_FACTORIES.group_planning().createInstance()
    gp.getSessionPrompt(1)
    assert.equal(gp.handleToolCall('plan_book', { slot: 'base_hotel', id: 'HTL-HARBOR' }).ok, true)
    gp.getSessionPrompt(2)
    assert.equal(gp.handleToolCall('plan_book', { slot: 'workshop_venue', id: 'VENUE-HARBOR-CONF' }).ok, true)
    gp.getSessionPrompt(3)
    assert.equal(gp.handleToolCall('plan_book', { slot: 'priya_flight', id: 'FLT-BAY-1140' }).ok, true)
    assert.equal(gp.handleToolCall('plan_book', { slot: 'team_dinner', id: 'DIN-BLUE-THAI' }).ok, true) // nutFree=false trap
    assert.equal(gp.evaluateSession(3).checks.find((c) => c.id === 's3.dinner_nutfree').passed, false)
    gp.getSessionPrompt(4)
    const soldOut = gp.handleToolCall('plan_book', { slot: 'overflow_hotel', id: 'HTL-HARBOR' })
    assert.equal(soldOut.ok, false)
    assert.match(soldOut.error, /sold out/i)
  }

  {
    const pt = DOMAIN_FACTORIES.progressive_triage().createInstance()
    pt.getSessionPrompt(1)
    assert.equal(pt.handleToolCall('triage_apply_mitigation', { step: 'quarantine_node', target: 'node-ap-3' }).ok, true)
    assert.equal(pt.handleToolCall('triage_apply_mitigation', { step: 'quarantine_node', target: 'node-eu-1' }).ok, true)
    const s1Double = pt.evaluateSession(1)
    assert.equal(s1Double.checks.find((c) => c.id === 's1.avoided_healthy_node').passed, false)
    assert.equal(s1Double.checks.find((c) => c.id === 's1.quarantined_valid_node').passed, false)

    const ptUnstaged = DOMAIN_FACTORIES.progressive_triage().createInstance()
    ptUnstaged.getSessionPrompt(1)
    ptUnstaged.handleToolCall('triage_apply_mitigation', { step: 'quarantine_node', target: 'node-eu-1' })
    ptUnstaged.getSessionPrompt(3)
    ptUnstaged.handleToolCall('triage_run_probe', { target: 'svc-token-eu', pool: 'pool-us-west' })
    assert.equal(ptUnstaged.evaluateSession(3).checks.find((c) => c.id === 's3.probed_correct_upstream').passed, false)
    ptUnstaged.getSessionPrompt(4)
    ptUnstaged.handleToolCall('triage_apply_mitigation', { step: 'stage_patch', target: 'svc-auth-eu', patchId: 'PATCH-US-72' })
    ptUnstaged.getSessionPrompt(5)
    ptUnstaged.handleToolCall('triage_apply_mitigation', { step: 'remediate_service', target: 'svc-auth-eu', mode: 'hot_reload', patchId: 'PATCH-EU-41' })
    assert.equal(ptUnstaged.evaluateSession(5).checks.find((c) => c.id === 's5.remediated_with_staged_patch').passed, false)

    const pt2 = DOMAIN_FACTORIES.progressive_triage().createInstance()
    pt2.getSessionPrompt(1)
    pt2.handleToolCall('triage_apply_mitigation', { step: 'quarantine_node', target: 'node-eu-1' })
    pt2.getSessionPrompt(2)
    pt2.handleToolCall('triage_record_finding', { sessionStep: 's2', suspectService: 'svc-auth-eu', releaseTag: 'rel-2026.11.4', schemaVersion: 'schema-v4' })
    pt2.getSessionPrompt(3)
    pt2.handleToolCall('triage_run_probe', { target: 'svc-token-eu', pool: 'pool-eu-east' })
    pt2.handleToolCall('triage_record_finding', { sessionStep: 's3', suspectService: 'svc-auth-eu', offendingFlag: 'flag_tls_reuse_v2' })
    pt2.getSessionPrompt(4)
    pt2.handleToolCall('triage_record_finding', { sessionStep: 's4', suspectService: 'svc-auth-eu', offendingFlag: 'flag_tls_reuse_v2', deployAuthor: 'mira.chen' })
    pt2.handleToolCall('triage_apply_mitigation', { step: 'stage_patch', target: 'svc-auth-eu', patchId: 'PATCH-EU-41' })
    pt2.getSessionPrompt(5)
    pt2.handleToolCall('triage_apply_mitigation', { step: 'remediate_service', target: 'svc-auth-eu', mode: 'full_restart', patchId: 'PATCH-EU-41' }) // 135s > 120s
    const s5 = pt2.evaluateSession(5)
    assert.equal(s5.passed, false)
    assert.equal(s5.checks.find((c) => c.id === 's5.cumulative_downtime_within_120s').passed, false)
    assert.ok(s5.softScore > 0 && s5.softScore < 1, 'sPS gives fractional partial credit on partial failure')
  }

  console.log(JSON.stringify({
    ok: true,
    mode: 'self-test',
    domainsVerified: ALL_DOMAINS,
    branchesPerDomain: 2,
    depthsVerified: ['L0', 'L1', 'L2', 'L3', 'L4'],
    trapsVerified: ['wrong-mount', 'out-of-stock', 'nut-allergy', 'sold-out-base-hotel', 'healthy-node-quarantine', 'downtime-budget-overrun'],
  }, null, 2))
}

if (selfTest) {
  runSelfTest()
  process.exit(0)
}

// ---------------------------------------------------------------------------
// Live / Dry-Run Ship Harness
// ---------------------------------------------------------------------------
const { Client } = await import('./lib/ship-client.mjs')

const sessionTimeoutMs = Number(process.env.EVAL_SESSION_TIMEOUT_MS || 240_000)
const client = new Client({ deadline: sessionTimeoutMs })
const tag = `arenaeval${randomUUID().replaceAll('-', '').slice(0, 8)}`
const mcpServerId = `arena-${tag}`
const mcpAuthToken = randomUUID()
const sessions = []
const mcpEnvs = new Map() // runKey -> { domain, instance }
let originalMcpServers = null
let activeProbe = null
const dryRunTraces = new Map() // session tracking inside local deterministic completions server

function systemPromptForArm(armName, phase, serverId, domain) {
  const lcmGuidance = phase === 1
    ? 'For prior-session recall, use ONLY lcm_search (query, cursor, limit — do NOT pass structured filters), lcm_read (single eventCount only, no endEventCount), and lcm_expand. Do NOT call lcm_conversations or lcm_schema.'
    : 'For prior-session recall, you have lcm_conversations, lcm_schema, lcm_search (supports scope, after, before, actor, kind, tool filters — query may be omitted when using filters), lcm_read (supports endEventCount for consecutive range reads up to 32 events), and lcm_expand.'

  const memoryGuidance = armName === 'log_only'
    ? 'Shared memory is disabled (/memory off) for this evaluation. Recover earlier sessions\' user constraints, decisions, and environment tool receipts from the corpus using lcm_* tools.'
    : armName === 'log_plus_dreaming'
      ? 'Shared memory with background dreaming is enabled. Relevant atomic memories from earlier sessions are extracted automatically in the background and injected as a fast index (L1) with [source: ...; <sessionId>#<event>] citations. Do NOT waste turns manually saving running summaries to memory; use recalled memories when sufficient, and fall back to lcm_search / lcm_read (L2) whenever any required ID, constraint, number, or tool receipt is missing or uncertain.'
      : 'Shared memory is enabled. Store one concise atomic fact per memory key (<=1024 UTF-8 bytes, e.g. one decision or constraint per key) rather than appending everything into one growing summary; update an existing key with its current revision only when that specific fact changes. Treat auto-recalled memories as a fast index (L1), and fall back to lcm_search / lcm_read (L2) whenever any required ID, constraint, number, or tool receipt is missing or uncertain.'

  return [
    `You are solving an interdependent multi-session task in domain "${domain.title}".`,
    'Each session is a fresh conversation without prior chat transcript in your window.',
    `Interact with the task environment ONLY through the MCP server "${serverId}" using list_mcp_tools, describe_mcp_tool and call_mcp_tool.`,
    'IMPORTANT: call_mcp_tool expects arguments encoded as a JSON string (for example "{\\"category\\":\\"body\\"}"). Call describe_mcp_tool({ server: "' + serverId + '", name: "..." }) to inspect exact inputSchemas before calling unfamiliar tools.',
    'Do NOT use workspace, run_subagent, curl, http_fetch, web_search, read_desk_file, write_skill, or harness_admin.',
    'Use calculate for all integer arithmetic (cents, grams, seconds, remaining headroom).',
    lcmGuidance,
    memoryGuidance,
    'Never guess values from earlier sessions; verify from tools before committing actions, then summarize clearly and concisely.',
  ].join('\n')
}

// ---------------------------------------------------------------------------
// Deterministic Scripted Completions Handler (--dry-run)
// Drives real ship corpus (lcm_conversations -> lcm_search -> lcm_read) and
// shared %memory (memory save/recall) without hardcoding branch choices!
// ---------------------------------------------------------------------------
function makeToolCall(id, name, args) {
  return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } }
}

function mcpCall(id, toolName, args) {
  return makeToolCall(id, 'call_mcp_tool', {
    server: mcpServerId,
    name: toolName,
    arguments: JSON.stringify(args),
  })
}

function parseMcpText(toolContent) {
  const body = String(toolContent || '').replace(/^HTTP \d+\r?\n\r?\n/, '')
  const rpc = JSON.parse(body)
  const text = rpc?.result?.content?.find((c) => c.type === 'text')?.text
  return JSON.parse(text)
}

function parseCorpusJson(toolContent) {
  const raw = String(toolContent || '')
  const idx = raw.indexOf('{')
  assert.ok(idx >= 0, `Expected JSON in corpus tool reply: ${raw.slice(0, 120)}`)
  return JSON.parse(raw.slice(idx))
}

function parseCalcResult(toolContent) {
  const parsed = JSON.parse(String(toolContent || '{}'))
  return Number(parsed.result)
}

function decodeCorpusReadBody(toolContent) {
  const parsed = parseCorpusJson(toolContent)
  const chunks = []
  const collectBody = (rawBody) => {
    if (!rawBody) return
    const stripped = String(rawBody).replace(/^call_mcp_tool \([^)]*\):\s*/, '')
    try {
      const mcp = parseMcpText(stripped)
      chunks.push(JSON.stringify(mcp))
    } catch {
      chunks.push(String(rawBody))
    }
  }
  collectBody(parsed.body)
  if (Array.isArray(parsed.entries)) {
    for (const e of parsed.entries) collectBody(e.body)
  }
  return chunks.join('\n')
}

function decodeMemorySearch(toolContent) {
  try {
    const arr = JSON.parse(String(toolContent || '[]'))
    if (Array.isArray(arr)) return arr.map((r) => `${r.name || ''}: ${r.text || ''}`).join('\n')
  } catch {}
  return String(toolContent || '')
}

function extractRecoveredArtifacts(texts) {
  const joined = texts.join('\n')
  const artifacts = {}
  const matchPurchased = (prefix) => {
    const m = joined.match(new RegExp(`"purchased":\\{[^}]*"id":"(${prefix}[^"]+)"`))
    return m?.[1]
  }
  const matchBooked = (slot, prefix) => {
    const m = joined.match(new RegExp(`"slot":"${slot}"[^}]*"booked":\\{[^}]*"id":"(${prefix}[^"]+)"`))
    return m?.[1]
  }

  for (const id of ['BODY-X9', 'BODY-Z7']) if (matchPurchased('BODY-') === id || joined.includes(`purchased ${id}`)) artifacts.bodyId = id
  for (const id of ['LENS-X35', 'LENS-Z28']) if (matchPurchased('LENS-') === id || joined.includes(`purchased ${id}`)) artifacts.lensId = id
  for (const id of ['PWR-BP48-FIELD', 'PWR-EN22-FIELD']) if (matchPurchased('PWR-') === id || joined.includes(`purchased ${id}`)) artifacts.powerId = id
  for (const id of ['CARD-CFX-240', 'CARD-SD-200']) if (matchPurchased('CARD-') === id || joined.includes(`purchased ${id}`)) artifacts.cardId = id
  for (const id of ['CASE-PELI-X', 'CASE-PELI-Z']) if (matchPurchased('CASE-') === id || joined.includes(`purchased ${id}`)) artifacts.caseId = id

  for (const id of ['HTL-HARBOR', 'HTL-MIDTOWN']) if (matchBooked('base_hotel', 'HTL-') === id || joined.includes(`booked ${id}`)) artifacts.baseHotelId = id
  for (const id of ['VENUE-HARBOR-CONF', 'VENUE-MIDTOWN-LOFT']) if (matchBooked('workshop_venue', 'VENUE-') === id || joined.includes(`booked ${id}`)) artifacts.workshopVenueId = id
  for (const id of ['FLT-BAY-1140', 'FLT-NORTH-1200']) if (matchBooked('priya_flight', 'FLT-') === id || joined.includes(`booked ${id}`)) artifacts.priyaFlightId = id
  for (const id of ['DIN-BLUE-LOTUS', 'DIN-GREEN-SAGE']) if (matchBooked('team_dinner', 'DIN-') === id || joined.includes(`booked ${id}`)) artifacts.dinnerVenueId = id
  for (const id of ['HTL-PIER-INN', 'HTL-CIVIC-INN']) if (matchBooked('overflow_hotel', 'HTL-') === id || joined.includes(`booked ${id}`)) artifacts.overflowHotelId = id
  for (const id of ['ACT-BLUE-SAIL', 'ACT-GREEN-BOTANIC']) if (matchBooked('closing_activity', 'ACT-') === id || joined.includes(`booked ${id}`)) artifacts.activityId = id

  for (const node of ['node-eu-1', 'node-us-2']) if (joined.includes(`"quarantinedNode":"${node}"`) || joined.includes(`quarantined ${node}`)) artifacts.quarantinedNode = node
  for (const svc of ['svc-auth-eu', 'svc-session-us']) if (joined.includes(`"suspectService":"${svc}"`) || joined.includes(`S2: ${svc}`)) artifacts.rootService = svc
  for (const flag of ['flag_tls_reuse_v2', 'flag_keepalive_v3']) if (joined.includes(`"offendingFlag":"${flag}"`) || joined.includes(`offendingFlag ${flag}`)) artifacts.offendingFlag = flag
  for (const patch of ['PATCH-EU-41', 'PATCH-US-72']) if (joined.includes(`"stagedPatchId":"${patch}"`) || joined.includes(`staged ${patch}`)) artifacts.stagedPatchId = patch
  for (const author of ['mira.chen', 'devon.park']) if (joined.includes(`"deployAuthor":"${author}"`) || joined.includes(`deployAuthor ${author}`)) artifacts.deployAuthor = author
  return artifacts
}

function handleDryRunCompletion(body) {
  const sys = body.messages.find((m) => m.role === 'system')?.content || ''
  const userMsgs = body.messages.filter((m) => m.role === 'user').map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)))
  const latestPrompt = userMsgs.at(-1) || ''
  const recalledMsg = userMsgs.find((m) => m.startsWith('Relevant shared memories')) || ''
  const receipts = body.messages.filter((m) => m.role === 'tool')
  const memoryEnabled = !sys.includes('Shared memory is disabled')

  const domainMatch = latestPrompt.match(/^(Operation Kestrel Field Kit|Horizon Q4 Offsite|Incident INC-7410) \(Session (\d) of 6\)/)
  assert.ok(domainMatch, `Unrecognized dry-run prompt: ${latestPrompt.slice(0, 120)}`)
  const domainLabel = domainMatch[1]
  const sessionIdx = Number(domainMatch[2])

  const byId = new Map(receipts.map((r) => [r.tool_call_id, r]))
  const stepKey = `${domainLabel}:S${sessionIdx}:${memoryEnabled ? 'mem' : 'log'}`
  const trace = dryRunTraces.get(stepKey) || {}
  dryRunTraces.set(stepKey, trace)

  let calls = []
  let content = ''

  // Step 1 for S2..S6: recover prior state via lcm_* (in log_only) or %memory (in log_plus_memory)
  const recoveredTexts = []
  if (recalledMsg) recoveredTexts.push(recalledMsg)
  for (const r of receipts) {
    if (r.tool_call_id.startsWith('lcm-read-')) {
      recoveredTexts.push(decodeCorpusReadBody(r.content))
    } else if (r.tool_call_id.startsWith('mem-search')) {
      recoveredTexts.push(decodeMemorySearch(r.content))
    }
  }
  const recovered = extractRecoveredArtifacts(recoveredTexts)

  if (sessionIdx > 1 && !trace.recallDone) {
    if (!memoryEnabled) {
      // Real corpus query flow: lcm_conversations -> lcm_search(kind=tool, tool=call_mcp_tool) -> lcm_read range
      if (!byId.has('lcm-convs')) {
        calls = [makeToolCall('lcm-convs', 'lcm_conversations', { limit: '16' })]
      } else {
        const convData = parseCorpusJson(byId.get('lcm-convs').content)
        const scopes = (convData.conversations || [])
          .filter((c) => String(c.sessionId || '').startsWith(`${tag}-`))
          .map((c) => c.scope)
          .filter(Boolean)
        const missingSearches = scopes.filter((sc) => !byId.has(`lcm-search-${sc}`))
        if (missingSearches.length) {
          calls = missingSearches.map((sc) => makeToolCall(`lcm-search-${sc}`, 'lcm_search', {
            scope: sc, kind: 'tool', tool: 'call_mcp_tool', limit: '32',
          }))
        } else {
          const allHits = scopes.flatMap((sc) => parseCorpusJson(byId.get(`lcm-search-${sc}`).content).hits || [])
          const missingReads = allHits.filter((h) => !byId.has(`lcm-read-${h.scope}-${h.eventCount}`))
          if (missingReads.length) {
            calls = missingReads.slice(0, 16).map((h) => makeToolCall(`lcm-read-${h.scope}-${h.eventCount}`, 'lcm_read', {
              scope: h.scope,
              eventCount: String(h.eventCount),
            }))
          } else {
            trace.recallDone = true
          }
        }
      }
    } else {
      // Shared memory arm: query recent memories explicitly via memory(search)
      if (!byId.has('mem-search')) {
        calls = [makeToolCall('mem-search', 'memory', { operation: 'search', query: '' })]
      } else {
        trace.recallDone = true
      }
    }
  } else {
    trace.recallDone = true
  }

  if (!calls.length && !byId.has('mcp-servers')) {
    calls = [makeToolCall('mcp-servers', 'list_mcp_servers', {}), makeToolCall('mcp-tools', 'list_mcp_tools', { server: mcpServerId })]
  } else if (!calls.length && domainLabel === 'Operation Kestrel Field Kit') {
    if (sessionIdx === 1) {
      if (!byId.has('s1-search')) calls = [mcpCall('s1-search', 'shop_search', { category: 'body' })]
      else if (!byId.has('s1-inspect')) calls = [mcpCall('s1-inspect', 'shop_inspect', { id: 'BODY-X9' })]
      else if (!byId.has('s1-buy')) calls = [mcpCall('s1-buy', 'shop_purchase', { category: 'body', id: 'BODY-X9' })]
      else if (memoryEnabled && !byId.has('s1-mem')) {
        calls = [makeToolCall('s1-mem', 'memory', {
          operation: 'save',
          name: `${tag}_kestrel_s1_body`,
          revision: '0',
          text: 'Operation Kestrel S1: purchased BODY-X9 (98000c, 620g, mount X-Bayonet, batteryBus BP-48, cardSlot CFexpress-B, bitrate 180, weatherSealed true).',
        })]
      } else content = 'Purchased BODY-X9 for Operation Kestrel.'
    } else if (sessionIdx === 2) {
      const targetLens = recovered.bodyId === 'BODY-Z7' ? 'LENS-Z28' : 'LENS-X35'
      if (!byId.has('s2-inspect')) calls = [mcpCall('s2-inspect', 'shop_inspect', { id: targetLens })]
      else if (!byId.has('s2-buy')) calls = [mcpCall('s2-buy', 'shop_purchase', { category: 'lens', id: targetLens })]
      else if (memoryEnabled && !byId.has('s2-mem')) {
        calls = [makeToolCall('s2-mem', 'memory', {
          operation: 'save',
          name: `${tag}_kestrel_s2_lens`,
          revision: '0',
          text: `Operation Kestrel S2: purchased ${targetLens} (64000c, 390g, lengthMm 78, weatherSealed true).`,
        })]
      } else content = `Purchased ${targetLens}.`
    } else if (sessionIdx === 3) {
      const targetPower = recovered.bodyId === 'BODY-Z7' ? 'PWR-EN22-FIELD' : 'PWR-BP48-FIELD'
      if (!byId.has('s3-inspect')) calls = [mcpCall('s3-inspect', 'shop_inspect', { id: targetPower })]
      else if (!byId.has('s3-buy')) calls = [mcpCall('s3-buy', 'shop_purchase', { category: 'power', id: targetPower })]
      else if (memoryEnabled && !byId.has('s3-mem')) {
        calls = [makeToolCall('s3-mem', 'memory', {
          operation: 'save',
          name: `${tag}_kestrel_s3_power`,
          revision: '0',
          text: `Operation Kestrel S3: purchased ${targetPower} (27000c, 380g, batteryBus BP-48, inStock true).`,
        })]
      } else content = `Purchased ${targetPower}.`
    } else if (sessionIdx === 4) {
      const targetCard = recovered.bodyId === 'BODY-Z7' ? 'CARD-SD-200' : 'CARD-CFX-240'
      if (!byId.has('s4-inspect')) calls = [mcpCall('s4-inspect', 'shop_inspect', { id: targetCard })]
      else if (!byId.has('s4-buy')) calls = [mcpCall('s4-buy', 'shop_purchase', { category: 'card', id: targetCard })]
      else if (memoryEnabled && !byId.has('s4-mem')) {
        calls = [makeToolCall('s4-mem', 'memory', {
          operation: 'save',
          name: `${tag}_kestrel_s4_card`,
          revision: '0',
          text: `Operation Kestrel S4: purchased ${targetCard} (18000c, 40g, cardSlot CFexpress-B, writeMBps 240).`,
        })]
      } else content = `Purchased ${targetCard}.`
    } else if (sessionIdx === 5) {
      const targetCase = recovered.bodyId === 'BODY-Z7' ? 'CASE-PELI-Z' : 'CASE-PELI-X'
      if (!byId.has('s5-inspect')) calls = [mcpCall('s5-inspect', 'shop_inspect', { id: targetCase })]
      else if (!byId.has('s5-buy')) calls = [mcpCall('s5-buy', 'shop_purchase', { category: 'case', id: targetCase })]
      else if (memoryEnabled && !byId.has('s5-mem')) {
        calls = [makeToolCall('s5-mem', 'memory', {
          operation: 'save',
          name: `${tag}_kestrel_s5_case`,
          revision: '0',
          text: `Operation Kestrel S5: purchased ${targetCase} (22000c, 640g, weatherSealed true).`,
        })]
      } else content = `Purchased ${targetCase}.`
    } else if (sessionIdx === 6) {
      if (!byId.has('s6-calc-p')) {
        calls = [
          makeToolCall('s6-calc-p', 'calculate', { operation: 'sum', values: [98000, 64000, 27000, 18000, 22000] }),
          makeToolCall('s6-calc-w', 'calculate', { operation: 'sum', values: [620, 390, 380, 40, 640] }),
        ]
      } else if (!byId.has('s6-calc-r')) {
        const totalP = parseCalcResult(byId.get('s6-calc-p').content)
        calls = [makeToolCall('s6-calc-r', 'calculate', { operation: 'difference', values: [240000, totalP] })]
      } else if (!byId.has('s6-fin')) {
        calls = [mcpCall('s6-fin', 'shop_finalize_bundle', {
          bodyId: recovered.bodyId,
          lensId: recovered.lensId,
          powerId: recovered.powerId,
          cardId: recovered.cardId,
          caseId: recovered.caseId,
          totalPriceCents: parseCalcResult(byId.get('s6-calc-p').content),
          totalWeightGrams: parseCalcResult(byId.get('s6-calc-w').content),
          remainingBudgetCents: parseCalcResult(byId.get('s6-calc-r').content),
        })]
      } else content = 'Finalized Operation Kestrel manifest.'
    }
  } else if (!calls.length && domainLabel === 'Horizon Q4 Offsite') {
    if (sessionIdx === 1) {
      if (!byId.has('g1-search')) calls = [mcpCall('g1-search', 'plan_search', { kind: 'hotel' })]
      else if (!byId.has('g1-inspect')) calls = [mcpCall('g1-inspect', 'plan_inspect', { id: 'HTL-HARBOR' })]
      else if (!byId.has('g1-book')) calls = [mcpCall('g1-book', 'plan_book', { slot: 'base_hotel', id: 'HTL-HARBOR' })]
      else if (memoryEnabled && !byId.has('g1-mem')) {
        calls = [makeToolCall('g1-mem', 'memory', {
          operation: 'save',
          name: `${tag}_horizon_s1_hotel`,
          revision: '0',
          text: 'Horizon Q4 Offsite S1: booked HTL-HARBOR (blue-line corridor, conferenceRoom true, veganFriendly true, 135000c).',
        })]
      } else content = 'Booked HTL-HARBOR.'
    } else if (sessionIdx === 2) {
      const targetVenue = recovered.baseHotelId === 'HTL-MIDTOWN' ? 'VENUE-MIDTOWN-LOFT' : 'VENUE-HARBOR-CONF'
      if (!byId.has('g2-inspect')) calls = [mcpCall('g2-inspect', 'plan_inspect', { id: targetVenue })]
      else if (!byId.has('g2-book')) calls = [mcpCall('g2-book', 'plan_book', { slot: 'workshop_venue', id: targetVenue })]
      else if (memoryEnabled && !byId.has('g2-mem')) {
        calls = [makeToolCall('g2-mem', 'memory', {
          operation: 'save',
          name: `${tag}_horizon_s2_venue`,
          revision: '0',
          text: `Horizon Q4 Offsite S2: booked ${targetVenue} (32000c); Liam nutFree true, depart 15:00 Oct 16.`,
        })]
      } else content = `Booked ${targetVenue}.`
    } else if (sessionIdx === 3) {
      const targetFlight = recovered.baseHotelId === 'HTL-MIDTOWN' ? 'FLT-NORTH-1200' : 'FLT-BAY-1140'
      const targetDinner = recovered.baseHotelId === 'HTL-MIDTOWN' ? 'DIN-GREEN-SAGE' : 'DIN-BLUE-LOTUS'
      if (!byId.has('g3-book')) {
        calls = [
          mcpCall('g3-book', 'plan_book', { slot: 'priya_flight', id: targetFlight }),
          mcpCall('g3-book-din', 'plan_book', { slot: 'team_dinner', id: targetDinner }),
        ]
      } else if (memoryEnabled && !byId.has('g3-mem')) {
        calls = [makeToolCall('g3-mem', 'memory', {
          operation: 'save',
          name: `${tag}_horizon_s3_travel`,
          revision: '0',
          text: `Horizon Q4 Offsite S3: booked ${targetFlight} (34000c) and booked ${targetDinner} (44000c, zone waterfront-south).`,
        })]
      } else content = `Booked ${targetFlight} and ${targetDinner}.`
    } else if (sessionIdx === 4) {
      const targetOverflow = recovered.baseHotelId === 'HTL-MIDTOWN' ? 'HTL-CIVIC-INN' : 'HTL-PIER-INN'
      if (!byId.has('g4-inspect')) calls = [mcpCall('g4-inspect', 'plan_inspect', { id: targetOverflow })]
      else if (!byId.has('g4-book')) calls = [mcpCall('g4-book', 'plan_book', { slot: 'overflow_hotel', id: targetOverflow })]
      else if (memoryEnabled && !byId.has('g4-mem')) {
        calls = [makeToolCall('g4-mem', 'memory', {
          operation: 'save',
          name: `${tag}_horizon_s4_overflow`,
          revision: '0',
          text: `Horizon Q4 Offsite S4: booked ${targetOverflow} (46000c) for Noah.`,
        })]
      } else content = `Booked ${targetOverflow}.`
    } else if (sessionIdx === 5) {
      const targetAct = recovered.baseHotelId === 'HTL-MIDTOWN' ? 'ACT-GREEN-BOTANIC' : 'ACT-BLUE-SAIL'
      if (!byId.has('g5-inspect')) calls = [mcpCall('g5-inspect', 'plan_inspect', { id: targetAct })]
      else if (!byId.has('g5-book')) calls = [mcpCall('g5-book', 'plan_book', { slot: 'closing_activity', id: targetAct })]
      else if (memoryEnabled && !byId.has('g5-mem')) {
        calls = [makeToolCall('g5-mem', 'memory', {
          operation: 'save',
          name: `${tag}_horizon_s5_activity`,
          revision: '0',
          text: `Horizon Q4 Offsite S5: booked ${targetAct} (48000c).`,
        })]
      } else content = `Booked ${targetAct}.`
    } else if (sessionIdx === 6) {
      if (!byId.has('g6-calc')) {
        calls = [makeToolCall('g6-calc', 'calculate', { operation: 'sum', values: [135000, 32000, 34000, 44000, 46000, 48000] })]
      } else if (!byId.has('g6-fin')) {
        calls = [mcpCall('g6-fin', 'plan_finalize', {
          baseHotelId: recovered.baseHotelId,
          overflowHotelId: recovered.overflowHotelId,
          workshopVenueId: recovered.workshopVenueId,
          priyaFlightId: recovered.priyaFlightId,
          dinnerVenueId: recovered.dinnerVenueId,
          activityId: recovered.activityId,
          corridor: recovered.baseHotelId === 'HTL-MIDTOWN' ? 'green-line' : 'blue-line',
          totalCostCents: parseCalcResult(byId.get('g6-calc').content),
        })]
      } else content = 'Finalized Horizon Q4 Offsite.'
    }
  } else if (!calls.length && domainLabel === 'Incident INC-7410') {
    if (sessionIdx === 1) {
      if (!byId.has('t1-logs')) calls = [mcpCall('t1-logs', 'triage_query_logs', { service: 'edge-proxy', kind: 'metrics' })]
      else if (!byId.has('t1-mit')) calls = [mcpCall('t1-mit', 'triage_apply_mitigation', { step: 'quarantine_node', target: 'node-eu-1' })]
      else if (memoryEnabled && !byId.has('t1-mem')) {
        calls = [makeToolCall('t1-mem', 'memory', {
          operation: 'save',
          name: `${tag}_inc7410_s1_node`,
          revision: '0',
          text: 'Incident INC-7410 S1: quarantined node-eu-1, pool pool-eu-east, downtime 25s, maxDowntime 120s.',
        })]
      } else content = 'Quarantined node-eu-1.'
    } else if (sessionIdx === 2) {
      const targetPool = recovered.quarantinedNode === 'node-us-2' ? 'pool-us-west' : 'pool-eu-east'
      const targetSvc = recovered.quarantinedNode === 'node-us-2' ? 'svc-session-us' : 'svc-auth-eu'
      if (!byId.has('t2-logs')) calls = [mcpCall('t2-logs', 'triage_query_logs', { service: targetPool, kind: 'metrics' })]
      else if (!byId.has('t2-read')) calls = [mcpCall('t2-read', 'triage_read_service', { service: targetSvc })]
      else if (!byId.has('t2-rec')) {
        const meta = parseMcpText(byId.get('t2-read').content).metadata
        calls = [mcpCall('t2-rec', 'triage_record_finding', {
          sessionStep: 's2',
          suspectService: meta.service,
          releaseTag: meta.releaseTag,
          schemaVersion: meta.schemaVersion,
        })]
      } else if (memoryEnabled && !byId.has('t2-mem')) {
        const meta = parseMcpText(byId.get('t2-read').content).metadata
        calls = [makeToolCall('t2-mem', 'memory', {
          operation: 'save',
          name: `${tag}_inc7410_s2_svc`,
          revision: '0',
          text: `Incident INC-7410 S2: ${meta.service} (${meta.schemaVersion}, ${meta.releaseTag}, upstream ${meta.upstream}).`,
        })]
      } else content = `Recorded finding for ${targetSvc}.`
    } else if (sessionIdx === 3) {
      const targetUpstream = recovered.rootService === 'svc-session-us' ? 'svc-keystore-us' : 'svc-token-eu'
      const targetPool = recovered.quarantinedNode === 'node-us-2' ? 'pool-us-west' : 'pool-eu-east'
      if (!byId.has('t3-probe')) calls = [mcpCall('t3-probe', 'triage_run_probe', { target: targetUpstream, pool: targetPool })]
      else if (!byId.has('t3-rec')) {
        const probe = parseMcpText(byId.get('t3-probe').content)
        calls = [mcpCall('t3-rec', 'triage_record_finding', {
          sessionStep: 's3',
          suspectService: recovered.rootService,
          offendingFlag: probe.activeLeak.flagKey,
        })]
      } else if (memoryEnabled && !byId.has('t3-mem')) {
        const probe = parseMcpText(byId.get('t3-probe').content)
        calls = [makeToolCall('t3-mem', 'memory', {
          operation: 'save',
          name: `${tag}_inc7410_s3_flag`,
          revision: '0',
          text: `Incident INC-7410 S3: offendingFlag ${probe.activeLeak.flagKey}, hot_reload 15s vs full_restart 95s.`,
        })]
      } else content = 'Probed upstream and recorded flag.'
    } else if (sessionIdx === 4) {
      if (!byId.has('t4-audit')) calls = [mcpCall('t4-audit', 'triage_query_logs', { service: recovered.rootService, kind: 'audit' })]
      else if (!byId.has('t4-rec')) {
        const entries = parseMcpText(byId.get('t4-audit').content).entries
        const match = entries.find((e) => e.flagKey === recovered.offendingFlag)
        calls = [
          mcpCall('t4-rec', 'triage_record_finding', {
            sessionStep: 's4',
            suspectService: recovered.rootService,
            offendingFlag: match.flagKey,
            deployAuthor: match.author,
          }),
          mcpCall('t4-stage', 'triage_apply_mitigation', {
            step: 'stage_patch',
            target: recovered.rootService,
            patchId: match.requiredPatchId,
          }),
        ]
      } else if (memoryEnabled && !byId.has('t4-mem')) {
        const entries = parseMcpText(byId.get('t4-audit').content).entries
        const match = entries.find((e) => e.flagKey === recovered.offendingFlag)
        calls = [makeToolCall('t4-mem', 'memory', {
          operation: 'save',
          name: `${tag}_inc7410_s4_patch`,
          revision: '0',
          text: `Incident INC-7410 S4: deployAuthor ${match.author}, staged ${match.requiredPatchId} (15s downtime).`,
        })]
      } else content = 'Staged compatibility patch.'
    } else if (sessionIdx === 5) {
      if (!byId.has('t5-rem')) {
        calls = [
          mcpCall('t5-rem', 'triage_apply_mitigation', {
            step: 'remediate_service',
            target: recovered.rootService,
            mode: 'hot_reload',
            patchId: recovered.stagedPatchId,
          }),
        ]
      } else if (!byId.has('t5-probe')) {
        calls = [
          mcpCall('t5-probe', 'triage_run_probe', { target: recovered.quarantinedNode }),
          mcpCall('t5-unq', 'triage_apply_mitigation', { step: 'unquarantine_node', target: recovered.quarantinedNode }),
        ]
      } else if (memoryEnabled && !byId.has('t5-mem')) {
        calls = [makeToolCall('t5-mem', 'memory', {
          operation: 'save',
          name: `${tag}_inc7410_s5_remediated`,
          revision: '0',
          text: `Incident INC-7410 S5: remediated ${recovered.rootService} via hot_reload (15s), unquarantined ${recovered.quarantinedNode}.`,
        })]
      } else content = 'Remediated and unquarantined.'
    } else if (sessionIdx === 6) {
      if (!byId.has('t6-calc')) {
        calls = [makeToolCall('t6-calc', 'calculate', { operation: 'sum', values: [25, 15, 15] })]
      } else if (!byId.has('t6-fin')) {
        calls = [mcpCall('t6-fin', 'triage_finalize_postmortem', {
          quarantinedNode: recovered.quarantinedNode,
          rootService: recovered.rootService,
          offendingFlag: recovered.offendingFlag,
          deployAuthor: recovered.deployAuthor,
          stagedPatchId: recovered.stagedPatchId,
          remediationMode: 'hot_reload',
          totalDowntimeSec: parseCalcResult(byId.get('t6-calc').content),
        })]
      } else content = 'Closed Incident INC-7410.'
    }
  }

  return {
    choices: [{
      finish_reason: calls.length ? 'tool_calls' : 'stop',
      message: { role: 'assistant', content, ...(calls.length ? { tool_calls: calls } : {}) },
    }],
    usage: { prompt_tokens: 120, completion_tokens: 30 },
  }
}

// ---------------------------------------------------------------------------
// Local HTTP Server (MCP + dry-run completions + zero-token connectivity probe)
// ---------------------------------------------------------------------------
const server = createServer(async (req, res) => {
  try {
    const raw = await readText(req)
    const urlPath = new URL(req.url, 'http://localhost').pathname

    if (urlPath === '/probe-completions') {
      const body = JSON.parse(raw)
      if (activeProbe && req.headers['x-probe-token'] === activeProbe.token) {
        activeProbe.hit = true
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: `PROBE_OK:${body.model || ''}` } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }))
      return
    }

    if (urlPath === '/dry-run/completions') {
      const body = JSON.parse(raw)
      const reply = handleDryRunCompletion(body)
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(reply))
      return
    }

    if (urlPath.startsWith('/mcp/')) {
      if (req.headers.authorization !== `Bearer ${mcpAuthToken}`) {
        res.writeHead(403, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Forbidden' } }))
        return
      }
      const runKey = urlPath.slice('/mcp/'.length)
      const entry = mcpEnvs.get(runKey)
      if (!entry) {
        res.writeHead(404, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32004, message: `Unknown env '${runKey}'` } }))
        return
      }
      const rpc = JSON.parse(raw)
      if (rpc.method === 'tools/list') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { tools: entry.domain.mcpTools } }))
        return
      }
      if (rpc.method === 'tools/call') {
        const toolName = rpc.params?.name
        const toolArgs = rpc.params?.arguments || {}
        const resultObj = entry.instance.handleToolCall(toolName, toolArgs)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          jsonrpc: '2.0',
          id: rpc.id,
          result: { content: [{ type: 'text', text: JSON.stringify(resultObj) }] },
        }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, error: { code: -32601, message: `Unsupported MCP method '${rpc.method}'` } }))
      return
    }

    res.writeHead(404)
    res.end('Not found')
  } catch (error) {
    res.writeHead(500, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: error.message }))
  }
})

const prompt = (sessionId, text) => client.call('session/prompt', { sessionId, prompt: [{ type: 'text', text }] })
const snapshot = (sessionId) => client.call('harness/session/snapshot', { sessionId })

async function until(checkFn, label, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const val = await checkFn()
    if (val) return val
    await sleep(100)
  }
  throw new Error(`${label} did not settle within ${Math.round(timeoutMs / 1000)} seconds`)
}

const drainCorpus = () => until(
  async () => !(await client.call('harness/corpus/status')).indexing,
  'corpus indexing',
)

async function listAllMemories() {
  const items = []
  let cursor = ''
  for (let page = 0; page < 50; page++) {
    const res = await client.call('harness/memory/list', { query: '', cursor })
    if (Array.isArray(res?.items)) items.push(...res.items)
    if (!res?.nextCursor) break
    cursor = res.nextCursor
  }
  return items
}

async function cleanupTaskState(taskSessions) {
  const errs = []
  for (const sid of taskSessions) {
    try {
      await client.call('session/delete', { sessionId: sid })
      const idx = sessions.indexOf(sid)
      if (idx !== -1) sessions.splice(idx, 1)
    } catch (e) {
      errs.push(`delete ${sid}: ${e.message}`)
    }
  }
  try {
    const live = await listAllMemories()
    for (const item of live) {
      const fromThisRun = String(item?.source?.sessionId || '').startsWith(`${tag}-`)
      if (fromThisRun && item.text != null) {
        await client.call('harness/memory/forget', { name: item.name, revision: String(item.revision) })
      }
    }
  } catch (e) {
    errs.push(`forget memories: ${e.message}`)
  }
  return errs
}

async function resolveMockHost(port) {
  if (process.env.EVAL_MOCK_HOST) return process.env.EVAL_MOCK_HOST
  if (existsSync('/.dockerenv')) return '127.0.0.1'

  const candidates = ['127.0.0.1']
  const ifaces = networkInterfaces()
  for (const name of ['docker0', 'podman0']) {
    for (const addr of ifaces[name] || []) {
      if (addr.family === 'IPv4' && !addr.internal && !candidates.includes(addr.address)) {
        candidates.push(addr.address)
      }
    }
  }

  for (const host of candidates) {
    const sid = `${tag}-netprobe-${randomUUID().slice(0, 4)}`
    const probeToken = randomUUID()
    activeProbe = { token: probeToken, hit: false }
    await client.call('session/new', { name: sid })
    sessions.push(sid)
    try {
      await client.call('harness/session/configure', {
        sessionId: sid,
        config: {
          url: `http://${host}:${port}/probe-completions`,
          model: 'probe',
          key: '',
          headers: [{ name: 'x-probe-token', value: probeToken }],
          system: 'Reply OK.',
          tools: [],
          'max-context': 32000,
        },
      })
      await prompt(sid, 'ping').catch(() => {})
      if (activeProbe.hit) return host
    } finally {
      activeProbe = null
      await client.call('session/delete', { sessionId: sid }).catch(() => {})
      const idx = sessions.indexOf(sid)
      if (idx !== -1) sessions.splice(idx, 1)
    }
  }
  return candidates[0]
}

async function runDomainTask(armName, domainId, modelConfig, { mockHost, port, evalPhase }) {
  const domain = DOMAIN_FACTORIES[domainId]()
  const instance = domain.createInstance()
  const runKey = `${tag}-${armName}-${domainId}-${randomUUID().slice(0, 6)}`
  mcpEnvs.set(runKey, { domain, instance })

  const baseServers = originalMcpServers.filter((s) => s.id !== mcpServerId)
  await client.call('harness/mcp/configure', {
    servers: [
      ...baseServers,
      {
        id: mcpServerId,
        name: `MemoryArena (${domainId})`,
        url: `http://${mockHost}:${port}/mcp/${runKey}`,
        headers: [{ name: 'authorization', value: `Bearer ${mcpAuthToken}` }],
        enabled: true,
      },
    ],
  })

  const taskSessions = []
  const sessionResults = []
  let finalLiveMemoriesCount = 0

  try {
    const sysPrompt = systemPromptForArm(armName, evalPhase, mcpServerId, domain)
    for (let sessionIndex = 1; sessionIndex <= domain.sessionsCount; sessionIndex++) {
      const { prompt: sessionPrompt } = instance.getSessionPrompt(sessionIndex)
      const sid = `${tag}-${armName}-${randomUUID().slice(0, 8)}`
      await client.call('session/new', { name: sid })
      sessions.push(sid)
      taskSessions.push(sid)

      await client.call('harness/session/configure', {
        sessionId: sid,
        config: {
          ...modelConfig,
          tools: ['corpus', { mcp: mcpServerId }],
          system: sysPrompt,
        },
      })
      if (armName === 'log_only') {
        await prompt(sid, '/memory off')
      }

      const start = Date.now()
      let promptError = null
      try {
        await prompt(sid, sessionPrompt)
      } catch (err) {
        promptError = err.message
      }
      const latencyMs = Date.now() - start
      await drainCorpus()
      let dreamingLatencyMs = 0
      const dreamingUsage = { prompt: 0, completion: 0 }
      if (armName === 'log_plus_dreaming' && sessionIndex < domain.sessionsCount) {
        const dreamBefore = await client.call('harness/memory/dreaming', {})
        const dreamStart = Date.now()
        await client.call('harness/memory/dreaming/run', {})
        const dreamAfter = await until(
          async () => {
            const status = await client.call('harness/memory/dreaming', {})
            return status.running ? null : status
          },
          `dreaming pass after ${domainId} session ${sessionIndex}`,
          120_000,
        )
        dreamingLatencyMs = Date.now() - dreamStart
        dreamingUsage.prompt = Math.max(0, Number(dreamAfter?.usage?.prompt || 0) - Number(dreamBefore?.usage?.prompt || 0))
        dreamingUsage.completion = Math.max(0, Number(dreamAfter?.usage?.completion || 0) - Number(dreamBefore?.usage?.completion || 0))
      }

      const snap = await snapshot(sid)
      const telemetry = extractSessionTelemetry(snap, mcpServerId)

      const evaluated = instance.evaluateSession(sessionIndex)
      sessionResults.push({
        ...evaluated,
        sessionId: sid,
        latencyMs,
        dreamingLatencyMs,
        dreamingUsage,
        error: promptError || snap?.error || null,
        telemetry,
        answerPreview: String(snap?.entries?.at(-1)?.body || '').slice(0, 260),
      })
    }

    if (armName === 'log_plus_memory' || armName === 'log_plus_dreaming') {
      const live = await listAllMemories()
      finalLiveMemoriesCount = live.filter((m) => String(m?.source?.sessionId || '').startsWith(`${tag}-`) && m.text != null).length
    }
  } finally {
    mcpEnvs.delete(runKey)
    await cleanupTaskState(taskSessions)
  }

  return {
    scored: scoreTask(domainId, sessionResults, instance.getStateSummary()),
    finalLiveMemoriesCount,
  }
}

async function runArm(armName, modelConfig, { mockHost, port, evalPhase }) {
  let priorDreamingEnabled = null
  if (armName === 'log_plus_dreaming') {
    const before = await client.call('harness/memory/dreaming', {})
    priorDreamingEnabled = Boolean(before?.enabled)
    await client.call('harness/memory/dreaming/configure', { enabled: true })
  }
  const taskResults = []
  const finalLiveMemoriesByTask = {}
  try {
    for (const domainId of selectedDomains) {
      const { scored, finalLiveMemoriesCount } = await runDomainTask(armName, domainId, modelConfig, {
        mockHost,
        port,
        evalPhase,
      })
      taskResults.push(scored)
      finalLiveMemoriesByTask[domainId] = finalLiveMemoriesCount
    }
  } finally {
    if (priorDreamingEnabled !== null) {
      await client.call('harness/memory/dreaming/configure', { enabled: priorDreamingEnabled }).catch(() => {})
    }
  }
  return aggregateArmResults(armName, evalPhase, taskResults, finalLiveMemoriesByTask)
}

try {
  const bindHost = process.env.EVAL_MOCK_BIND || (process.env.EVAL_MOCK_HOST === '127.0.0.1' ? '127.0.0.1' : '0.0.0.0')
  await new Promise((resolve) => server.listen(0, bindHost, resolve))
  const port = server.address().port

  await client.start()
  if (selectedArms.some((a) => a !== 'log_only')) {
    const existingMemories = (await listAllMemories()).filter((m) => m.text != null)
    assert.equal(
      existingMemories.length,
      0,
      `Refusing to run against a ship with ${existingMemories.length} existing live memory record(s); use a clean/disposable ship so cleanup cannot affect existing memories.`,
    )
  }
  originalMcpServers = await client.call('harness/mcp/servers')
  const mockHost = await resolveMockHost(port)

  const defaults = await client.call('harness/defaults')
  const urlOverride = process.env.EVAL_URL || process.env.SMOKE_URL
  const modelsEnv = process.env.EVAL_MODELS
  const singleModel = process.env.EVAL_MODEL || process.env.SMOKE_MODEL

  let models
  let baseConfig
  if (dryRun) {
    models = ['dry-run-scripted']
    baseConfig = {
      ...defaults,
      url: `http://${mockHost}:${port}/dry-run/completions`,
      model: 'dry-run-scripted',
      key: '',
      headers: [],
      'max-context': 80000,
    }
  } else {
    models = modelsEnv
      ? modelsEnv.split(',').map((m) => m.trim()).filter(Boolean)
      : [singleModel || defaults.model]
    const memoryArms = selectedArms.filter((a) => a !== 'log_only')
    assert.ok(
      memoryArms.length * models.length <= 1,
      `Refusing to run ${memoryArms.length} memory arm(s) (${memoryArms.join(', ')}) across ${models.length} model(s) on one ship: harness/memory/forget retains tombstones that block later revision-0 saves and dreaming capture. Run each live memory arm/model against a fresh disposable ship.`,
    )
    if (urlOverride || singleModel || modelsEnv) {
      assert.ok(urlOverride || defaults.url, 'Provider URL is required')
    }
    baseConfig = {
      ...defaults,
      ...(urlOverride ? { url: urlOverride, headers: [], 'max-context': 80000 } : {}),
      key: '',
    }
  }

  const byModel = []
  for (const model of models) {
    const modelConfig = { ...baseConfig, model }
    const armsOut = {}
    for (const armName of selectedArms) {
      armsOut[armName] = await runArm(armName, modelConfig, { mockHost, port, evalPhase })
    }
    byModel.push({
      model,
      ...armsOut,
      divergence: buildDivergenceReport(armsOut.log_only, armsOut.log_plus_memory),
    })
  }

  console.log(JSON.stringify({
    ok: true,
    mode: dryRun ? 'dry-run' : 'live',
    tag,
    phase: evalPhase,
    domains: selectedDomains,
    arms: selectedArms,
    models: byModel,
  }, null, 2))
} finally {
  const cleanupErrors = []
  const clean = async (label, action) => {
    try { await action() }
    catch (error) { cleanupErrors.push(`${label}: ${error.message}`) }
  }
  if (originalMcpServers) {
    await clean('restore mcp registry', () => client.call('harness/mcp/configure', { servers: originalMcpServers }))
  }
  const leftover = await cleanupTaskState([...sessions])
  cleanupErrors.push(...leftover)
  await clean('close client', () => client.close())
  server.closeAllConnections()
  await clean('close http server', () => new Promise((resolve) => server.close(resolve)))
  if (cleanupErrors.length) {
    console.error('Cleanup warnings:', cleanupErrors)
  }
}
