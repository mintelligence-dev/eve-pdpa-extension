// Runs the built guard over tools/bench/out/dataset.jsonl and scores it the way D5
// defines, then writes tools/bench/out/report.md.
//
//   pnpm build && node tools/bench/generate.mjs && node tools/bench/evaluate.mjs
//
// D5, in short:
//   TP  the right entity type, and the span found covers the whole value
//   FP  something found where no value of that type is
//   FN  a value not found, or not found in full — partial counts as missed
// Overreach (found more than the value) is a TP, reported on its own.
import { readFileSync, writeFileSync } from 'node:fs'
import {
  CRIMINAL_RECORD_LEXICON,
  DISABILITY_LEXICON,
  ETHNICITY_LEXICON,
  HEALTH_LEXICON,
  RELIGION_LEXICON,
} from '../../packages/core/dist/data/index.js'
import * as core from '../../packages/core/dist/index.js'

const here = (p) => new URL(p, import.meta.url)

/** The entities detected so far. NAME, ADDRESS and the rest are in the data for 0.2. */
const MEASURED = [
  'TH_NATIONAL_ID',
  'PHONE',
  'EMAIL',
  'BANK_ACCOUNT',
  'CREDIT_CARD',
  'LINE_USER_ID',
  'LICENSE_PLATE',
  'DATE_OF_BIRTH',
  'PASSPORT',
  'HEALTH',
  'RELIGION',
  'ETHNICITY',
  'DISABILITY',
  'CRIMINAL_RECORD',
]
/** Read from word lists, scored by row, and measured for false flags per 1,000 messages. */
const SECTION_26 = ['HEALTH', 'RELIGION', 'ETHNICITY', 'DISABILITY', 'CRIMINAL_RECORD']
const THRESHOLD = 0.95

const policy = core.definePolicy({
  entitySet: '0.1',
  onUnmapped: 'redact',
  entities: Object.fromEntries(
    MEASURED.map((e) => [e, { action: 'redact', minConfidence: THRESHOLD }]),
  ),
})
const guard = core.createGuard({
  policy,
  dictionaries: [
    HEALTH_LEXICON,
    RELIGION_LEXICON,
    ETHNICITY_LEXICON,
    DISABILITY_LEXICON,
    CRIMINAL_RECORD_LEXICON,
  ],
  onAudit: () => {},
})

/**
 * HEALTH slots carry a row (generate.mjs). plain, terse and form are health
 * data and scored. negated and hypothetical are not hidden by default: a
 * policy decides them with its negated and hypothetical fields (core README,
 * "Denied and supposed"), so they are left out of the main table and shown
 * both ways below. decoy-* rows name a condition and are not about anyone: a find
 * there is an FP.
 */
const OPEN_ROWS = new Set(['negated', 'hypothetical'])
const is26 = (s) => SECTION_26.includes(s.entity)
const isOpen = (s) => is26(s) && OPEN_ROWS.has(s.row)
const isGold = (s) =>
  MEASURED.includes(s.entity) && !(is26(s) && (isOpen(s) || s.row.startsWith('decoy')))
/** Sets named *-articles*: articles that talk about a topic and hold no one's data. */
const isArticles = (set) => /^[a-z]+-articles/.test(set)

const HOLDOUT = process.argv.includes('--holdout')
// --context passes each message's preceding message from the other side, as an
// app following the README would (D10.11).
const WITH_CONTEXT = process.argv.includes('--context')
const REPORT = `report${HOLDOUT ? '-holdout' : ''}${WITH_CONTEXT ? '-context' : ''}.md`
const rows = readFileSync(
  here(HOLDOUT ? './out/dataset-holdout.jsonl' : './out/dataset.jsonl'),
  'utf8',
)
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l))

const blank = () => ({ gold: 0, tp: 0, fp: 0, fn: 0, partial: 0, crossType: 0, overreach: 0 })
const byEntity = Object.fromEntries(MEASURED.map((e) => [e, blank()]))
const byTransform = {}
const byBoundary = { inbound: blank(), outbound: blank() }
const bySet = {}
const valueOnly = blank()
/** PHONE by how it was written: `known` shapes the detector was built for, `added` ones from D17. */
const byStyle = {}
/** Values that are not personal data. Anything found on one is an FP (D17). */
const decoys = {}
const decoyExamples = []
const fpExamples = Object.fromEntries(MEASURED.map((e) => [e, []]))
const fnExamples = Object.fromEntries(MEASURED.map((e) => [e, []]))
/** Section 26 values by entity and row: how many were found (any overlap counts, as in edge.mjs). */
const s26Rows = Object.fromEntries(SECTION_26.map((e) => [e, {}]))
/**
 * Per section 26 entity, messages with no value of it, by template turn.
 * Rounds repeat a turn with other values around the same words, so a turn
 * counts once: flagged if any round flags it.
 */
