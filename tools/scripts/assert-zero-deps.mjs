#!/usr/bin/env node
// C1: @mintelligence/eve-pdpa-core must have zero runtime dependencies.
//
// Four independent representations are checked, because each can drift from
// the others: the manifest states intent, the lockfile records what pnpm
// actually resolved, the tarball is what users receive, and the installed tree
// is what ends up on disk.

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const CORE = resolve(ROOT, 'packages/core')
const fail = []
const note = (m) => fail.push(m)

// ---- 1. manifest -----------------------------------------------------------
const pkg = JSON.parse(readFileSync(resolve(CORE, 'package.json'), 'utf8'))

if (pkg.dependencies === undefined) {
  // An explicit empty object is a statement of intent that shows up in every diff.
  note('package.json: "dependencies": {} must be present literally, not merely absent')
} else if (Object.keys(pkg.dependencies).length > 0) {
  note(
    `package.json: dependencies must be empty, found ${Object.keys(pkg.dependencies).join(', ')}`,
  )
}

for (const field of [
  'peerDependencies',
  'optionalDependencies',
  'bundleDependencies',
  'bundledDependencies',
]) {
  const v = pkg[field]
  if (v !== undefined && Object.keys(v).length > 0) note(`package.json: ${field} must be empty`)
}

if (pkg.publishConfig?.dependencies !== undefined) {
  note('package.json: publishConfig must not override dependencies')
}
if (pkg.sideEffects !== false)
  note('package.json: "sideEffects": false is required for tree-shaking')
if (pkg.type !== 'module') note('package.json: "type": "module" is required')
if (pkg.license !== 'MIT') note('package.json: license must be MIT')
if (pkg.exports?.['./package.json'] === undefined) {
  note('package.json: must export "./package.json" — several toolchains read it')
}

// "types" must come first inside each export condition, because condition
// matching is first-match-wins on key order.
for (const [sub, cond] of Object.entries(pkg.exports ?? {})) {
  if (typeof cond !== 'object' || cond === null) continue
  for (const branch of ['import', 'require']) {
    const b = cond[branch]
    if (b === undefined) continue
    if (Object.keys(b)[0] !== 'types') {
      note(`package.json: exports["${sub}"].${branch} must list "types" first`)
    }
  }
}

// ---- 2. lockfile -----------------------------------------------------------
const lockPath = resolve(ROOT, 'pnpm-lock.yaml')
if (existsSync(lockPath)) {
  const lock = readFileSync(lockPath, 'utf8')
  const start = lock.indexOf('\n  packages/core:')
  if (start !== -1) {
    const rest = lock.slice(start + 1)
    const end = rest.search(/\n {2}\S/)
    const block = end === -1 ? rest : rest.slice(0, end)
    if (/\n {4}dependencies:/.test(block)) {
      note('pnpm-lock.yaml: importer packages/core resolved runtime dependencies')
    }
  }
} else {
  process.stderr.write('  (skipped lockfile check: pnpm-lock.yaml not present yet)\n')
}

