// Packs every publishable package the way release day will — with pnpm, so
// prepack runs and workspace:* is rewritten — and checks what is inside.
//
// Each check is something that once went missing without anyone noticing:
// LICENSE was listed in core's files but lived at the repo root,
// CHANGELOG.md is not shipped by npm unless listed, and npm itself never
// rewrites workspace:* — publishing cli with npm would ship a dependency no
// one can install.
//
// Also used by tools/scripts/check-readme.mjs, which installs these tarballs.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

export const PACKAGES = ['core', 'cli', 'eve', 'http', 'mcp', 'middleware']

const EVERY_PACKAGE = ['package.json', 'README.md', 'README.th.md', 'CHANGELOG.md', 'LICENSE']
const ALSO = {
  core: ['schema/policy.schema.json', 'schema/audit-event.schema.json'],
  cli: [],
  eve: ['bin/eve-pdpa-check.mjs', 'r/registry.json', 'r/pdpa.json'],
  http: [],
  mcp: [],
  middleware: [],
}

/** Packs each package into a fresh directory and returns { name: tarballPath }. */
export function packAll() {
  const out = mkdtempSync(join(tmpdir(), 'pdpa-pack-'))
  const tarballs = {}
  for (const name of PACKAGES) {
    execFileSync('pnpm', ['pack', '--pack-destination', out], {
      cwd: join(ROOT, 'packages', name),
      stdio: 'ignore',
    })
    // pnpm names a tarball after the package: @mintelligence/eve-pdpa-core -> mintelligence-eve-pdpa-core-<version>.tgz,
    // and eve (@mintelligence/eve-pdpa) -> mintelligence-eve-pdpa-<version>.tgz.
    const stem = name === 'eve' ? 'mintelligence-eve-pdpa-' : `mintelligence-eve-pdpa-${name}-`
    const file = readdirSync(out).find(
      (f) => f.startsWith(stem) && /^\d/.test(f.slice(stem.length)),
    )
    if (file === undefined) throw new Error(`pnpm pack produced no tarball for ${name}`)
    tarballs[name] = join(out, file)
  }
  return tarballs
}

function check(tarballs) {
  const problems = []
  for (const name of PACKAGES) {
    const listed = execFileSync('tar', ['-tzf', tarballs[name]], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean)
      .map((p) => p.replace(/^package\//, ''))
    for (const want of [...EVERY_PACKAGE, ...ALSO[name]]) {
      if (!listed.includes(want)) problems.push(`${name}: ${want} is not in the tarball`)
    }
    if (listed.some((p) => p.startsWith('src/') || p.startsWith('test/'))) {
      problems.push(`${name}: src/ or test/ is in the tarball`)
    }
    if (listed.some((p) => /(^|\/)(fixtures\/|\.env)/.test(p))) {
      problems.push(`${name}: a fixture or an .env file is in the tarball`)
    }
    // eve carries a copy of http's token store; it must never import http itself,
    // which is not on npm.
    // Unpacked and read with Node: GNU tar (CI) and bsdtar (macOS) share no
    // option for extracting a subtree to stdout.
    if (name === 'eve') {
      const dir = mkdtempSync(join(tmpdir(), 'pdpa-eve-dist-'))
      execFileSync('tar', ['-xzf', tarballs[name], '-C', dir])
      const dist = readdirSync(join(dir, 'package', 'dist'), {
        recursive: true,
        withFileTypes: true,
      })
        .filter((f) => f.isFile())
        .map((f) => readFileSync(join(f.parentPath, f.name), 'utf8'))
        .join('\n')
      rmSync(dir, { recursive: true, force: true })
      if (dist.includes('@mintelligence/eve-pdpa-http')) {
        problems.push('eve: dist/ names @mintelligence/eve-pdpa-http, which is not published')
      }
    }
    const manifest = JSON.parse(
      execFileSync('tar', ['-xzOf', tarballs[name], 'package/package.json'], { encoding: 'utf8' }),
    )
    for (const [dep, range] of Object.entries(manifest.dependencies ?? {})) {
      if (String(range).startsWith('workspace:')) {
        problems.push(`${name}: dependency ${dep} is still ${range} — publish with pnpm, not npm`)
      }
    }
  }
  return problems
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const problems = check(packAll())
  if (problems.length > 0) {
    for (const p of problems) process.stderr.write(`  ${p}\n`)
    process.exit(1)
  }
  process.stdout.write(`assert-tarballs ok (${PACKAGES.join(', ')})\n`)
}