const quiet = Object.fromEntries(SECTION_26.map((e) => [e, new Map()]))

const covers = (p, g) => p.start <= g.start && p.end >= g.end
const overlaps = (p, g) => p.start < g.end && g.start < p.end
const bump = (bucket, key) => {
  bucket[key]++
}

for (const row of rows) {
  const found = guard
    .processSync(row.text, {
      boundary: row.boundary,
      ...(WITH_CONTEXT && row.prevOther ? { context: row.prevOther } : {}),
    })
    .findings.map((f) => ({ entity: f.entity, start: f.start, end: f.end }))
  const gold = row.spans.filter(isGold)
  const open = row.spans.filter(isOpen)
  bySet[row.set] ??= blank()

  for (const g of gold) {
    const buckets = [byEntity[g.entity], byBoundary[row.boundary], bySet[row.set]]
    if (row.valueOnly) buckets.push(valueOnly)
    for (const t of g.transforms.length ? g.transforms : ['none']) {
      byTransform[t] ??= blank()
      buckets.push(byTransform[t])
    }
    if (g.style !== undefined) {
      byStyle[g.style] ??= { ...blank(), group: g.group }
      buckets.push(byStyle[g.style])
    }
    for (const b of buckets) bump(b, 'gold')

    const same = found.filter((p) => p.entity === g.entity && overlaps(p, g))
    // Where a condition's name ends is a judgement call (มะเร็ง or มะเร็งเต้านม):
    // for section 26 any overlap counts, as in edge.mjs.
    const hit = same.find((p) => covers(p, g)) ?? (is26(g) ? same[0] : undefined)
    if (hit) {
      for (const b of buckets) bump(b, 'tp')
      if (hit.start < g.start || hit.end > g.end) bump(byEntity[g.entity], 'overreach')
      continue
    }
    for (const b of buckets) bump(b, 'fn')
    if (same.length > 0) bump(byEntity[g.entity], 'partial')
    // Hidden, but under the wrong type: protected in practice, wrong in the audit.
    else if (found.some((p) => p.entity !== g.entity && covers(p, g)))
      bump(byEntity[g.entity], 'crossType')
    const why = same.length > 0 ? 'partial' : 'missed'
    if (fnExamples[g.entity].length < 8) {
      fnExamples[g.entity].push(`${why} · ${row.text.slice(Math.max(0, g.start - 30), g.end + 15)}`)
    }
  }

  for (const d of row.spans.filter((s) => s.entity === 'DECOY')) {
    decoys[d.kind] ??= { count: 0, flagged: 0, as: {} }
    const bucket = decoys[d.kind]
    bucket.count++
    const hit = found.find((p) => MEASURED.includes(p.entity) && overlaps(p, d))
    if (!hit) continue
    bucket.flagged++
    bucket.as[hit.entity] = (bucket.as[hit.entity] ?? 0) + 1
    if (decoyExamples.length < 8) {
      decoyExamples.push(
        `${d.kind} → ${hit.entity} · ${row.text.slice(Math.max(0, d.start - 30), d.end + 15)}`,
      )
    }
  }

  for (const entity of SECTION_26) {
    for (const h of row.spans.filter((s) => s.entity === entity)) {
      s26Rows[entity][h.row] ??= { count: 0, found: 0 }
      s26Rows[entity][h.row].count++
      if (found.some((p) => p.entity === entity && overlaps(p, h))) s26Rows[entity][h.row].found++
    }
    const values = row.spans.filter((s) => s.entity === entity && !s.row.startsWith('decoy'))
    if (values.length === 0) {
      const turn = row.id.replace(/\/r\d+\//, '/')
      const flagged = found.some((p) => p.entity === entity)
      const prior = quiet[entity].get(turn)
      quiet[entity].set(turn, {
        articles: isArticles(row.set),
        flagged: flagged || (prior?.flagged ?? false),
      })
    }
  }

  for (const p of found) {
    if (!MEASURED.includes(p.entity)) continue
    if (gold.some((g) => g.entity === p.entity && overlaps(p, g))) continue
    if (is26(p) && open.some((g) => g.entity === p.entity && overlaps(p, g))) continue
    bump(byEntity[p.entity], 'fp')
    bump(byBoundary[row.boundary], 'fp')
    bump(bySet[row.set], 'fp')
    if (fpExamples[p.entity].length < 8) {
      fpExamples[p.entity].push(
        `${row.text.slice(p.start, p.end)} · ${row.text.slice(Math.max(0, p.start - 30), p.end + 15)}`,
      )
    }
  }
}

// ---------------------------------------------------------------- report

const pct = (n, d) => (d === 0 ? '—' : `${((100 * n) / d).toFixed(1)}%`)
const precision = (b) => pct(b.tp, b.tp + b.fp)
const recall = (b) => pct(b.tp, b.tp + b.fn)

const total = Object.values(byEntity).reduce((a, b) => {
  for (const k of Object.keys(a)) a[k] += b[k]
  return a
}, blank())

/** One-sided upper confidence limit for k successes in n, by bisection on the binomial CDF. */
function upperBound(k, n, alpha = 0.05) {
  if (n === 0) return 1
  const cdf = (p) => {
    let term = (1 - p) ** n
    let sum = term
    for (let i = 1; i <= k; i++) {
      term *= ((n - i + 1) / i) * (p / (1 - p))
      sum += term
    }
    return sum
  }
  let lo = k / n
  let hi = 1
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (cdf(mid) > alpha) lo = mid
    else hi = mid
  }
  return hi
}
const per1000 = (x) => (1000 * x).toFixed(1)
const quietRows = SECTION_26.flatMap((entity) =>
  [
    ['chat templates', (q) => !q.articles],
    ['articles (RAG)', (q) => q.articles],
    ['all', () => true],
  ].map(([name, keep]) => {
    const qs = [...quiet[entity].values()].filter(keep)
    const k = qs.filter((q) => q.flagged).length
    return {
      entity,
      name,
      n: qs.length,
      k,
      rate: per1000(k / qs.length),
      upper: per1000(upperBound(k, qs.length)),
    }
  }),
).filter((r) => r.n > 0)

