// Runs hand-written edge cases against the built guard and says, case by case,
// what went wrong. The synthetic benchmark (generate.mjs + evaluate.mjs) answers
// "how good is it on average"; this answers "which exact sentences break it".
//
//   pnpm --filter @mintelligence/eve-pdpa-core build
//   node tools/bench/edge.mjs [--set open|sealed] [--detail]
//
// Cases live in tools/bench/edge/<set>/*.json, written by a tester that has never read
// the detector source. The `open` set is handed to whoever fixes the detectors;
// the `sealed` set is not, and exists to show whether a fix generalised or only
// learned the open cases. For the same reason --set sealed prints counts and ids
// only, unless --detail is passed by someone allowed to see the text.
//
// A case file is { "cases": [ … ] }, each case:
//
//   {
//     "id": "id-after-amount",
//     "text": "ยอด 500 [[TH_NATIONAL_ID:1234567890121]]",
//     "context": "ขอเลขบัตรประชาชนด้วยค่ะ",   // optional: the other side's last message
//     "boundary": "inbound",                  // optional, default inbound
//     "note": "a short number before an id"   // optional: why the case exists
//   }
//
//   [[ENTITY:value]]   personal data that must be found, whole, as ENTITY
//   [[~KIND:value]]    a decoy: looks like personal data, is not; must not be found
//   [[!ENTITY:value]]  section 26 only: the sentence denies it ("ไม่ได้เป็นเบาหวาน");
//                      must be read with qualifier "negated", never hidden as affirmed
//   [[?ENTITY:value]]  as ! for a sentence that supposes it ("ถ้าเป็นเบาหวาน…")
//   anything else      must not be found either — any finding there is an FP
//
// Denied and supposed mentions are counted on their own (see QUALIFIED below).
// The one number that matters is "affirmed read as denied": a value that
// should be hidden, let through because the detector thought it was denied.
// Sets written before these marks left denials unmarked; a qualified finding
// on unmarked text is therefore counted, not failed.
//
// Scoring follows D5: a value found only in part is a miss.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import {
  CRIMINAL_RECORD_LEXICON,
  DISABILITY_LEXICON,
  ETHNICITY_LEXICON,
  HEALTH_LEXICON,
  RELIGION_LEXICON,
} from '../../packages/core/dist/data/index.js'
import * as core from '../../packages/core/dist/index.js'

const here = (p) => new URL(p, import.meta.url)
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i < 0 ? fallback : process.argv[i + 1]
}

const SET = arg('set', 'open')
const DETAIL = SET !== 'sealed' || process.argv.includes('--detail')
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
  // Section 26. Where a condition's name ends is a judgement call (มะเร็ง or
  // มะเร็งปอด), so a finding that overlaps the marked words counts as found;
  // a different span is listed, not failed.
  'HEALTH',
  'RELIGION',
  'ETHNICITY',
  'DISABILITY',
  'CRIMINAL_RECORD',
]
const SECTION_26 = new Set(['HEALTH', 'RELIGION', 'ETHNICITY', 'DISABILITY', 'CRIMINAL_RECORD'])
const THRESHOLD = 0.95

const policy = core.definePolicy({
  entitySet: '0.1',
  onUnmapped: 'redact',
  // Denied and supposed section 26 mentions are flagged, so the findings show
  // how each was read without changing what is hidden.
  entities: Object.fromEntries(
    MEASURED.map((e) => [
      e,
      SECTION_26.has(e)
        ? { action: 'redact', minConfidence: THRESHOLD, negated: 'flag', hypothetical: 'flag' }
        : { action: 'redact', minConfidence: THRESHOLD },
    ]),
  ),
})
const guard = core.createGuard({
  policy,
  detectors: [
    ...core.BUILTIN_DETECTORS,
    core.createSensitiveDetector(HEALTH_LEXICON),
    core.createSensitiveDetector(RELIGION_LEXICON),
    core.createSensitiveDetector(ETHNICITY_LEXICON),
    core.createSensitiveDetector(DISABILITY_LEXICON),
    core.createSensitiveDetector(CRIMINAL_RECORD_LEXICON),
  ],
  onAudit: () => {},
})

const MARK = /\[\[([~!?]?)([A-Z_]+):(.*?)\]\]/gs
const QUALIFIER_MARK = { '!': 'negated', '?': 'hypothetical' }

/** Strips the markers and returns the plain text with the spans they marked. */
function parse(marked) {
  let text = ''
  let at = 0
  const gold = []
  const decoys = []
  const qualified = []
  for (const m of marked.matchAll(MARK)) {
    text += marked.slice(at, m.index)
    const span = { kind: m[2], start: text.length, end: text.length + m[3].length }
    text += m[3]
    at = m.index + m[0].length
    if (m[1] === '~') decoys.push(span)
    else if (m[1] === '!' || m[1] === '?') {
      if (!SECTION_26.has(m[2]))
        throw new Error(`"${m[1]}" marks section 26 only: ${[...SECTION_26].join(', ')}`)
      qualified.push({ ...span, qualifier: QUALIFIER_MARK[m[1]] })
    } else if (MEASURED.includes(m[2])) gold.push(span)
    else throw new Error(`unknown entity "${m[2]}" — use one of ${MEASURED.join(', ')}`)
  }
  return { text: text + marked.slice(at), gold, decoys, qualified }
}

