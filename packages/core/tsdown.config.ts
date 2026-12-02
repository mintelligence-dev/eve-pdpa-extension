import { defineConfig } from 'tsdown'

// Each entry is built on its own. Built together, the word list core reads by
// default would go to a shared chunk, and core would stop being one file — the
// file Workers, a browser and a CDN load on its own.
const entries = ['src/index.ts', 'src/data/index.ts']

export default defineConfig(
  entries.flatMap((entry, i) => [
    // What we ship. Unminified on purpose: a compliance library gets read.
    // Without its JSDoc, though (D20, 14 Oct): every comment shipped four times,
    // in .js, .cjs and both maps, and the source maps still carry the source with
    // every comment in it, so a stack trace still leads to the explanation.
    // License and @__PURE__ comments stay — the second is how a user's bundler
    // knows what it may drop.
    {
      entry: { [entry.replace(/^src\//, '').replace(/\.ts$/, '')]: entry },
      outDir: 'dist',
      format: ['esm', 'cjs'],
      platform: 'neutral',
      target: 'es2022',
      dts: true,
      sourcemap: true,
      minify: false,
      clean: i === 0,
      treeshake: true,
      failOnWarn: true,
      // C1 + C5, enforced by the build itself rather than by a script.
      // Note: tsdown documents that require() in CJS output is NOT covered here.
      // tools/scripts/assert-no-node-builtins.mjs closes that gap.
      deps: { onlyBundle: [], onlyImport: [] },
      outputOptions: { comments: { legal: true, annotation: true, jsdoc: false } },
      outExtensions: ({ format }) => ({
        js: format === 'es' ? '.js' : '.cjs',
        dts: format === 'es' ? '.d.ts' : '.d.cts',
      }),
    },
    // Measured artifact only. Never published. .size-limit.json points here.
    {
      entry: { [entry.replace(/^src\//, '').replace(/\.ts$/, '')]: entry },
      outDir: '.size',
      format: ['esm'],
      platform: 'neutral',
      target: 'es2022',
      dts: false,
      sourcemap: false,
      minify: true,
      clean: i === 0,
      treeshake: true,
    },
  ]),
)