const L = []
L.push(
  HOLDOUT
    ? '# eve-pdpa-extension benchmark — holdout set'
    : '# eve-pdpa-extension benchmark — development set',
)
L.push('')
L.push(
  WITH_CONTEXT ? 'Run with `context` = the other side’s last message.' : 'Run without `context`.',
)
L.push('')
L.push(
  `engine ${core.VERSION} · policy ${policy.hash} · threshold ${THRESHOLD} · detectors ${core.BUILTIN_DETECTORS.map((d) => d.id).join(', ')} · dictionary ${HEALTH_LEXICON.id} ${HEALTH_LEXICON.version}`,
)
L.push(
  `${rows.length} messages (${rows.filter((r) => r.boundary === 'inbound').length} inbound, ${rows.filter((r) => r.boundary === 'outbound').length} outbound) · ${total.gold} values of the measured entities`,
)
L.push('')
L.push(
  '> The data is synthetic. It measures only the patterns its authors thought of, and real chats always hold patterns nobody thought of. Every number here is an **upper bound** on real-world performance, not what production will see. (D5)',
)
L.push('')
L.push('## By entity')
L.push('')
L.push('| entity | values | TP | FP | FN | precision | recall | partial | wrong type | overreach |')
L.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for (const e of MEASURED) {
  const b = byEntity[e]
  L.push(
    `| ${e} | ${b.gold} | ${b.tp} | ${b.fp} | ${b.fn} | ${precision(b)} | ${recall(b)} | ${b.partial} | ${b.crossType} | ${b.overreach} |`,
  )
}
L.push(
  `| **all** | ${total.gold} | ${total.tp} | ${total.fp} | ${total.fn} | ${precision(total)} | ${recall(total)} | ${total.partial} | ${total.crossType} | ${total.overreach} |`,
)
L.push('')
L.push(
  '`partial` and `wrong type` are FNs, broken out. Wrong type means the value was hidden but labelled as another entity.',
)
L.push('')
L.push('## Recall by disguise')
L.push('')
L.push('| applied to the value | values | recall |')
L.push('|---|---:|---:|')
for (const [t, b] of Object.entries(byTransform).sort())
  L.push(`| ${t} | ${b.gold} | ${recall(b)} |`)
L.push('')
L.push('## PHONE recall by format')
L.push('')
L.push(
  '`known`: shapes the 0.1 detector was written for. `added`: other ways people write a number (D17). The share of each group in the data is invented — compare rows, not the total.',
)
L.push('')
L.push('| format | group | values | recall |')
L.push('|---|---|---:|---:|')
for (const [k, b] of Object.entries(byStyle).sort(
  ([a, x], [c, y]) => x.group.localeCompare(y.group) || a.localeCompare(c),
))
  L.push(`| ${k} | ${b.group} | ${b.gold} | ${recall(b)} |`)
L.push('')
L.push('## Decoys')
L.push('')
L.push(
  'Values that look like personal data and are not. Each one flagged is also counted as an FP above.',
)
L.push('')
L.push('| decoy | values | flagged | flagged as |')
L.push('|---|---:|---:|---|')
for (const [k, b] of Object.entries(decoys).sort())
  L.push(
    `| ${k} | ${b.count} | ${b.flagged} | ${
      Object.entries(b.as)
        .map(([e, n]) => `${e} ${n}`)
        .join(', ') || '—'
    } |`,
  )