/** Per entity: marked values, how many were found, findings that matched nothing of that entity. */
const tallies = {}
const tally = (e) => (tallies[e] ??= { gold: 0, found: 0, wrong: 0 })

/**
 * Per section 26 entity, denied and supposed mentions:
 *   marked     [[!…]] and [[?…]] marks
 *   labelled   read with a qualifier (any: a denial read as supposed is still not hidden)
 *   exact      read with the qualifier the mark names
 *   hidden     read as affirmed and hidden: over-redaction
 *   leaked     an affirmed [[ENTITY:…]] read as denied or supposed, so not hidden
 *   unmarked   a qualified finding on text no mark covers (older sets did not mark denials)
 */
const QUALIFIED = {}
const qtally = (e) =>
  (QUALIFIED[e] ??= { marked: 0, labelled: 0, exact: 0, hidden: 0, leaked: 0, unmarked: 0 })

const covers = (p, g) => p.start <= g.start && p.end >= g.end

// Disability was read as HEALTH until 4 December 2026, and the sets written
// before then mark it so. A DISABILITY finding over a HEALTH mark is the same
// characters hidden under the new label: it counts as found, and is counted
// apart so the report shows how many.
let movedToDisability = 0
const sameKind = (g, p) => p.entity === g.kind || (g.kind === 'HEALTH' && p.entity === 'DISABILITY')
const overlaps = (p, g) => p.start < g.end && g.start < p.end

function judge(c) {
  const { text, gold, decoys, qualified } = parse(c.text)
  const all = guard
    .processSync(text, {
      boundary: c.boundary ?? 'inbound',
      ...(c.context ? { context: c.context } : {}),
    })
    .findings.map((f) => ({ entity: f.entity, start: f.start, end: f.end, qualifier: f.qualifier }))
    .filter((f) => MEASURED.includes(f.entity))
  // A qualified finding is flagged, not hidden: it is scored apart, below.
  const found = all.filter((f) => f.qualifier === undefined)
  const readQualified = all.filter((f) => f.qualifier !== undefined)

  const problems = []
  const spans = []
  for (const g of gold) {
    const value = text.slice(g.start, g.end)
    const same = found.filter((p) => sameKind(g, p) && overlaps(p, g))
    tally(g.kind).gold++
    if (same.length > 0 && same.every((p) => p.entity !== g.kind)) movedToDisability++
    if (same.some((p) => covers(p, g))) {
      tally(g.kind).found++
      continue
    }
    if (SECTION_26.has(g.kind) && same.length > 0) {
      tally(g.kind).found++
      spans.push({ value, got: same.map((p) => text.slice(p.start, p.end)).join(' | ') })
      continue
    }
    if (same.length > 0) {
      const got = same.map((p) => text.slice(p.start, p.end)).join(' | ')
      problems.push({ type: 'partial', entity: g.kind, value, got })
      continue
    }
    const other = found.find((p) => p.entity !== g.kind && covers(p, g))
    if (other) problems.push({ type: 'wrong-type', entity: g.kind, value, got: other.entity })
    else if (readQualified.some((p) => sameKind(g, p) && overlaps(p, g))) {
      qtally(g.kind).leaked++
      const q = readQualified.find((p) => sameKind(g, p) && overlaps(p, g))
      problems.push({ type: 'read-as-qualified', entity: g.kind, value, got: q.qualifier })
    } else problems.push({ type: 'missed', entity: g.kind, value })
  }
  for (const q of qualified) {
    const value = text.slice(q.start, q.end)
    const t = qtally(q.kind)
    t.marked++
    const labelled = readQualified.filter((p) => sameKind(q, p) && overlaps(p, q))
    if (found.some((p) => sameKind(q, p) && overlaps(p, q))) {
      t.hidden++
      problems.push({ type: 'qualified-hidden', entity: q.kind, value, decoy: q.qualifier })
    } else if (labelled.length > 0) {
      t.labelled++
      if (labelled.some((p) => p.qualifier === q.qualifier)) t.exact++
    } else {
      problems.push({ type: 'qualified-missed', entity: q.kind, value, decoy: q.qualifier })
    }
  }
  for (const p of readQualified) {
    const marked = [...gold, ...qualified].some((g) => sameKind(g, p) && overlaps(p, g))
    if (!marked) qtally(p.entity).unmarked++
  }
  for (const d of decoys) {
    const hit = found.find((p) => overlaps(p, d))
    if (hit) {
      problems.push({
        type: 'decoy-flagged',
        entity: hit.entity,
        value: text.slice(d.start, d.end),
        decoy: d.kind,
      })
    }
  }
  for (const p of found) {
    if (gold.some((g) => sameKind(g, p) && overlaps(p, g))) continue
    if (qualified.some((q) => sameKind(q, p) && overlaps(p, q))) continue
    tally(p.entity).wrong++
    if (gold.some((g) => overlaps(p, g)) || decoys.some((d) => overlaps(p, d))) continue
    problems.push({ type: 'false-positive', entity: p.entity, value: text.slice(p.start, p.end) })
  }
  return { text, problems, spans }
}

