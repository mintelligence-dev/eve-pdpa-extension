import { fileURLToPath } from 'node:url'
import { withEve } from 'eve/next'
import type { NextConfig } from 'next'

// Steps 1 to 10 run the guard only in the visitor's browser. Step 11 talks to
// the eve agent in ./agent, which withEve builds and serves at /eve/v1/* on the
// same domain: next dev and next start run it next to the app, and Vercel
// deploys both as one project.
const config: NextConfig = {
  images: { unoptimized: true },
  turbopack: { root: fileURLToPath(new URL('../..', import.meta.url)) },
}

export default withEve(config)