for (const x of decoyExamples) L.push(`- ${x.replace(/\n/g, ' ')}`)
L.push('')
for (const entity of SECTION_26) {
  L.push(`## ${entity} by row`)
  L.push('')
  L.push(
    'Any overlap with the marked words counts as found. `negated` and `hypothetical` are not in the table above: they are not hidden by default, and a policy decides them with its `negated` and `hypothetical` fields, so both readings are given. `decoy-*` rows name the topic about no one (a clinic, a product, a festival); every find there is an FP above.',
  )
  L.push('')
  L.push('| row | values | found | if data: recall | if not data: false flags |')
  L.push('|---|---:|---:|---:|---:|')
  for (const [k, b] of Object.entries(s26Rows[entity]).sort()) {
    const undecided = OPEN_ROWS.has(k)
    const decoy = k.startsWith('decoy')
    L.push(
      `| ${k} | ${b.count} | ${b.found} | ${decoy ? '—' : pct(b.found, b.count)} | ${undecided || decoy ? b.found : '—'} |`,
    )
  }
  L.push('')
  L.push(`## ${entity} false flags per 1,000 messages`)
  L.push('')
  L.push(
    `Messages that hold no ${entity} value, each template turn counted once however many rounds ran. A message is flagged when any ${entity} finding is made in it. The bound is the one-sided 95% upper limit (Clopper–Pearson); with 0 flagged it is about 3 / N.`,
  )
  L.push('')
  L.push('| messages | N | flagged | per 1,000 | 95% upper bound per 1,000 |')
  L.push('|---|---:|---:|---:|---:|')
  for (const r of quietRows.filter((q) => q.entity === entity))
    L.push(`| ${r.name} | ${r.n} | ${r.k} | ${r.rate} | ${r.upper} |`)
  L.push('')
}
L.push('## Recall when the message is only the value')
L.push('')
L.push(
  'The question was in the message before — "your account number?" — and the reply is the number alone. The guard sees one message at a time.',
)
L.push('')
L.push(`${valueOnly.gold} values · recall ${recall(valueOnly)}`)
L.push('')
L.push('## By direction')
L.push('')
L.push('| boundary | values | precision | recall |')
L.push('|---|---:|---:|---:|')
for (const [k, b] of Object.entries(byBoundary))
  L.push(`| ${k} | ${b.gold} | ${precision(b)} | ${recall(b)} |`)
L.push('')
L.push('## By template set')
L.push('')
L.push('| set | values | precision | recall |')
L.push('|---|---:|---:|---:|')
for (const [k, b] of Object.entries(bySet).sort())
  L.push(`| ${k} | ${b.gold} | ${precision(b)} | ${recall(b)} |`)
L.push('')
L.push('## Examples')
L.push('')
for (const e of MEASURED) {
  if (fnExamples[e].length === 0 && fpExamples[e].length === 0) continue
  L.push(`### ${e}`)
  for (const x of fnExamples[e]) L.push(`- FN ${x.replace(/\n/g, ' ')}`)
  for (const x of fpExamples[e]) L.push(`- FP ${x.replace(/\n/g, ' ')}`)
  L.push('')
}

writeFileSync(here(`./out/${REPORT}`), `${L.join('\n')}\n`)

console.log('entity            values  precision  recall   partial  wrong-type')
for (const e of MEASURED) {
  const b = byEntity[e]
  console.log(
    `${e.padEnd(17)} ${String(b.gold).padStart(6)}  ${precision(b).padStart(9)}  ${recall(b).padStart(6)}   ${String(b.partial).padStart(7)}  ${String(b.crossType).padStart(10)}`,
  )
}
for (const r of quietRows)
  console.log(
    `${r.entity} false flags, ${r.name}: ${r.k} of ${r.n} messages · ${r.rate} per 1,000 (95% upper ${r.upper})`,
  )
console.log(`value-only replies: ${valueOnly.gold} · recall ${recall(valueOnly)}`)
const group = (name) =>
  Object.values(byStyle)
    .filter((b) => b.group === name)
    .reduce((a, b) => ({ tp: a.tp + b.tp, fn: a.fn + b.fn, gold: a.gold + b.gold }), {
      tp: 0,
      fn: 0,
      gold: 0,
    })
for (const name of ['known', 'added']) {
  const b = group(name)
  console.log(`PHONE ${name} formats: ${b.gold} · recall ${recall(b)}`)
}
const d = Object.values(decoys).reduce(
  (a, b) => ({ count: a.count + b.count, flagged: a.flagged + b.flagged }),
  { count: 0, flagged: 0 },
)
console.log(`decoys: ${d.count} · flagged ${d.flagged}`)
console.log(`→ tools/bench/out/${REPORT}`)