const dir = here(`./edge/${SET}/`)
if (!existsSync(dir)) {
  console.error(`no cases: tools/bench/edge/${SET}/ does not exist`)
  process.exit(1)
}

const results = []
const ids = new Set()
for (const file of readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .sort()) {
  const { cases } = JSON.parse(readFileSync(new URL(file, dir), 'utf8'))
  for (const c of cases) {
    if (ids.has(c.id)) throw new Error(`duplicate case id "${c.id}" in ${file}`)
    ids.add(c.id)
    let outcome
    try {
      outcome = judge(c)
    } catch (err) {
      outcome = { text: c.text, problems: [{ type: 'bad-case', value: String(err.message) }] }
    }
    results.push({ file, id: c.id, note: c.note, context: c.context, ...outcome })
  }
}

const failed = results.filter((r) => r.problems.length > 0)
const byType = {}
for (const r of failed) for (const p of r.problems) byType[p.type] = (byType[p.type] ?? 0) + 1

const lines = [
  `# Edge cases — ${SET}`,
  '',
  `${results.length} cases · ${results.length - failed.length} pass · ${failed.length} fail · threshold ${THRESHOLD} · core ${core.VERSION}`,
  '',
  ...Object.entries(byType).map(([t, n]) => `- ${t}: ${n}`),
  '',
  '| entity | marked | found | recall | wrong findings | precision |',
  '|---|---|---|---|---|---|',
  ...Object.entries(tallies)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([e, t]) => {
      const pct = (n, d) => (d === 0 ? '—' : `${((100 * n) / d).toFixed(1)}%`)
      return `| ${e} | ${t.gold} | ${t.found} | ${pct(t.found, t.gold)} | ${t.wrong} | ${pct(t.found, t.found + t.wrong)} |`
    }),
  '',
]
if (Object.keys(QUALIFIED).length > 0) {
  const pct = (n, d) => (d === 0 ? '—' : `${((100 * n) / d).toFixed(1)}%`)
  lines.push(
    'Denied and supposed (section 26). leaked = affirmed read as denied or supposed, so not hidden: must be 0.',
    '',
    '| entity | leaked | marked | labelled | recall | exact label | hidden as affirmed | precision | unmarked |',
    '|---|---|---|---|---|---|---|---|---|',
    ...Object.entries(QUALIFIED)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([e, t]) =>
          `| ${e} | ${t.leaked} | ${t.marked} | ${t.labelled} | ${pct(t.labelled, t.marked)} | ${t.exact} | ${t.hidden} | ${pct(t.labelled, t.labelled + t.leaked)} | ${t.unmarked} |`,
      ),
    '',
  )
}
const spanNotes = results.flatMap((r) => (r.spans ?? []).map((s) => ({ id: r.id, ...s })))
if (spanNotes.length > 0) {
  lines.push(`Section 26 found with a different span: ${spanNotes.length}`, '')
  lines.push(`HEALTH marks found as DISABILITY: ${movedToDisability}`, '')
  if (DETAIL)
    for (const s of spanNotes)
      lines.push(`- ${s.id}: marked ${JSON.stringify(s.value)} → found ${JSON.stringify(s.got)}`)
  lines.push('')
}
for (const r of failed) {
  lines.push(`## ${r.id} (${r.file})`)
  if (!DETAIL) {
    lines.push(`- ${r.problems.map((p) => `${p.type} ${p.entity ?? ''}`.trim()).join(', ')}`, '')
    continue
  }
  lines.push('', '```', r.text, '```')
  if (r.context) lines.push(`context: ${r.context}`)
  if (r.note) lines.push(`note: ${r.note}`)
  for (const p of r.problems) {
    const extra = p.got
      ? ` → got ${JSON.stringify(p.got)}`
      : p.decoy
        ? ` (${p.type.startsWith('qualified') ? 'marked' : 'decoy'} ${p.decoy})`
        : ''
    lines.push(`- **${p.type}** ${p.entity ?? ''} ${JSON.stringify(p.value)}${extra}`)
  }
  lines.push('')
}

mkdirSync(here('./out/'), { recursive: true })
writeFileSync(here(`./out/edge-${SET}.md`), lines.join('\n'))
if (DETAIL) {
  writeFileSync(here(`./out/edge-${SET}.json`), JSON.stringify(failed, null, 2))
}
const head = 7 + Object.keys(byType).length + Object.keys(tallies).length
const qrows = Object.keys(QUALIFIED).length
console.log(lines.slice(0, head + (qrows > 0 ? qrows + 5 : 0)).join('\n'))
console.log(`report: tools/bench/out/edge-${SET}.md`)