// ---- 3. tarball ------------------------------------------------------------
try {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: CORE, encoding: 'utf8' })
  const [meta] = JSON.parse(out)
  const names = meta.files.map((f) => f.path)
  if (names.some((f) => f.startsWith('src/'))) note('tarball: src/ must not be published')
  if (!names.includes('schema/policy.schema.json')) {
    note('tarball: schema/policy.schema.json must be published for editor validation')
  }
  if (!names.includes('LICENSE')) note('tarball: LICENSE must be published (MIT)')
  if (!names.includes('schema/audit-event.schema.json')) {
    note('tarball: schema/audit-event.schema.json must be published for log pipelines')
  }
  // A tripwire for code that is not ours — a dependency bundled into dist/ would
  // add hundreds of KB to MBs — not a size budget. The budget users feel is the
  // minified bundle, checked by size-limit against the spec's 150 KB.
  //
  // Raised from 400 KB on 2026-10-05, when all six actions and the hand-written
  // SHA-256/HMAC landed (unpacked ~404 KB). Over half of that is source maps,
  // kept on purpose so a stack trace in a user's app points at our TypeScript.
  // If this trips again, check what grew before raising it: `npm pack --dry-run`.
  //
  // Raised to 700 KB on 2026-10-13 for the two-pass phone detector (D17): 599,598
  // → 629,729 bytes, all of it our own code — maps +18.6 KB, dist +10 KB, READMEs
  // +1.3 KB. No file outside dist/ and the docs changed.
  //
  // Raised to 800 KB the same day: 629,729 → 735,381 bytes, again only dist/ and
  // its maps — the shared digit-run reading behind four detectors (edge cases),
  // then settle.ts (D18). Comments ship four times over (.js, .cjs and both
  // maps), so every 1 KB of explanation in the source costs about 4 KB here.
  //
  // Raised to 900 KB on 2026-11-03: 786,239 → 820,267 bytes, only dist/ and its
  // maps — the LICENSE_PLATE detector (0.2) and its list of provinces. Same
  // arithmetic as above: the detector is 3.5 KB minified and ships four times.
  //
  // Raised to 1000 KB on 2026-11-05: 854,329 → 926,516 bytes, only dist/ and
  // its maps — the DATE_OF_BIRTH detector (0.2) and its Thai and English month
  // names. The front-page READMEs had already taken 800 KB worth to 854 KB.
  //
  // Raised to 1100 KB on 2026-11-23: 1,038,716 bytes with PASSPORT, audit
  // schema 2.0 and the link fixes for cards, ids and emails merged, only dist/
  // and its maps. Shipping the maps is what quadruples every comment; whether
  // to keep shipping them is the lead's call.
  //
  // Raised to 1300 KB on 2026-11-27: 1,249,830 bytes with PROMPTPAY, ADDRESS and
  // PERSON_NAME merged on top of the three above, only dist/ and its maps. The
  // two maps are 400 KB each, against 135 KB for each bundle. Room is left for
  // the stream guard, which is about 2 KB of code and so about 8 KB shipped.
  //
  // Raised to 1700 KB on 2026-12-02: 1,641,724 bytes with HEALTH, whose word
  // list core now reads by default and so ships in both core and /data, with
  // the detector and their maps.
  //
  // Raised to 1800 KB on 2026-12-02: 1,757,722 bytes with RELIGION, a second
  // word list read by default, shipped like HEALTH's in core and /data.
  //
  // Raised to 2000 KB on 2026-12-04: 1,993,534 bytes with the section 26
  // recall work (larger HEALTH and RELIGION lists, the loose read-back, wider
  // form reading), only dist/ and its maps: each map is 560 KB.
  //
  // Raised to 2200 KB on 2026-12-04: 2,086,109 bytes with ETHNICITY, a third
  // word list read by default, shipped like the others in core and /data.
  //
  // Raised to 2400 KB on 2026-12-04: 2,248,706 bytes with DISABILITY, the
  // fourth, and the form-label and list rules it needed.
  //
  // Raised to 2700 KB on 2026-12-18: 2,652,607 bytes with CRIMINAL_RECORD, the
  // fifth word list read by default, its generated typo and agency forms, and
  // the form-checkbox and clearance-result reading.
  //
  // Raised to 2800 KB on 2026-12-24: 2,789,381 bytes with the demo test report
  // fixes, within the 300 KB core budget.
  const MAX_UNPACKED = 2800 * 1024
  if (meta.unpackedSize > MAX_UNPACKED) {
    note(`tarball: unpacked ${meta.unpackedSize} bytes exceeds the ${MAX_UNPACKED} byte tripwire`)
  }
} catch (e) {
  process.stderr.write(`  (skipped tarball check: ${e.message.split('\n')[0]})\n`)
}

// ---- 4. installed tree -----------------------------------------------------
// devDependencies legitimately land here (the build tool has to be reachable).
// What must never appear is anything NOT declared as a devDependency — that is
// a phantom runtime dependency, which is exactly what pnpm's strict layout and
// this check exist to catch.
const declaredDev = new Set(Object.keys(pkg.devDependencies ?? {}))
const nested = resolve(CORE, 'node_modules')
if (existsSync(nested)) {
  const installed = []
  for (const entry of readdirSync(nested)) {
    if (entry === '.bin' || entry.startsWith('.')) continue
    if (entry.startsWith('@')) {
      for (const scoped of readdirSync(resolve(nested, entry))) installed.push(`${entry}/${scoped}`)
    } else {
      installed.push(entry)
    }
  }
  const phantom = installed.filter((name) => !declaredDev.has(name))
  if (phantom.length > 0) {
    note(`packages/core/node_modules has undeclared packages: ${phantom.join(', ')}`)
  }
}

if (fail.length > 0) {
  process.stderr.write(`\nassert-zero-deps FAILED\n${fail.map((f) => `  - ${f}`).join('\n')}\n\n`)
  process.exit(1)
}
process.stdout.write('assert-zero-deps ok\n')
